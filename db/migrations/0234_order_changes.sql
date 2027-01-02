-- 0234 A change to an order that is confirmed (platform REQ-001, order-change-notices).
--   * the customer or the team proposes other sizes, pieces, another address or day. The other side accepts or declines. Nothing changes before
--   * the new price comes from the price list, as at checkout: the site works the line out, the database checks it and adds shipping and tax.
--     Nobody types it. More is owed on the order like any other rest; less waits as the one refund To do of Finance (0154)
--   * it ends when nobody answers (setting order.change_days), after one reminder, and when the work is at the press
--   * an accepted change goes to the print shop: a new purchase order for the blanks, and an email. A purchase order that was sent and is
--     replaced is a To do for Production, because the provider has to hear it
-- Nothing here takes or sends money. Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzz_order_changes.sql
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

update zil.settings set value = value || '{"change_days": 3, "change_remind_days": 1}' where key = 'order';

create table zil.order_changes (
  id          uuid primary key default gen_random_uuid(),
  order_id    uuid not null references zil.orders (id) on delete cascade,
  asked_by    text not null check (asked_by in ('customer', 'staff')),
  staff_id    uuid references app.staff (id) on delete set null,
  changes     jsonb not null,                       -- lines (priced), address, needed_by
  summary     text not null check (length(summary) between 3 and 1500),
  note        text check (length(note) <= 1000),
  from_cents  bigint not null,
  to_cents    bigint not null check (to_cents > 0),
  basis       text not null,                        -- the order as it was when this was asked: another one is never changed by it
  status      text not null default 'open' check (status in ('open', 'accepted', 'declined', 'withdrawn', 'expired')),
  reason      text check (length(reason) <= 500),
  expires_at  timestamptz not null,
  reminded_at timestamptz,
  created_at  timestamptz not null default now(),
  decided_at  timestamptz,
  decided_by  uuid references app.staff (id) on delete set null,
  lines_cents bigint,                               -- accepted with other pieces: what the lines and the discount were before it
  off_cents   bigint,
  check ((status = 'open') = (decided_at is null))
);
create unique index order_changes_open on zil.order_changes (order_id) where status = 'open';
create index order_changes_order on zil.order_changes (order_id, created_at desc);
create index order_changes_staff on zil.order_changes (staff_id) where staff_id is not null;
create index order_changes_decided_by on zil.order_changes (decided_by) where decided_by is not null;
alter table zil.order_changes enable row level security;
revoke all on zil.order_changes from public, anon, authenticated;

/* Why this order cannot be changed any more, in words for both sides; null while it can. p_pieces: other sizes or pieces. */
create function app.order_change_stop(o zil.orders, p_pieces boolean default false) returns text
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select case
    when o.status = 'new' then 'This order is not paid yet, so it is not fixed. Write to us to change it, or cancel it and order again.'
    when o.status not in ('paid', 'in_production') then 'This order is on its way or closed, so it cannot be changed any more.'
    when app.order_held(o) then 'This order waits for its payment first.'
    when exists (select 1 from zil.fulfilment_jobs j where j.order_id = o.id and j.reprint_of is null and j.status in ('printing', 'printed', 'shipped', 'delivered')) then 'This order is at the press now, so it cannot be changed any more.'
    when p_pieces and not exists (select 1 from zil.tenants t where t.id = o.tenant_id and t.is_zillions) then 'The sizes and pieces of this order are changed by the store. The address and the day can change here.'
    when p_pieces and exists (select 1 from zil.fulfilment_jobs j where j.order_id = o.id and j.reprint_of is null and j.status in ('blanks_shipped', 'blanks_received')) then 'The garments of this order are on their way to be printed, so the sizes and pieces stay. The address and the day can still change.'
  end $$;

/* The money of the order with these lines and this address. Lines: shipping and the tax follow the price list. A code or member discount stays
   as it is on a bigger order and goes down in step with a smaller one, always counted from the order as it was before its first change, so a
   change and its way back cost nothing. What staff added or took off stays. */
create function app.order_change_price(o zil.orders, p_changes jsonb) returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare v_old bigint; v_new bigint; v_setup bigint; v_off bigint; v_lines bigint; v_was bigint; v_sub bigint; v_disc bigint; v_ship bigint := o.shipping_cents; v_tot jsonb; v_rate integer; v_tax bigint; v_prov text := coalesce(p_changes #>> '{address,province}', o.province);
begin
  select sum(i.line_total_cents), sum(coalesce((l ->> 'line_total_cents')::bigint, i.line_total_cents)), sum(coalesce((l ->> 'setup_cents')::bigint, i.setup_cents)) into v_old, v_new, v_setup
    from zil.order_items i left join lateral (select x l from jsonb_array_elements(coalesce(p_changes -> 'lines', '[]')) x where x ->> 'item' = i.id::text) y on true where i.order_id = o.id;
  v_off := o.discount_cents - app.order_charged(o.id, -1);
  -- the first change that still explains the discount of today; none when something else changed it since
  select c.lines_cents, c.off_cents into v_lines, v_was from zil.order_changes c where c.order_id = o.id and c.status = 'accepted' and c.lines_cents > 0
     and least(c.off_cents, floor(c.off_cents::numeric * v_old / c.lines_cents)) = v_off order by c.decided_at, c.created_at limit 1;
  if not found then v_lines := v_old; v_was := v_off; end if;
  if v_new <> v_old then v_off := least(v_was, floor(v_was::numeric * v_new / v_lines)::bigint); end if;
  v_sub := o.subtotal_cents - v_old + v_new;
  v_disc := v_off + app.order_charged(o.id, -1);
  if v_sub <= v_disc then raise exception 'An order keeps a price above zero. Write to us and we put it right.' using errcode = '22023'; end if;
  v_tot := app.order_totals(v_sub, v_disc, v_prov);
  v_rate := (v_tot ->> 'tax_rate_bps')::integer;
  -- a shipping price that was lowered for this order is never raised by a change
  if v_new <> v_old then v_ship := case when o.shipping_cents < (app.order_totals(o.subtotal_cents, o.discount_cents, o.province) ->> 'shipping_cents')::bigint then least(o.shipping_cents, (v_tot ->> 'shipping_cents')::bigint) else (v_tot ->> 'shipping_cents')::bigint end; end if;
  -- the same province: the tax moves by the difference, so changing back gives exactly the old total
  v_tax := round((v_sub - v_disc + v_ship) * v_rate / 10000.0);
  if v_prov = o.province then v_tax := o.tax_cents + v_tax - round((o.subtotal_cents - o.discount_cents + o.shipping_cents) * v_rate / 10000.0)::bigint; end if;
  return jsonb_build_object('subtotal_cents', v_sub, 'setup_cents', v_setup, 'discount_cents', v_disc, 'shipping_cents', v_ship, 'tax_cents', greatest(v_tax, 0), 'total_cents', v_sub - v_disc + v_ship + greatest(v_tax, 0));
end $$;

create function app.order_change_basis(o zil.orders) returns text
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select md5(concat_ws('|', o.total_cents, o.tax_cents, o.shipping_address, o.expected_to, (select string_agg(concat_ws(':', i.id, i.sizes, i.quantity, i.line_total_cents), ',' order by i.id) from zil.order_items i where i.order_id = o.id))) $$;

create function app.size_text(p jsonb) returns text language sql immutable set search_path = pg_catalog, pg_temp as $$
  select string_agg(e.key || ' x ' || e.value, ', ' order by coalesce(array_position(array['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL', '4XL', '5XL'], upper(e.key)), 99), e.key) from jsonb_each_text(coalesce(p, '{}')) e $$;

/* Ask for a change. p: lines [{item, sizes, quantity, garment_unit_cents, decoration_unit_cents, setup_cents, size_extra_cents}] priced by the site,
   address, needed_by, note; price_only works the money out and saves nothing. */
create function app.order_change_ask(p_order uuid, p jsonb, p_by text, p_staff uuid default null) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  o zil.orders; i zil.order_items; x jsonb; c zil.order_changes; v_lines jsonb := '[]'; v_ch jsonb := '{}'; v_said text[] := '{}'; v_price jsonb; v_stop text; v_qty integer; v_sum bigint; v_sizes jsonb; v_unit bigint; v_setup bigint;
  a jsonb := case when jsonb_typeof(p -> 'address') = 'object' then p -> 'address' end; v_addr jsonb; v_old jsonb; v_day date; v_note text := nullif(left(btrim(coalesce(p ->> 'note', '')), 1000), ''); v_lim jsonb := app.setting('order'); v_diff bigint; v_words text;
begin
  select * into o from zil.orders where id = p_order for update;
  if not found then raise exception 'This order could not be found.' using errcode = 'P0002'; end if;
  v_stop := app.order_change_stop(o); if v_stop is not null then raise exception '%', v_stop using errcode = '22023'; end if;
  for x in select value from jsonb_array_elements(case when jsonb_typeof(p -> 'lines') = 'array' then p -> 'lines' else '[]'::jsonb end) loop
    select * into i from zil.order_items where order_id = o.id and id::text = x ->> 'item';
    if not found then raise exception 'That item is not on this order.' using errcode = '22023'; end if;
    v_qty := (x ->> 'quantity')::integer; v_sizes := coalesce(x -> 'sizes', '{}');
    continue when v_qty = i.quantity and v_sizes = i.sizes;
    if v_qty is null or v_qty < (v_lim ->> 'min_line_quantity')::integer or v_qty > (v_lim ->> 'max_line_quantity')::integer then
      raise exception 'Write how many pieces of % you need. To leave an item out, write to us.', i.product_name using errcode = '22023'; end if;
    select coalesce(sum(e.value::integer), 0) into v_sum from jsonb_each_text(v_sizes) e;
    if v_sizes <> '{}' and v_sum <> v_qty then raise exception 'The sizes of % do not add up to its quantity.', i.product_name using errcode = '22023'; end if;
    if i.product_id is null then v_unit := i.unit_cents; v_setup := i.setup_cents;   -- a line of a quote keeps its agreed price for each piece
      x := x || jsonb_build_object('garment_unit_cents', i.garment_unit_cents, 'decoration_unit_cents', i.decoration_unit_cents, 'size_extra_cents', null);
    else
      v_unit := (x ->> 'garment_unit_cents')::bigint + (x ->> 'decoration_unit_cents')::bigint; v_setup := (x ->> 'setup_cents')::bigint;
      if v_unit is null or v_unit <= 0 or v_setup is null or v_setup < 0 then raise exception 'The price of % could not be worked out. Try again.', i.product_name using errcode = '22023'; end if;
    end if;
    v_lines := v_lines || jsonb_build_array(jsonb_build_object('item', i.id, 'sizes', v_sizes, 'quantity', v_qty, 'garment_unit_cents', (x ->> 'garment_unit_cents')::bigint, 'decoration_unit_cents', (x ->> 'decoration_unit_cents')::bigint,
      'unit_cents', v_unit, 'setup_cents', v_setup, 'size_extra_cents', (x ->> 'size_extra_cents')::bigint, 'line_total_cents', v_unit * v_qty + v_setup));
    v_said := v_said || (i.product_name || coalesce(', ' || nullif(i.color, ''), '') || ': ' || v_qty || ' pieces' || coalesce(' (' || app.size_text(v_sizes) || ')', '') || ' instead of ' || i.quantity || coalesce(' (' || app.size_text(i.sizes) || ')', ''));
  end loop;
  if v_lines <> '[]' then
    v_stop := app.order_change_stop(o, true); if v_stop is not null then raise exception '%', v_stop using errcode = '22023'; end if;
    v_ch := jsonb_build_object('lines', v_lines);
  end if;
  if a is not null then
    v_addr := jsonb_build_object('line1', left(btrim(a ->> 'line1'), 200), 'line2', left(nullif(btrim(a ->> 'line2'), ''), 200), 'city', left(btrim(a ->> 'city'), 100), 'province', upper(a ->> 'province'),
      'postal_code', regexp_replace(upper(regexp_replace(a ->> 'postal_code', '\s', '', 'g')), '^(...)', '\1 '), 'country', 'CA');
    v_old := o.shipping_address || jsonb_build_object('postal_code', regexp_replace(upper(regexp_replace(o.shipping_address ->> 'postal_code', '\s', '', 'g')), '^(...)', '\1 '));
    if v_addr <> v_old || jsonb_build_object('line2', nullif(v_old ->> 'line2', ''), 'country', 'CA') then
      if coalesce(btrim(a ->> 'line1'), '') = '' or coalesce(btrim(a ->> 'city'), '') = '' then raise exception 'Enter the full shipping address.' using errcode = '22023'; end if;
      if upper(regexp_replace(coalesce(a ->> 'postal_code', ''), '\s', '', 'g')) !~ '^[A-Z][0-9][A-Z][0-9][A-Z][0-9]$' then raise exception 'Enter a Canadian postal code, for example M5V 2T6.' using errcode = '22023'; end if;
      if not app.postal_ok(a ->> 'postal_code', a ->> 'province') then raise exception 'The postal code and the province do not match. Check both.' using errcode = '22023'; end if;
      v_ch := v_ch || jsonb_build_object('address', v_addr);
      v_said := v_said || ('Ship to ' || concat_ws(', ', v_addr ->> 'line1', v_addr ->> 'line2', v_addr ->> 'city', v_addr ->> 'province', v_addr ->> 'postal_code'));
    end if;
  end if;
  if coalesce(p ->> 'needed_by', '') <> '' then
    begin v_day := (p ->> 'needed_by')::date; exception when others then raise exception 'Choose the day from the calendar.' using errcode = '22023'; end;
    if v_day is distinct from o.expected_to then
      if v_day <= app.today() or v_day > app.today() + 365 then raise exception 'Choose a day after today, within a year.' using errcode = '22023'; end if;
      v_ch := v_ch || jsonb_build_object('needed_by', v_day);
      v_said := v_said || ('Delivered by ' || to_char(v_day, 'FMMonth FMDD, YYYY') || coalesce(' instead of ' || to_char(o.expected_to, 'FMMonth FMDD, YYYY'), ''));
    end if;
  end if;
  if v_ch = '{}' then raise exception 'Nothing is different yet. Change the pieces, the address or the day first.' using errcode = '22023'; end if;
  v_price := app.order_change_price(o, v_ch); v_diff := (v_price ->> 'total_cents')::bigint - o.total_cents;
  v_words := case when v_diff = 0 then 'The price stays ' || app.money(o.total_cents) || '.'
    when v_diff > 0 then 'The new total is ' || app.money(o.total_cents + v_diff) || ', ' || app.money(v_diff) || ' more, tax and shipping included.'
    else 'The new total is ' || app.money(o.total_cents + v_diff) || ', ' || app.money(-v_diff) || ' less, tax and shipping included.' end;
  if coalesce(p ->> 'price_only', '') in ('on', 'true') then
    return jsonb_build_object('ok', true, 'look', true, 'price', v_price, 'from_cents', o.total_cents, 'diff_cents', v_diff, 'said', to_jsonb(v_said), 'message', v_words || case when p_by = 'staff' then ' Nothing was sent yet.' else '' end); end if;
  if exists (select 1 from zil.order_changes where order_id = o.id and status = 'open') then raise exception 'A change already waits for an answer. Answer it or take it back first.' using errcode = '22023'; end if;
  insert into zil.order_changes (order_id, asked_by, staff_id, changes, summary, note, from_cents, to_cents, basis, expires_at)
  values (o.id, p_by, p_staff, v_ch, left(array_to_string(v_said, E'\n'), 1500), v_note, o.total_cents, o.total_cents + v_diff, app.order_change_basis(o), now() + make_interval(days => coalesce((v_lim ->> 'change_days')::integer, 3))) returning * into c;
  insert into zil.order_events (order_id, kind, staff_id, note) values (o.id, 'change_asked', p_staff, left(case p_by when 'staff' then 'We asked: ' else 'The customer asks: ' end || replace(c.summary, E'\n', '. ') || '. ' || v_words, 2000));
  if p_by = 'staff' then
    perform app.email_enqueue('customer_order_change_asked', (select email from zil.customers where id = o.customer_id), app.order_change_vars(c, o), 'transactional', 'order_change:' || c.id);
  else
    insert into app.todo (title, detail, priority, source, kind, role, url, object_id, assignee_staff_id, due)
    values ('Order ' || o.number || ': the customer asks for a change', left(c.summary || E'\n' || v_words || coalesce(E'\n' || v_note, ''), 1900), 1, 'order_change:' || c.id, 'lead', 'sales', '/staff/orders/' || o.id || '#change', o.id::text, app.order_change_owner(o), app.today());
    perform app.order_change_alert(o, null, 'Order ' || o.number || ': a change is asked', c.summary);
  end if;
  perform app.live_bump(array['orders', 'todos', 'alerts']);
  return jsonb_build_object('ok', true, 'id', c.id, 'diff_cents', v_diff, 'message', case p_by when 'staff' then 'Sent. The customer has it by email and accepts or declines it on the order page. ' else 'Sent. We look at it and answer by email. Your order stays as it is until then. ' end || v_words);
end $$;

/* Who of Sales, Support or Admin has this order; null: everybody of Sales. */
create function app.order_change_owner(o zil.orders) returns uuid
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select s.id from app.staff s where s.id = o.assignee_staff_id and s.active and (s.owner or s.role in ('admin', 'sales', 'support')) $$;
create function app.order_change_alert(o zil.orders, p_staff uuid, p_title text, p_body text) returns void
language sql security definer set search_path = pg_catalog, pg_temp as $$
  insert into app.alert (staff_id, code, tier, title, body, url, grp)
  select s.id, 'order_change', 'normal', p_title, left(p_body, 300), '/staff/orders/' || o.id || '#change', 'orders' from app.staff s
   where s.active and s.suspended_at is null and case when coalesce(p_staff, app.order_change_owner(o)) is not null then s.id = coalesce(p_staff, app.order_change_owner(o)) else s.role in ('sales', 'support') end $$;

create function app.order_change_vars(c zil.order_changes, o zil.orders) returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select app.order_email_vars(o) || jsonb_strip_nulls(jsonb_build_object('asked_by', c.asked_by, 'changes', to_jsonb(string_to_array(c.summary, E'\n')), 'note', c.note, 'old_total', app.money(c.from_cents), 'new_total', app.money(c.to_cents),
    'more', case when c.to_cents > c.from_cents then app.money(c.to_cents - c.from_cents) end, 'less', case when c.to_cents < c.from_cents then app.money(c.from_cents - c.to_cents) end,
    'until', to_char(c.expires_at at time zone 'America/Toronto', 'FMMonth FMDD'), 'outcome', c.status, 'reason', c.reason)) $$;

/* The answer. By the other side: accept or decline. By the one who asked: withdraw. */
create function app.order_change_answer(p_order uuid, p jsonb, p_by text, p_staff uuid default null) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare o zil.orders; c zil.order_changes; v_do text := coalesce(p ->> 'do', ''); v_why text := nullif(left(btrim(coalesce(p ->> 'reason', '')), 500), ''); v_stop text; v_price jsonb; v_to text; v_before bigint; x record; j record; v_msg text; v_mail text; v_what text; v_pieces boolean;
begin
  select * into o from zil.orders where id = p_order;
  if not found then raise exception 'This order could not be found.' using errcode = 'P0002'; end if;
  perform app.promo_lock(o.promo_code, o.customer_id);   -- the code first, then the order, as every payment does
  select * into o from zil.orders where id = o.id for update;
  select * into c from zil.order_changes where order_id = o.id and status = 'open' and (p ->> 'change' is null or id::text = p ->> 'change') for update;
  if not found then raise exception 'This change does not wait for an answer any more. Load the page again.' using errcode = '22023'; end if;
  select email into v_mail from zil.customers where id = o.customer_id;
  if v_do = 'withdraw' then
    if c.asked_by <> p_by then raise exception 'Only the side that asked can take it back. Accept or decline it.' using errcode = '22023'; end if;
  elsif v_do in ('accept', 'decline') then
    if c.asked_by = p_by then raise exception 'You asked for this change, so the other side answers it.' using errcode = '22023'; end if;
  else raise exception 'That action is not available.' using errcode = '22023';
  end if;
  if v_do = 'decline' and p_by = 'staff' and length(coalesce(v_why, '')) < 5 then raise exception 'Say why. The customer reads it.' using errcode = '22023'; end if;
  if v_do = 'accept' then
    if c.expires_at <= now() then raise exception 'This change ended because nobody answered in time. Ask for it again.' using errcode = '22023'; end if;
    v_pieces := c.changes ? 'lines';
    v_stop := app.order_change_stop(o, v_pieces); if v_stop is not null then raise exception '%', v_stop using errcode = '22023'; end if;
    v_price := app.order_change_price(o, c.changes);
    if app.order_change_basis(o) <> c.basis or (v_price ->> 'total_cents')::bigint <> c.to_cents then raise exception 'The order changed since this was asked, so its price is not right any more. Ask for the change again.' using errcode = '22023'; end if;
  end if;
  update zil.order_changes set status = case v_do when 'accept' then 'accepted' when 'decline' then 'declined' else 'withdrawn' end, reason = v_why, decided_at = now(), decided_by = p_staff,
      lines_cents = case when v_do = 'accept' and v_pieces then (select sum(i.line_total_cents) from zil.order_items i where i.order_id = o.id) end, off_cents = case when v_do = 'accept' and v_pieces then o.discount_cents - app.order_charged(o.id, -1) end where id = c.id returning * into c;
  update app.todo set done_at = now() where source = 'order_change:' || c.id and done_at is null;
  v_what := replace(c.summary, E'\n', '. ');
  insert into zil.order_events (order_id, kind, staff_id, note) values (o.id, 'change_' || c.status, p_staff, left(v_what || coalesce('. ' || v_why, ''), 2000));
  if v_do = 'accept' then
    v_before := o.total_cents;
    update zil.order_items i set sizes = l -> 'sizes', quantity = (l ->> 'quantity')::integer, garment_unit_cents = (l ->> 'garment_unit_cents')::bigint, decoration_unit_cents = (l ->> 'decoration_unit_cents')::bigint, unit_cents = (l ->> 'unit_cents')::bigint,
        setup_cents = (l ->> 'setup_cents')::bigint, line_total_cents = (l ->> 'line_total_cents')::bigint, specs = case when i.product_id is null then i.specs else (i.specs - 'size_extra_cents') || case when coalesce((l ->> 'size_extra_cents')::bigint, 0) > 0 then jsonb_build_object('size_extra_cents', (l ->> 'size_extra_cents')::bigint) else '{}' end end
      from jsonb_array_elements(coalesce(c.changes -> 'lines', '[]')) l where i.order_id = o.id and i.id::text = l ->> 'item';
    update zil.orders set subtotal_cents = (v_price ->> 'subtotal_cents')::bigint, setup_cents = (v_price ->> 'setup_cents')::bigint, discount_cents = (v_price ->> 'discount_cents')::bigint, shipping_cents = (v_price ->> 'shipping_cents')::bigint,
        tax_cents = (v_price ->> 'tax_cents')::bigint, total_cents = (v_price ->> 'total_cents')::bigint, shipping_address = coalesce(c.changes -> 'address', shipping_address), province = coalesce(c.changes #>> '{address,province}', province),
        expected_to = coalesce((c.changes ->> 'needed_by')::date, expected_to), expected_from = least(expected_from, (c.changes ->> 'needed_by')::date) where id = o.id returning * into o;
    for j in select f.*, s.email shop_email, s.name shop_name, l.l from zil.fulfilment_jobs f left join zil.print_shops s on s.id = f.shop_id left join lateral (select y l from jsonb_array_elements(coalesce(c.changes -> 'lines', '[]')) y where y ->> 'item' = f.order_item_id::text) l on true
              where f.order_id = o.id and f.reprint_of is null and f.status <> 'cancelled' order by f.created_at, f.id loop
      if j.l is not null then
        -- the blanks were asked for already: the provider has to hear that this purchase order is replaced
        for x in select b.id, b.number, b.status, n.name from zil.blank_purchase_orders b join zil.blank_providers n on n.id = b.provider_id where b.job_id = j.id and b.status in ('sent', 'confirmed') loop
          insert into app.todo (title, detail, priority, source, kind, role, url, object_id, due)
          values ('Tell ' || x.name || ' that ' || x.number || ' is replaced', 'The pieces of job ' || j.number || ' changed. The old purchase order is cancelled here. Make sure its blanks are not shipped too.', 1, 'po_replaced:' || x.id, 'fulfilment', 'production', '/staff/fulfilment/' || j.id, j.id::text, app.today());
        end loop;
        update zil.fulfilment_jobs set quantity = (j.l ->> 'quantity')::integer, updated_at = now() where id = j.id;
        perform app.job_route(j.order_item_id, j.shop_id, 'system', p_staff);
      end if;
      -- a job that only waits shows the new address and day by itself, once the artwork is approved
      continue when j.shop_id is null or (j.l is null and not (c.changes ? 'address' or c.changes ? 'needed_by'));
      perform app.job_event(j.id, 'changed', 'system', case when j.l is not null then 'The pieces changed: ' || (j.l ->> 'quantity') || coalesce(' (' || app.size_text(j.l -> 'sizes') || ')', '') || '. ' else '' end || case when c.changes ? 'address' then 'The address to ship to changed. ' else '' end
        || case when c.changes ? 'needed_by' then 'The customer needs it by ' || to_char(o.expected_to, 'FMMonth FMDD') || '.' else '' end);
      perform app.email_enqueue('shop_job_changed', j.shop_email, jsonb_strip_nulls(jsonb_build_object('shop_name', j.shop_name, 'job_number', j.number, 'job_id', j.id, 'item', (select app.job_item_text(i) from zil.order_items i where i.id = j.order_item_id),
        'pieces', j.l ->> 'quantity', 'sizes', app.size_text(nullif(j.l -> 'sizes', '{}')), 'address', case when c.changes ? 'address' then true end, 'needed_by', case when c.changes ? 'needed_by' then to_char(o.expected_to, 'FMMonth FMDD') end,
        'payout', case when j.l is not null then (select app.money(payout_cents) from zil.fulfilment_jobs where id = j.id) end)), 'transactional', 'shop_job_changed:' || c.id || ':' || j.id);
    end loop;
    if o.total_cents <> v_before then
      -- what is left to pay, or comes back, is in this one email
      o := app.order_repriced(o.id, v_before, left('Your order changed: ' || v_what, 280), coalesce(p_staff, c.staff_id), true, c.note);
    else
      perform app.email_enqueue('customer_order_change_result', v_mail, app.order_change_vars(c, o), 'transactional', 'order_change_end:' || c.id);
    end if;
    v_msg := case when o.total_cents > v_before then 'Done. The order is changed. ' || app.money(app.order_due(o)) || ' is still to pay.' when o.total_cents < v_before then 'Done. The order is changed. ' || app.money(app.order_credit(o)) || case p_by when 'staff' then ' comes back to the customer: it waits as a To do for Finance.' else ' comes back to you.' end else 'Done. The order is changed.' end;
  else
    v_msg := case v_do when 'decline' then 'Declined. The order stays as it was.' else 'Taken back. The order stays as it was.' end;
    if p_by = 'staff' then perform app.email_enqueue('customer_order_change_result', v_mail, app.order_change_vars(c, o), 'transactional', 'order_change_end:' || c.id); end if;
  end if;
  if p_by = 'customer' then perform app.order_change_alert(o, c.staff_id, 'Order ' || o.number || ': the change is ' || c.status, c.summary || coalesce(E'\n' || v_why, '')); end if;
  perform app.live_bump(array['orders', 'money', 'fulfilment', 'todos', 'alerts']);
  return jsonb_build_object('ok', true, 'message', v_msg, 'owed_cents', app.order_due(o));
end $$;

/* What a page shows about changes of this order: whether one can be asked, the one that waits, and the last one that ended. */
create function app.order_change_view(o zil.orders, p_staff boolean default false) returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('stop', app.order_change_stop(o), 'pieces_stop', app.order_change_stop(o, true),
    'open', (select jsonb_strip_nulls(jsonb_build_object('id', c.id, 'asked_by', c.asked_by, 'lines', to_jsonb(string_to_array(c.summary, E'\n')), 'note', c.note, 'from_cents', c.from_cents, 'to_cents', c.to_cents, 'at', c.created_at, 'until', c.expires_at,
        'by', case when p_staff then (select name from app.staff s where s.id = c.staff_id) end)) from zil.order_changes c where c.order_id = o.id and c.status = 'open'),
    'last', (select jsonb_strip_nulls(jsonb_build_object('status', c.status, 'asked_by', c.asked_by, 'lines', to_jsonb(string_to_array(c.summary, E'\n')), 'reason', c.reason, 'at', c.decided_at)) from zil.order_changes c where c.order_id = o.id and c.status <> 'open' order by c.decided_at desc limit 1)) $$;

/* The lines as the site prices them again. */
create function app.order_change_lines(p_order uuid) returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('item', i.id, 'product_id', i.product_id, 'name', i.product_name, 'color', i.color, 'sizes', i.sizes, 'quantity', i.quantity, 'print_method', i.print_method, 'locations', to_jsonb(i.locations), 'specs', i.specs) order by i.created_at, i.id), '[]') from zil.order_items i where i.order_id = p_order $$;

/* The customer's side, by the long link of the order: do = view, price, ask, accept, decline or withdraw. */
create function app.order_change_customer(p_token text, p jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare o zil.orders; v_do text := coalesce(p ->> 'do', 'view');
begin
  select * into o from zil.orders where token = p_token and length(p_token) >= 32;
  if not found then raise exception 'This order could not be found.' using errcode = 'P0002'; end if;
  return case v_do when 'view' then app.order_change_view(o) when 'price' then app.order_change_ask(o.id, p || '{"price_only": "on"}', 'customer') when 'ask' then app.order_change_ask(o.id, p - 'price_only', 'customer')
    else app.order_change_answer(o.id, p, 'customer') end;
end $$;
create function app.order_change_lines_of(p_token text) returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select app.order_change_lines(o.id) from zil.orders o where o.token = p_token and length(p_token) >= 32 $$;
/* The team's side: Sales, Support and Admin, who also make the quotes. */
create function app.order_change_staff(p jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_id uuid; v_do text := coalesce(p ->> 'do', '');
begin
  perform app.quote_may(p_staff);
  if coalesce(p ->> 'id', '') !~ '^[0-9a-f-]{36}$' then raise exception 'That order does not exist.' using errcode = 'P0002'; end if;
  v_id := (p ->> 'id')::uuid;
  if v_do in ('price', 'ask') then return app.order_change_ask(v_id, (p - 'price_only') || case when v_do = 'price' then '{"price_only": "on"}'::jsonb else '{}' end, 'staff', p_staff); end if;
  return app.order_change_answer(v_id, p, 'staff', p_staff);
end $$;

/* One reminder, then the end. A change the press overtook ends too. */
create function app.order_changes_tick() returns integer
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare c zil.order_changes; o zil.orders; n integer := 0; v_stop text; v_mail text;
begin
  for c in select * from zil.order_changes where status = 'open' order by created_at for update skip locked loop
    select * into o from zil.orders where id = c.order_id;
    select email into v_mail from zil.customers where id = o.customer_id;
    v_stop := app.order_change_stop(o, c.changes ? 'lines');
    if v_stop is not null or c.expires_at <= now() then
      update zil.order_changes set status = 'expired', decided_at = now(), reason = coalesce(v_stop, 'Nobody answered in time.') where id = c.id returning * into c;
      update app.todo set done_at = now() where source = 'order_change:' || c.id and done_at is null;
      insert into zil.order_events (order_id, kind, note) values (o.id, 'change_ended', left(c.reason || ' ' || replace(c.summary, E'\n', '. '), 2000));
      perform app.email_enqueue('customer_order_change_result', v_mail, app.order_change_vars(c, o), 'transactional', 'order_change_end:' || c.id);
      perform app.order_change_alert(o, c.staff_id, 'Order ' || o.number || ': the change ended without an answer', c.reason || E'\n' || c.summary);
      n := n + 1;
    elsif c.reminded_at is null and c.created_at <= now() - make_interval(days => coalesce((app.setting('order') ->> 'change_remind_days')::integer, 1)) then
      update zil.order_changes set reminded_at = now() where id = c.id;
      if c.asked_by = 'staff' then perform app.email_enqueue('customer_order_change_reminder', v_mail, app.order_change_vars(c, o), 'transactional', 'order_change_remind:' || c.id);
      else perform app.order_change_alert(o, null, 'Order ' || o.number || ': the customer still waits for an answer', c.summary); end if;
      n := n + 1;
    end if;
  end loop;
  if n > 0 then perform app.live_bump(array['orders', 'todos', 'alerts']); end if;
  return n;
end $$;

-- a notice of an order that changed opens the part of its page that asks for the answer
insert into zil.notice_kind (template, urgent, topic, title, body, link, text_body) values
  ('customer_order_change_asked', true, 'orders', 'We suggest a change to order {order_number}', 'Look at it and accept or decline it by {until}.', '/account/orders/{order_number}', null),
  ('customer_order_change_reminder', true, 'orders', 'A change to order {order_number} waits for you', 'Accept or decline it by {until}. Until then the order stays as it is.', '/account/orders/{order_number}', null),
  ('customer_order_change_result', false, 'orders', 'The change to order {order_number}', 'Open your order to see what happened with it.', '/account/orders/{order_number}', null)
on conflict (template) do nothing;

select pg_temp.patch_fn('app.order_detail(uuid)'::regprocedure, $o$'customer_phone', (select$o$, $n$'change', app.order_change_view(o, true), 'customer_phone', (select$n$);
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    when 'staff_do:order_note' then$o$, $n$    when 'staff_do:order_change' then return app.order_change_staff(p, p_staff);
    when 'staff_read:order_change_lines' then return app.order_change_lines((p ->> 'id')::uuid);
    when 'staff_do:order_note' then$n$);

do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'app'::regnamespace and (p.proname like 'order\_change%' or p.proname = 'size_text') loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;
grant execute on function app.order_change_customer(text, jsonb), app.order_change_lines_of(text), app.order_changes_tick() to service_role;
update app.schema_marker set version = 234, applied_at = now();
