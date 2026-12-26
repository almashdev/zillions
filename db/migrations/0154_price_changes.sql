-- 0154 (almash REQ-112): prices that can change after they went out, and what a customer still owes for them.
-- 1. A sent quote is changed in place: the same link shows the new version, and an approval of an older version is refused.
--    A closed quote is sent again in one step, and the customer asks for it in one tap.
-- 2. A charge is added to an order, or money taken off, after it was approved or paid. Dearer: the rest is a balance with its
--    own payment. Cheaper: the difference waits as one refund To do for Finance. Nothing is sent or charged from here.
-- 3. A payment settles a balance only when it is exactly what is still owed; anything else goes to Finance as before.
-- 4. A customer sees the orders and updates of the store they are in, and not an unpaid order they placed again.
-- Orders of before this release owe nothing new: a balance can be paid only on an order whose price changed after this date, and no
-- job emails the customer of an unpaid order that was there before. Finance still looks for its e-Transfer.
-- Test: db/tests/99_zzzzzzzz_owed.sql
create or replace function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- untold_from_cents: the price the customer was last told, while a change was saved without an email; null when they know it.
alter table zil.orders add column credited_cents bigint not null default 0 check (credited_cents >= 0),
  add column price_changed_at timestamptz, add column untold_from_cents bigint;
comment on column zil.orders.credited_cents is 'Money given back because the price went down. Other refunds are not counted, so they never become a debt.';
alter table zil.quotes add column version integer not null default 1, add column untold_from_cents bigint;
alter table zil.payments add column of_ref text;
comment on column zil.payments.of_ref is 'A card refund: the card payment it belongs to. Null means the first payment of the order.';

create table zil.order_charges (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references zil.orders(id) on delete cascade,
  description text not null check (length(description) between 3 and 200),
  amount_cents bigint not null check (amount_cents <> 0),   -- before tax; below zero is money taken off
  created_by uuid references app.staff(id) on delete set null,
  created_at timestamptz not null default now(),
  removed_at timestamptz,
  removed_by uuid references app.staff(id) on delete set null);
create index order_charges_order on zil.order_charges (order_id);
create index order_charges_created_by on zil.order_charges (created_by);
create index order_charges_removed_by on zil.order_charges (removed_by);
alter table zil.order_charges enable row level security;
revoke all on zil.order_charges from public, anon, authenticated;

-- ---- what an order owes, may still be paid, and gives back ----------------------------------------------------------------
create function app.order_owed(o zil.orders) returns bigint language sql immutable security definer set search_path to 'pg_catalog', 'pg_temp' as $$
  select case when o.status in ('cancelled', 'refunded') then 0 else greatest(o.total_cents - o.paid_cents + o.credited_cents, 0) end $$;
create function app.order_due(o zil.orders) returns bigint language sql immutable security definer set search_path to 'pg_catalog', 'pg_temp' as $$
  select case when o.status = 'new' or o.price_changed_at is not null then app.order_owed(o) else 0 end $$;
create function app.order_credit(o zil.orders) returns bigint language sql immutable security definer set search_path to 'pg_catalog', 'pg_temp' as $$
  select case when o.status in ('new', 'cancelled', 'refunded') or o.price_changed_at is null then 0
    else greatest(least(o.paid_cents - o.credited_cents - o.total_cents, o.paid_cents - o.refunded_cents), 0) end $$;
/* the charges of an order that count now: sign 1 the added ones, -1 the money taken off (as a positive sum) */
create function app.order_charged(p_order uuid, p_sign integer) returns bigint language sql stable security definer set search_path to 'pg_catalog', 'pg_temp' as $$
  select coalesce(sum(abs(c.amount_cents)), 0)::bigint from zil.order_charges c where c.order_id = p_order and c.removed_at is null and sign(c.amount_cents) = p_sign $$;

/* The one refund a lower price waits for: it follows every change up and down and closes when nothing is left to give back. */
create function app.order_credit_todo(o zil.orders) returns void language plpgsql security definer set search_path to 'pg_catalog', 'pg_temp' as $$
declare v_src text := 'price_refund:' || o.id; v bigint := app.order_credit(o); v_title text := 'Refund ' || app.money(v) || ' on order ' || o.number || ': its price went down';
begin
  if v <= 0 then update app.todo set done_at = now() where source = v_src and done_at is null; return; end if;
  update app.todo set title = v_title, snoozed_until = case when title = v_title then snoozed_until end where source = v_src and done_at is null;
  if not found then
    insert into app.todo (title, priority, source, kind, role, detail, url, object_id, due)
    values (v_title, 1, v_src, 'money', 'finance', 'The customer paid more than the order costs now. Refund a card payment in the card account. Send an e-Transfer back, then record it on the order. The amount follows the price; this closes by itself when the refund is recorded.',
      '/staff/orders/' || o.id || '#payment', o.id::text, current_date + 1);
  end if;
end $$;

/* What the email of a changed price says: every charge that counts, the old and the new total, and what is left or comes back. */
create function app.order_price_vars(o zil.orders, p_from bigint, p_what text, p_note text) returns jsonb language sql stable security definer set search_path to 'pg_catalog', 'pg_temp' as $$
  select app.order_email_vars(o) || jsonb_build_object('what', p_what, 'note', nullif(btrim(p_note), ''), 'old_total', app.money(p_from),
    'paid', case when o.paid_cents - o.credited_cents > 0 then app.money(o.paid_cents - o.credited_cents) end, 'left', case when app.order_due(o) > 0 then app.money(app.order_due(o)) end,
    'credit', case when app.order_credit(o) > 0 then app.money(app.order_credit(o)) end,
    'charges', (select jsonb_agg(jsonb_build_object('name', c.description, 'amount', case when c.amount_cents < 0 then '-' else '' end || app.money(abs(c.amount_cents))) order by c.created_at, c.id)
                from zil.order_charges c where c.order_id = o.id and c.removed_at is null)) $$;

/* After a price changed: a part paid order that owes nothing now is paid, the refund To do follows, the history says it, and the
   customer gets one email, or none when staff turned it off. */
create function app.order_repriced(p_order uuid, p_before bigint, p_what text, p_by uuid, p_tell boolean, p_note text default null) returns zil.orders
  language plpgsql security definer set search_path to 'pg_catalog', 'pg_temp' as $$
declare o zil.orders; v_from bigint; v_event bigint;
begin
  update zil.orders x set price_changed_at = now(), updated_at = now() where id = p_order returning * into o;
  v_from := coalesce(o.untold_from_cents, p_before);
  if o.status = 'new' and o.paid_cents > 0 and o.total_cents <= o.paid_cents then o := app.order_settled(o.id, 0, 'etransfer', null, null, p_by); end if;
  update zil.orders x set untold_from_cents = case when not p_tell and v_from <> x.total_cents then v_from end where id = o.id returning * into o;
  insert into zil.order_events (order_id, kind, staff_id, note) values (o.id, 'price', p_by, left(p_what, 300) || '. The total is ' || app.money(o.total_cents) || ', it was ' || app.money(p_before) || '. '
    || case when p_tell then 'Emailed to the customer.' else 'Not emailed to the customer.' end) returning id into v_event;
  perform app.order_credit_todo(o);
  -- the customer said an e-Transfer was sent: the To do keeps that amount and says what is owed now
  update app.todo set detail = 'The price changed since: ' || app.money(app.order_due(o)) || ' is owed now. Record what came in.' || E'\n' || regexp_replace(detail, '^The price changed since:[^\n]*\n', '')
   where source = 'etransfer_in:' || o.id and done_at is null;
  if p_tell then
    perform app.email_enqueue('customer_order_price_changed', (select email from zil.customers where id = o.customer_id), app.order_price_vars(o, v_from, p_what, p_note), 'transactional', 'price:' || v_event);
  end if;
  perform app.activity_add('changed', 'order', o.id::text, 'Order ' || o.number || ' costs ' || app.money(o.total_cents) || ' now, it was ' || app.money(p_before), '/staff/orders/' || o.id, p_by, (select name from app.staff where id = p_by));
  perform app.live_bump(array['orders', 'money']);
  return o;
end $$;

/* Staff change the price of an order: do = add (a charge), less (money off), remove (take a charge back), tell (send the email that was
   held back). The lines never change here, so no other agreed price moves. Money out is only a To do for Finance. */
create function app.order_charge(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path to 'pg_catalog', 'pg_temp' as $$
declare
  o zil.orders; c zil.order_charges; v_do text := coalesce(p ->> 'do', ''); v_what text := btrim(coalesce(p ->> 'what', '')); v_cents bigint; v_sub bigint; v_disc bigint; v_tax bigint; v_rate integer; v_before bigint;
  v_tell boolean := coalesce(p ->> 'tell', 'on') <> 'off'; v_note text := btrim(coalesce(p ->> 'message', ''));
begin
  perform app.quote_may(p_staff);
  if coalesce(p ->> 'id', '') !~ '^[0-9a-f-]{36}$' then raise exception 'That order does not exist.' using errcode = 'P0002'; end if;
  select * into o from zil.orders where id = (p ->> 'id')::uuid;
  if not found then raise exception 'That order does not exist.' using errcode = 'P0002'; end if;
  perform app.promo_lock(o.promo_code, o.customer_id);   -- the code first, then the order, as every payment does
  select * into o from zil.orders where id = o.id for update;
  if length(v_note) > 1000 then raise exception 'The message is too long (1,000 characters at most).' using errcode = '22023'; end if;
  if o.status in ('cancelled', 'refunded') then raise exception 'This order is closed, so its price stays as it is.' using errcode = '22023'; end if;
  if v_do = 'tell' then
    if o.untold_from_cents is null then raise exception 'The customer knows the price already.' using errcode = '22023'; end if;
    perform app.email_enqueue('customer_order_price_changed', (select email from zil.customers where id = o.customer_id), app.order_price_vars(o, o.untold_from_cents, 'The price of your order changed', v_note),
      'transactional', 'price_told:' || o.id || ':' || (select max(id) from zil.order_events where order_id = o.id));
    update zil.orders set untold_from_cents = null where id = o.id;
    insert into zil.order_events (order_id, kind, staff_id, note) values (o.id, 'price', p_staff, 'The changed price was emailed to the customer.');
    perform app.live_bump(array['orders']);
    return jsonb_build_object('ok', true);
  end if;
  if not exists (select 1 from zil.tenants t where t.id = o.tenant_id and t.is_zillions) then
    raise exception 'A print shop''s own store sold this order, and the shop''s share follows its lines. Change its quote while it is not paid, or make a new quote.' using errcode = '22023'; end if;
  v_sub := o.subtotal_cents; v_disc := o.discount_cents; v_before := o.total_cents;
  if v_do = 'remove' then
    select * into c from zil.order_charges where id::text = p ->> 'charge' and order_id = o.id and removed_at is null for update;
    if not found then raise exception 'That charge was taken off already.' using errcode = '22023'; end if;
    if c.amount_cents > 0 then v_sub := v_sub - c.amount_cents; else v_disc := v_disc + c.amount_cents; end if;
    v_what := left(c.description, 180) || ' was taken back';
  elsif v_do in ('add', 'less') then
    if length(v_what) not between 3 and 200 then raise exception 'Say what it is for, in 3 to 200 characters. The customer reads it.' using errcode = '22023'; end if;
    if replace(btrim(coalesce(p ->> 'amount', '')), ',', '') !~ '^[0-9]{1,6}([.][0-9]{1,2})?$' then raise exception 'Give the amount in dollars before tax, like 45.50.' using errcode = '22023'; end if;
    v_cents := round(replace(btrim(p ->> 'amount'), ',', '')::numeric * 100)::bigint;
    if v_cents <= 0 then raise exception 'Give the amount in dollars before tax, like 45.50.' using errcode = '22023'; end if;
    if (select count(*) from zil.order_charges where order_id = o.id and removed_at is null) >= 30 then raise exception 'An order holds at most 30 changes of price.' using errcode = '22023'; end if;
    if v_do = 'add' then v_sub := v_sub + v_cents; else v_disc := v_disc + v_cents; end if;
  else raise exception 'That action is not available.' using errcode = '22023';
  end if;
  if v_sub <= v_disc then raise exception 'An order keeps a price above zero. To give everything back, cancel the order.' using errcode = '22023'; end if;
  -- the tax moves by the difference between the old and the new amount, so taking a change back gives exactly the old total; shipping stays
  v_rate := (app.order_totals(v_sub, 0, o.province) ->> 'tax_rate_bps')::integer;
  v_tax := o.tax_cents + round((v_sub - v_disc + o.shipping_cents) * v_rate / 10000.0) - round((o.subtotal_cents - o.discount_cents + o.shipping_cents) * v_rate / 10000.0);
  if v_do = 'remove' then update zil.order_charges set removed_at = now(), removed_by = p_staff where id = c.id;
  else
    insert into zil.order_charges (order_id, description, amount_cents, created_by) values (o.id, v_what, case v_do when 'add' then v_cents else -v_cents end, p_staff) returning * into c;
    v_what := left(c.description, 200) || ', ' || case v_do when 'add' then app.money(v_cents) || ' more' else app.money(v_cents) || ' less' end || ' before tax';
  end if;
  update zil.orders set subtotal_cents = v_sub, discount_cents = v_disc, tax_cents = v_tax, total_cents = v_sub - v_disc + shipping_cents + v_tax where id = o.id;
  o := app.order_repriced(o.id, v_before, v_what, p_staff, v_tell, v_note);
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'order.price_' || v_do, o.id::text, jsonb_build_object('charge', c.id, 'amount_cents', c.amount_cents, 'from_cents', v_before, 'to_cents', o.total_cents, 'emailed', v_tell));
  return jsonb_build_object('ok', true, 'total_cents', o.total_cents, 'owed_cents', app.order_due(o), 'credit_cents', app.order_credit(o));
end $$;

-- an order may hold a paid commission and one more for what was added later
alter table zil.partner_commissions drop constraint partner_commissions_order_id_key;
create unique index partner_commissions_open on zil.partner_commissions (order_id) where status in ('pending', 'approved');
create index partner_commissions_order on zil.partner_commissions (order_id);
select pg_temp.patch_fn('app.partner_commission_follow()'::regprocedure, 'on conflict (order_id) do nothing', 'on conflict do nothing');
select pg_temp.patch_fn('app.partner_commission_follow()'::regprocedure, 'where order_id = new.id for update', $n$where order_id = new.id and status in ('pending', 'approved') for update$n$);
select pg_temp.patch_fn('app.partner_json(zil.partners)'::regprocedure, $o$'orders', (select count(*)$o$, $n$'orders', (select count(distinct c.order_id)$n$);
/* What a partner who was paid on this order may still earn on it: the commission on what the order keeps now, less what was paid. Null when
   nothing was paid to the partner yet. */
create function app.partner_rest(o zil.orders, p_pct numeric) returns bigint language sql stable security definer set search_path to 'pg_catalog', 'pg_temp' as $$
  select greatest(round((o.paid_cents - o.refunded_cents)::numeric * (o.subtotal_cents - o.discount_cents) / greatest(o.total_cents, 1) * p_pct / 100.0) - sum(amount_cents), 0)::bigint
    from zil.partner_commissions where order_id = o.id and status = 'paid' having count(*) > 0 $$;
select pg_temp.patch_fn('app.partner_commission_follow()'::regprocedure, 'v_new := round(c.base_cents * (1 - new.refunded_cents::numeric / new.paid_cents) * c.pct / 100.0)::bigint;',
  'v_new := coalesce(app.partner_rest(new, c.pct), round(c.base_cents * (1 - new.refunded_cents::numeric / new.paid_cents) * c.pct / 100.0)::bigint);');
-- money that came in above the price counts in the base, so its refund takes it out once
select pg_temp.patch_fn('app.partner_commission_follow()'::regprocedure, 'v_base := greatest(new.subtotal_cents - new.discount_cents, 0);',
  'v_base := greatest(round((new.subtotal_cents - new.discount_cents) * greatest(new.paid_cents, new.total_cents)::numeric / greatest(new.total_cents, 1)), 0)::bigint;');

/* The rest of an order that is already paid once: a payment row, the receipt, and the partner's share of what was added. */
create function app.order_balance_paid(p_order uuid, p_amount bigint, p_method text, p_ref text, p_by uuid) returns zil.orders language plpgsql security definer set search_path to 'pg_catalog', 'pg_temp' as $$
declare o zil.orders; v_pay uuid; v_base bigint;
begin
  update zil.orders x set paid_cents = paid_cents + p_amount where id = p_order and status <> 'new' and p_amount between 1 and app.order_due(x) returning * into o;
  if not found then raise exception 'This order does not wait for a payment.' using errcode = '22023'; end if;
  insert into zil.payments (order_id, kind, amount_cents, method, stripe_ref) values (o.id, 'payment', p_amount, p_method, p_ref) returning id into v_pay;
  insert into zil.order_events (order_id, kind, staff_id, note) values (o.id, 'payment_part', p_by, app.money(p_amount) || case when p_method = 'card' then ' by card' else ' by e-Transfer' end || case when app.order_due(o) > 0 then ', ' || app.money(app.order_due(o)) || ' still to come' else ', all paid' end);
  update zil.card_forms set closed_at = now() where intent_id = p_ref;
  if app.order_due(o) = 0 then perform app.card_refused_done(o.number); end if;
  v_base := round(p_amount::numeric * (o.subtotal_cents - o.discount_cents) / o.total_cents)::bigint;
  -- what was paid to the partner stays: the added money gets a row of its own, never for money the partner was paid on already
  update zil.partner_commissions set base_cents = base_cents + v_base, amount_cents = least(amount_cents + round(v_base * pct / 100.0)::bigint, app.partner_rest(o, pct)) where order_id = o.id and status in ('pending', 'approved');
  if not found then
    insert into zil.partner_commissions (partner_id, order_id, base_cents, pct, amount_cents)
    select x.partner_id, o.id, v_base, x.pct, least(round(v_base * x.pct / 100.0)::bigint, app.partner_rest(o, x.pct))
      from (select partner_id, pct from zil.partner_commissions where order_id = o.id and status = 'paid' order by created_at limit 1) x where app.partner_rest(o, x.pct) > 0;
  end if;
  perform app.email_enqueue('customer_payment_receipt', (select email from zil.customers where id = o.customer_id),
    app.order_email_vars(o) || jsonb_build_object('received', app.money(p_amount), 'left', case when app.order_due(o) > 0 then app.money(app.order_due(o)) end), 'transactional', 'receipt:' || v_pay);
  perform app.activity_add('paid', 'order', o.id::text, 'Order ' || o.number || ': the rest came in, ' || app.money(p_amount), '/staff/orders/' || o.id, p_by, case when p_by is null then 'Customer' end);
  perform app.live_bump(array['orders', 'money']);
  return o;
end $$;

/* What an order is made of, the same parts app.order_twin compares: product, colour, sizes, print, artwork and price of every line. */
create function app.order_made_of(p_order uuid) returns jsonb language sql stable security definer set search_path to 'pg_catalog', 'pg_temp' as $$
  select jsonb_agg(x order by x) from (select jsonb_build_array(i.product_id, i.product_name, i.color, i.sizes, i.quantity, i.print_method, to_jsonb(i.locations), i.specs, i.line_total_cents, i.design_key, i.render_key) x from zil.order_items i where i.order_id = p_order) a $$;
/* An unpaid order the customer left and placed again: a later order of the same store has the same total and the same lines, artwork
   included. Any difference, or an order without lines, and it stays on the list. Not when money came in or is on its way, not from a
   quote, and not when staff changed its price. */
create function app.order_replaced(o zil.orders) returns boolean language sql stable security definer set search_path to 'pg_catalog', 'pg_temp' as $$
  select o.status = 'new' and o.paid_cents = 0 and o.price_changed_at is null and not exists (select 1 from zil.quotes q where q.order_id = o.id)
    and not exists (select 1 from zil.order_events e where e.order_id = o.id and e.kind = 'etransfer_sent')
    and exists (select 1 from zil.orders n where n.customer_id = o.customer_id and n.tenant_id = o.tenant_id and n.created_at > o.created_at and n.status <> 'cancelled' and n.total_cents = o.total_cents
      and app.order_made_of(n.id) = app.order_made_of(o.id)) $$;

/* A customer sees the orders of the store they are in, not those of another one. The live build calls it without a store. */
drop function app.customer_orders(uuid, text);
create function app.customer_orders(p_customer uuid, p_number text default null, p_tenant uuid default null) returns jsonb language sql stable security definer set search_path to 'pg_catalog', 'pg_temp' as $$
  select coalesce(jsonb_agg(app.order_json(o) order by o.created_at desc), '[]'::jsonb) from zil.orders o
  where o.customer_id = p_customer and (o.status <> 'new' or o.created_at > now() - interval '30 days' or o.price_changed_at is not null) and (p_tenant is null or o.tenant_id = p_tenant)
    and case when p_number is null then not app.order_replaced(o) else o.number = p_number end $$;

/* The store an update is about: that of its order, quote or shared cart; null when it is about none. The updates are split by it, like the orders. */
create function app.notice_store(p_customer uuid, p_link text) returns uuid language sql stable security definer set search_path to 'pg_catalog', 'pg_temp' as $$
  select coalesce((select o.tenant_id from zil.orders o where o.number = substring(p_link from '^/account/orders/(.+)$') and o.customer_id = p_customer),
    (select o.tenant_id from zil.orders o where o.token = substring(p_link from '^/order/(.+)$') and o.customer_id = p_customer),
    (select q.tenant_id from zil.quotes q where q.token = substring(p_link from '^/q/(.+)$')),
    (select c.tenant_id from zil.shared_carts c where c.token = substring(p_link from '^/cart/shared/(.+)$'))) $$;
drop function app.customer_notices(uuid, integer);
create function app.customer_notices(p_customer uuid, p_limit integer default 30, p_tenant uuid default null) returns jsonb language sql stable security definer set search_path to 'pg_catalog', 'pg_temp' as $$
  with mine as (select n.* from zil.customer_notice n where n.customer_id = p_customer and (p_tenant is null or coalesce(app.notice_store(p_customer, n.link), p_tenant) = p_tenant))
  select jsonb_build_object('unread', (select count(*) from mine where read_at is null), 'deletion_requested_at', (select deletion_requested_at from zil.customers where id = p_customer),
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'title', n.title, 'body', n.body, 'link', n.link, 'urgent', n.urgent, 'at', n.created_at, 'read', n.read_at is not null) order by n.created_at desc), '[]'::jsonb)
      from (select * from mine order by created_at desc limit least(greatest(p_limit, 1), 100)) n)) $$;
drop function app.customer_notices_read(uuid);
create function app.customer_notices_read(p_customer uuid, p_tenant uuid default null) returns integer language sql security definer set search_path to 'pg_catalog', 'pg_temp' as $$
  with u as (update zil.customer_notice set read_at = now() where customer_id = p_customer and read_at is null and (p_tenant is null or coalesce(app.notice_store(p_customer, link), p_tenant) = p_tenant) returning 1) select count(*)::integer from u $$;
-- the app is the Zillions one: its widget shows Zillions orders and quotes, and an alert about a store's order opens the order's own page
select pg_temp.patch_fn('app.glance_facts(text)'::regprocedure, 'where o.customer_id = v_id and (', 'where o.customer_id = v_id and o.tenant_id = (select id from zil.tenants where is_zillions) and not app.order_replaced(o) and (');
select pg_temp.patch_fn('app.glance_facts(text)'::regprocedure, 'where email = v_email and status', 'where email = v_email and tenant_id = (select id from zil.tenants where is_zillions) and status');
select pg_temp.patch_fn('app.push_on_notice()'::regprocedure, 'new.title, new.body, new.link,', $n$new.title, new.body,
    coalesce((select '/order/' || o.token from zil.orders o join zil.tenants t on t.id = o.tenant_id where new.link = '/account/orders/' || o.number and o.customer_id = new.customer_id and not t.is_zillions), new.link),$n$);

-- ---- a quote that changes after it went out -------------------------------------------------------------------------------
/* The order of an approved quote takes the new lines: a line keeps its artwork and its sizes, shipping never goes up, and the charges
   that were added on the order stay. p_was gives for each new line its old place, or null for a new one. */
create function app.quote_order_follow(q zil.quotes, o zil.orders, p_was integer[]) returns void language plpgsql security definer set search_path to 'pg_catalog', 'pg_temp' as $$
declare v_ids uuid[]; v_tot jsonb := app.order_totals(q.subtotal_cents, q.discount_cents, o.province); v_sub bigint := q.subtotal_cents + app.order_charged(o.id, 1); v_disc bigint := q.discount_cents + app.order_charged(o.id, -1);
  v_ship bigint := least(o.shipping_cents, (v_tot ->> 'shipping_cents')::bigint); v_tax bigint; x jsonb; n integer; v_id uuid;
begin
  if v_sub <= v_disc then raise exception 'An order keeps a price above zero.' using errcode = '22023'; end if;
  v_tax := round((v_sub - v_disc + v_ship) * (v_tot ->> 'tax_rate_bps')::integer / 10000.0);
  select array_agg(id order by created_at, id) into v_ids from zil.order_items where order_id = o.id;
  -- another item or print method: what the customer approved is not what we make now. Prices and pieces leave the proof as it is.
  if (select jsonb_agg(jsonb_build_array(product_name, print_method) order by product_name, print_method) from zil.order_items where order_id = o.id)
     is distinct from (select jsonb_agg(jsonb_build_array(e ->> 'description', e ->> 'print_method') order by e ->> 'description', e ->> 'print_method') from jsonb_array_elements(q.lines) e) then
    update app.sign_request g set status = 'void', closed_at = now(), closed_reason = 'the quote changed' from zil.order_proofs f where f.order_id = o.id and f.sign_request_id = g.id and g.status = 'open';
    update zil.order_proofs set status = 'replaced' where order_id = o.id and status in ('sent', 'approved');
    if found then insert into zil.order_events (order_id, kind, note) values (o.id, 'proof', 'The items changed, so the proof no longer counts. Send a new one.'); end if;
  end if;
  delete from zil.order_items where order_id = o.id and id <> all (coalesce((select array_agg(v_ids[w + 1]) from unnest(p_was) w where w is not null), '{}'::uuid[]));
  for x, n in select e, i from jsonb_array_elements(q.lines) with ordinality t(e, i) loop
    v_id := v_ids[p_was[n] + 1];
    if v_id is not null then
      update zil.order_items set product_name = x ->> 'description', sizes = case when quantity = (x ->> 'quantity')::integer then sizes else '{}'::jsonb end, quantity = (x ->> 'quantity')::integer, print_method = x ->> 'print_method',
        decoration_unit_cents = (x ->> 'unit_cents')::bigint, setup_cents = (x ->> 'setup_cents')::bigint, unit_cents = (x ->> 'unit_cents')::bigint, line_total_cents = (x ->> 'line_total_cents')::bigint, created_at = o.created_at + make_interval(secs => n / 1000.0) where id = v_id;
    else
      insert into zil.order_items (order_id, product_id, product_name, color, sizes, quantity, print_method, locations, specs, garment_unit_cents, decoration_unit_cents, setup_cents, unit_cents, line_total_cents, created_at)
      values (o.id, null, x ->> 'description', '', '{}'::jsonb, (x ->> 'quantity')::integer, x ->> 'print_method', array['front'], jsonb_build_object('quote', q.number), 0, (x ->> 'unit_cents')::bigint, (x ->> 'setup_cents')::bigint,
        (x ->> 'unit_cents')::bigint, (x ->> 'line_total_cents')::bigint, o.created_at + make_interval(secs => n / 1000.0));
    end if;
  end loop;
  update zil.orders set subtotal_cents = v_sub, setup_cents = (select coalesce(sum((e ->> 'setup_cents')::bigint), 0) from jsonb_array_elements(q.lines) e), discount_cents = v_disc, shipping_cents = v_ship, tax_cents = v_tax,
    total_cents = v_sub - v_disc + v_ship + v_tax, speed_tier = q.speed_tier where id = o.id;
end $$;

/* A quote that is open again: its request to send it again is done, and its lead is worked on. */
create function app.quote_opened(q zil.quotes) returns void language plpgsql security definer set search_path to 'pg_catalog', 'pg_temp' as $$
begin
  update app.todo set done_at = now() where done_at is null and source in (select 'quote_again:' || x.id from zil.quotes x where x.id = q.id or x.lead_id = q.lead_id);
  update app.lead set status = 'contacted', last_contact_at = now(), value_cents = q.subtotal_cents - q.discount_cents, updated_at = now() where id = q.lead_id and status in ('new', 'contacted', 'won', 'lost');
end $$;

/* Saving a quote that went out. Open or closed: its next version, at once, on the same link. Approved and not paid: its order follows.
   After money came in, the price changes on the order. */
create function app.quote_change(q zil.quotes, n zil.quotes, p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path to 'pg_catalog', 'pg_temp' as $$
declare
  o zil.orders; v_tell boolean := coalesce(p ->> 'tell', 'on') <> 'off'; v_old bigint := q.subtotal_cents - q.discount_cents; v_new bigint := n.subtotal_cents - n.discount_cents; v_was integer[]; v_before bigint; v_other text;
  v_live boolean := q.status = 'sent' and q.expires_at > now(); v_open boolean;
begin
  if q.status = 'approved' then
    select * into o from zil.orders where id = q.order_id for update;
    if o.status <> 'cancelled' and (o.status <> 'new' or o.paid_cents > 0) then raise exception 'Money came in for this quote. Change the price on its order.' using errcode = '22023'; end if;
    if o.status = 'cancelled' then o := null; end if;
  end if;
  v_open := o.id is null;   -- the customer answers it (again); else its order follows
  if (v_live or not v_open) and n.lines = q.lines and v_new = v_old and n.discount_cents = q.discount_cents and n.note is not distinct from q.note and n.speed_tier = q.speed_tier and n.valid_days = q.valid_days then
    return jsonb_build_object('ok', true, 'id', q.id, 'message', 'Nothing changed, so nothing was sent.');
  end if;
  if v_open then
    select number into v_other from zil.quotes where lead_id = q.lead_id and id <> q.id and status in ('draft', 'sent') limit 1;
    if v_other is not null then raise exception 'This lead has another open quote, %. Change or withdraw that one.', v_other using errcode = '22023'; end if;
  end if;
  -- where each line was before (the form says it); without that word a line keeps its place
  select array_agg(case when w >= 0 and w < jsonb_array_length(q.lines) and k = 1 then w end order by i) into v_was
    from (select i, w, row_number() over (partition by w order by i) k from (select i, case when e ? 'was' then case when e ->> 'was' ~ '^[0-9]{1,4}$' then (e ->> 'was')::integer end else (i - 1)::integer end w
      from jsonb_array_elements(p -> 'lines') with ordinality t(e, i)) a) b;
  update zil.quotes set lines = n.lines, subtotal_cents = n.subtotal_cents, discount_cents = n.discount_cents, valid_days = n.valid_days, speed_tier = n.speed_tier, note = n.note, version = version + 1, updated_at = now(),
      status = case when v_open then 'sent' else status end, sent_at = case when v_open then now() else sent_at end, expires_at = case when v_open then now() + make_interval(days => n.valid_days) else expires_at end,
      viewed_at = case when not v_open then viewed_at end, reminded_at = case when not v_open then reminded_at end, decided_at = case when not v_open then decided_at end, decline_reason = null, order_id = o.id,
      untold_from_cents = case when v_open and not v_tell then coalesce(untold_from_cents, v_old) end
   where id = q.id returning * into n;
  -- the size lists stay with their line; other pieces open the list again
  update zil.size_lists set line_no = -1 - line_no where quote_id = q.id;
  update zil.size_lists l set line_no = i - 1, target = (e ->> 'quantity')::integer, title = left(e ->> 'description', 200), updated_at = now(),
      status = case when l.target <> (e ->> 'quantity')::integer and l.used_at is not null then 'open' else l.status end,
      used_at = case when l.target = (e ->> 'quantity')::integer then l.used_at end, used_sizes = case when l.target = (e ->> 'quantity')::integer then l.used_sizes end
    from jsonb_array_elements(n.lines) with ordinality t(e, i) where l.quote_id = q.id and l.line_no = -1 - v_was[i];
  update zil.size_lists set quote_id = null, line_no = null, status = 'closed', updated_at = now() where quote_id = q.id and line_no < 0;
  insert into zil.lead_notes (lead_id, staff_id, note) select q.lead_id, p_staff, 'Quote ' || q.number || case when v_live or not v_open then ' changed: ' else ' opened again: ' end || app.money(v_new) || ' before shipping and tax'
    || case when v_new <> v_old then ', it was ' || app.money(v_old) else '' end || case when v_tell then '. Emailed to the customer.' else '. Not emailed to the customer.' end where q.lead_id is not null;
  if v_open then
    perform app.quote_opened(n);
    if v_tell then
      perform app.email_enqueue(case when v_live then 'customer_quote_changed' else 'customer_quote_ready' end, n.email,
        app.quote_email_vars(n) || jsonb_build_object('old_total', case when v_live and coalesce(q.untold_from_cents, v_old) <> v_new then app.money(coalesce(q.untold_from_cents, v_old)) end), 'transactional', 'quote_changed:' || q.id || ':' || n.version);
    end if;
  else
    v_before := o.total_cents;
    perform app.quote_order_follow(n, o, v_was);
    perform app.order_repriced(o.id, v_before, 'Quote ' || q.number || ' changed', p_staff, v_tell, n.note);
  end if;
  perform app.activity_add('changed', 'quote', q.id::text, 'Quote ' || q.number || ' changed', '/staff/quotes/' || q.id, p_staff, (select name from app.staff where id = p_staff));
  perform app.live_bump(array['quotes', 'leads']);
  return jsonb_build_object('ok', true, 'id', q.id, 'order_id', o.id, 'version', n.version);
end $$;

select pg_temp.patch_fn('app.quote_save(jsonb, uuid)'::regprocedure, 'q zil.quotes;', 'q zil.quotes; z zil.quotes;');
select pg_temp.patch_fn('app.quote_save(jsonb, uuid)'::regprocedure, $o$if q.status <> 'draft' then raise exception 'A quote that was sent cannot be changed. Withdraw it and make a new one.' using errcode = '22023'; end if;$o$,
  $n$if q.status <> 'draft' then
      z := q; z.lines := v_lines; z.subtotal_cents := v_sub; z.discount_cents := v_disc; z.valid_days := v_days; z.speed_tier := v_speed; z.note := nullif(trim(p ->> 'note'), '');
      return app.quote_change(q, z, p, p_staff);
    end if;$n$);

-- a closed quote goes out again as it is, on the same link
select pg_temp.patch_fn('app.quote_send(uuid, uuid)'::regprocedure, $o$  if q.status = 'sent' and q.expires_at <= now() then raise exception 'This quote has expired. Make a new one from the lead.' using errcode = '22023'; end if;
  if q.status not in ('draft', 'sent') then raise exception 'This quote is closed.' using errcode = '22023'; end if;
$o$, $n$  if q.status = 'approved' and not exists (select 1 from zil.orders o where o.id = q.order_id and o.status = 'cancelled') then raise exception 'The customer approved this quote. Go on with its order.' using errcode = '22023'; end if;
  if q.status not in ('draft', 'sent') or q.expires_at <= now() then
    if exists (select 1 from zil.quotes x where x.lead_id = q.lead_id and x.id <> q.id and x.status in ('draft', 'sent')) then raise exception 'This lead has another open quote. Send or withdraw that one.' using errcode = '22023'; end if;
    update zil.quotes set status = 'sent', version = version + 1, sent_at = now(), expires_at = now() + make_interval(days => q.valid_days), viewed_at = null, reminded_at = null, decided_at = null, decline_reason = null, order_id = null,
      untold_from_cents = null, updated_at = now() where id = q.id returning * into q;
    insert into zil.lead_notes (lead_id, staff_id, note) select q.lead_id, p_staff, 'Quote ' || q.number || ' sent again: ' || app.money(q.subtotal_cents - q.discount_cents) || ' before shipping and tax.' where q.lead_id is not null;
  end if;
  perform app.quote_opened(q);
$n$);
select pg_temp.patch_fn('app.quote_send(uuid, uuid)'::regprocedure, $o$perform app.email_enqueue('customer_quote_ready', q.email, app.quote_email_vars(q), 'transactional'$o$,
  $n$perform app.email_enqueue(case when q.untold_from_cents is null then 'customer_quote_ready' else 'customer_quote_changed' end, q.email,
    app.quote_email_vars(q) || jsonb_build_object('old_total', case when q.untold_from_cents <> q.subtotal_cents - q.discount_cents then app.money(q.untold_from_cents) end), 'transactional'$n$);
-- the email of a change is not taken for a second press of the same minute
select pg_temp.patch_fn('app.quote_send(uuid, uuid)'::regprocedure, $o$'quote_ready:' || q.id || ':'$o$, $n$'quote_ready:' || q.id || ':' || case when q.version > 1 then 'v' || q.version || ':' else '' end$n$);
select pg_temp.patch_fn('app.quote_send(uuid, uuid)'::regprocedure, $o$  perform app.activity_add('sent', $o$, $n$  update zil.quotes set untold_from_cents = null where id = q.id and untold_from_cents is not null;
  perform app.activity_add('sent', $n$);

select pg_temp.patch_fn('app.quote_approve(text, jsonb)'::regprocedure, $o$    raise exception 'This quote was already approved and paid.' using errcode = '22023';$o$,
  $n$    if o.status = 'cancelled' then raise exception 'The order of this quote was cancelled. Ask us to send the quote again.' using errcode = '22023'; end if;
    raise exception 'This quote was already approved and paid.' using errcode = '22023';$n$);
select pg_temp.patch_fn('app.quote_approve(text, jsonb)'::regprocedure, $o$  if v_name = '' then v_name := q.customer_name; end if;$o$,
  $n$  -- the page says which version it shows: an older one is never approved (a build without the word approves what the order page shows next)
  if nullif(p ->> 'version', '') is not null and p ->> 'version' <> q.version::text then raise exception 'We changed this quote while you had it open. Load the page again to see the new price.' using errcode = '22023'; end if;
  if v_name = '' then v_name := q.customer_name; end if;$n$);

select pg_temp.patch_fn('app.quote_json(zil.quotes, boolean)'::regprocedure, $o$'order_paid', (select o.paid_at is not null from zil.orders o where o.id = q.order_id))$o$,
  $n$'order_paid', (select o.paid_at is not null from zil.orders o where o.id = q.order_id), 'version', q.version, 'order_status', (select o.status from zil.orders o where o.id = q.order_id),
    'order_due_cents', (select app.order_due(o) from zil.orders o where o.id = q.order_id), 'asked_again', exists (select 1 from app.todo t where t.source = 'quote_again:' || q.id and t.done_at is null))$n$);
select pg_temp.patch_fn('app.quote_json(zil.quotes, boolean)'::regprocedure, $o$'decline_reason', q.decline_reason,$o$, $n$'decline_reason', q.decline_reason, 'untold', q.untold_from_cents is not null,
    'order_open', coalesce((select o.status = 'new' and o.paid_cents = 0 from zil.orders o where o.id = q.order_id), false),$n$);

/* The customer asks for a closed quote again: one To do and one alert for the maker, or for Sales when there is none. */
create function app.quote_ask_again(p_token text) returns jsonb language plpgsql security definer set search_path to 'pg_catalog', 'pg_temp' as $$
declare q zil.quotes; v_maker uuid;
begin
  select * into q from zil.quotes where token = p_token and length(p_token) = 48 and status <> 'draft' for update;
  if not found then raise exception 'This quote could not be found.' using errcode = 'P0002'; end if;
  if not (q.status in ('expired', 'declined', 'withdrawn') or (q.status = 'sent' and q.expires_at <= now()) or exists (select 1 from zil.orders o where o.id = q.order_id and o.status = 'cancelled')) then
    return jsonb_build_object('ok', false, 'message', 'This quote is open again. Load the page to see it.'); end if;
  if not exists (select 1 from app.todo where source = 'quote_again:' || q.id and done_at is null) then
    select id into v_maker from app.staff where id = q.created_by and active and (owner or role in ('admin', 'sales', 'support'));
    insert into app.todo (title, detail, priority, source, kind, role, url, object_id, assignee_staff_id, due)
    values (left(q.customer_name || ' asks for quote ' || q.number || ' again', 200), 'Open the quote. Send it again as it is, or change it first.', 1, 'quote_again:' || q.id, 'lead', 'sales', '/staff/quotes/' || q.id, q.id::text, v_maker, (now() at time zone 'America/Toronto')::date);
    insert into app.alert (staff_id, code, tier, title, body, url, grp)
    select s.id, 'quote_again', 'normal', 'Quote ' || q.number || ' is asked for again', q.customer_name || ' wants quote ' || q.number || ' again.', '/staff/quotes/' || q.id, 'quotes'
      from app.staff s where s.active and (s.id = v_maker or (v_maker is null and s.role = 'sales'));
    insert into zil.lead_notes (lead_id, note) select q.lead_id, 'The customer asks for quote ' || q.number || ' again.' where q.lead_id is not null;
    update app.lead set status = 'new', updated_at = now() where id = q.lead_id and status in ('lost', 'won');
    perform app.live_bump(array['quotes', 'leads', 'alerts']);
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- a reminder never carries a price the customer was not told
select pg_temp.patch_fn('app.quotes_tick()'::regprocedure, $o$where status = 'sent' and reminded_at is null$o$, $n$where status = 'sent' and untold_from_cents is null and reminded_at is null$n$);
select pg_temp.patch_fn('app.orders_unpaid_remind()'::regprocedure, $o$where status = 'new' and reminded_at is null and created_at between now() - interval '24 hours'$o$,
  $n$where status = 'new' and untold_from_cents is null and not app.order_replaced(x) and reminded_at is null and created_at between now() - interval '24 hours'$n$);
-- Finance looks for every e-Transfer that was not seen: only the email is held back
select pg_temp.patch_fn('app.orders_unpaid_remind()'::regprocedure, $o$    perform app.email_enqueue('customer_etransfer_reminder', v_email, app.order_etransfer_vars(o), 'transactional', 'etransfer_remind:' || o.id);$o$,
  $n$    if o.untold_from_cents is null and not app.order_replaced(o) then
      perform app.email_enqueue('customer_etransfer_reminder', v_email, app.order_etransfer_vars(o), 'transactional', 'etransfer_remind:' || o.id);
    end if;$n$);
select pg_temp.patch_fn('app.order_etransfer_todo(zil.orders, boolean)'::regprocedure, 'Not seen yet, and the customer has a reminder. If', 'Not seen yet. If');
-- unpaid orders of before this migration: no job writes to their customers, and Finance gets the To do of an e-Transfer now, for the days the job looks back
do $$ begin
  perform app.order_etransfer_todo(x, false) from zil.orders x where status = 'new' and reminded_at is null
    and created_at > now() - make_interval(days => coalesce((app.setting('order') ->> 'etransfer_remind_days')::integer, 2) + 7)
    and exists (select 1 from zil.order_events e where e.order_id = x.id and e.kind = 'etransfer_told') and not exists (select 1 from zil.order_events e where e.order_id = x.id and e.kind = 'etransfer_sent');
end $$;
update zil.orders set reminded_at = now() where status = 'new' and reminded_at is null;

-- ---- every reader and every payment uses the one amount -------------------------------------------------------------------
select pg_temp.patch_fn('app.order_card(uuid)'::regprocedure, 'greatest(o.total_cents - o.paid_cents, 0)', 'app.order_due(o)');
select pg_temp.patch_fn('app.order_set_session(uuid, text)'::regprocedure, $o$update zil.orders set stripe_session_id = p_session, updated_at = now() where id = p_id and status = 'new'$o$, $n$update zil.orders o set stripe_session_id = p_session, updated_at = now() where id = p_id and app.order_due(o) > 0$n$);
select pg_temp.patch_fn('app.card_forms_due(uuid, integer)'::regprocedure, $o$case when o.status <> 'new' or$o$, $n$case when app.order_due(o) = 0 or$n$);
select pg_temp.patch_fn('app.card_forms_due(uuid, integer)'::regprocedure, $o$order by (o.status <> 'new') desc$o$, $n$order by (app.order_due(o) = 0) desc$n$);
select pg_temp.patch_fn('app.card_forms_due(uuid, integer)'::regprocedure, 'greatest(o.total_cents - o.paid_cents, 0)', 'app.order_due(o)');
select pg_temp.patch_fn('app.card_forms_due(uuid, integer)'::regprocedure, $o$'keep', o.status = 'new' and$o$, $n$'keep', app.order_due(o) > 0 and$n$);
select pg_temp.patch_fn('app.order_pay_facts(text)'::regprocedure, $o$o.status = 'new'$o$, 'app.order_due(o) > 0');
select pg_temp.patch_fn('app.order_etransfer_sent(text, text)'::regprocedure, $o$if o.status <> 'new' then$o$, 'if app.order_due(o) = 0 then');
select pg_temp.patch_fn('app.order_etransfer_sent(text, text)'::regprocedure, 'app.money(o.total_cents - o.paid_cents)', 'app.money(app.order_due(o))');
select pg_temp.patch_fn('app.order_etransfer_todo(zil.orders, boolean)'::regprocedure, 'app.money(o.total_cents - o.paid_cents)', 'app.money(app.order_owed(o))');
select pg_temp.patch_fn('app.order_etransfer_vars(zil.orders)'::regprocedure, 'greatest(o.total_cents - o.paid_cents, 0)', 'app.order_owed(o)');
select pg_temp.patch_fn('app.order_progress(text)'::regprocedure, $o$(o.status <> 'new' or at >= coalesce$o$, $n$(app.order_due(o) = 0 or at >= coalesce$n$);
select pg_temp.patch_fn('app.order_detail(uuid)'::regprocedure, $o$case when o.status = 'new' and app.money_role_ok()$o$, $n$case when app.order_due(o) > 0 and app.money_role_ok()$n$);
select pg_temp.patch_fn('app.order_detail(uuid)'::regprocedure, $o$'proof_required',$o$, $n$'untold', o.untold_from_cents is not null, 'price_open', o.status not in ('cancelled', 'refunded') and exists (select 1 from zil.tenants t where t.id = o.tenant_id and t.is_zillions), 'proof_required',$n$);
select pg_temp.patch_fn('app.order_json(zil.orders, boolean)'::regprocedure, $o$'refunded_cents', o.refunded_cents,$o$, $n$'refunded_cents', o.refunded_cents, 'owed_cents', app.order_due(o), 'credit_cents', app.order_credit(o),
    'charges', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'what', c.description, 'amount_cents', c.amount_cents, 'at', c.created_at) order by c.created_at, c.id), '[]'::jsonb) from zil.order_charges c where c.order_id = o.id and c.removed_at is null),$n$);
select pg_temp.patch_fn('app.order_invoice(zil.orders)'::regprocedure, $o$from zil.order_items i where i.order_id = o.id),$o$, $n$from zil.order_items i where i.order_id = o.id)
      || (select coalesce(jsonb_agg(jsonb_build_object('name', c.description, 'charge', true, 'color', null, 'quantity', 1, 'method', null, 'unit_cents', c.amount_cents, 'setup_cents', 0, 'size_extra_cents', 0, 'total_cents', c.amount_cents) order by c.created_at, c.id), '[]'::jsonb)
            from zil.order_charges c where c.order_id = o.id and c.removed_at is null and c.amount_cents > 0),
    'less', (select coalesce(jsonb_agg(jsonb_build_object('name', c.description, 'cents', -c.amount_cents) order by c.created_at, c.id), '[]'::jsonb) from zil.order_charges c where c.order_id = o.id and c.removed_at is null and c.amount_cents < 0),
    'credit_cents', app.order_credit(o),$n$);
select pg_temp.patch_fn('app.order_invoice(zil.orders)'::regprocedure, $o$case when o.status = 'cancelled' then 0 else greatest(o.total_cents - o.paid_cents, 0) end$o$, 'app.order_owed(o)');
select pg_temp.patch_fn('app.invoices_desk(uuid, jsonb)'::regprocedure, $o$zil.orders where status not in ('new', 'cancelled') and total_cents > paid_cents$o$, $n$zil.orders o where status <> 'new' and app.order_owed(o) > 0$n$);
select pg_temp.patch_fn('app.invoices_desk(uuid, jsonb)'::regprocedure, 'sum(total_cents - paid_cents)', 'sum(app.order_owed(o))');
select pg_temp.patch_fn('app.invoices_desk(uuid, jsonb)'::regprocedure, $o$case when r.status = 'cancelled' then 0 else greatest(r.total_cents - r.paid_cents, 0) end$o$, 'r.owed');
select pg_temp.patch_fn('app.invoices_desk(uuid, jsonb)'::regprocedure, 'select o.*, ', 'select o.*, app.order_owed(o) owed, ');
select pg_temp.patch_fn('app.invoices_desk(uuid, jsonb)'::regprocedure, $o$o.status <> 'cancelled' and o.total_cents > o.paid_cents$o$, 'app.order_owed(o) > 0');
select pg_temp.patch_fn('app.invoices_desk(uuid, jsonb)'::regprocedure, 'o.paid_cents >= o.total_cents', $n$o.paid_cents >= o.total_cents and app.order_owed(o) = 0$n$);
select pg_temp.patch_fn(p.oid::regprocedure, 'greatest(o.total_cents - o.paid_cents, 0)', 'app.order_owed(o::zil.orders)') from pg_proc p where p.pronamespace = 'app'::regnamespace and p.proname = 'internal_orders';

-- the staff form: a balance is recorded like a first payment
select pg_temp.patch_fn('app.order_payment(jsonb, uuid)'::regprocedure, 'v_due := o.total_cents - o.paid_cents;', 'v_due := app.order_due(o);');
select pg_temp.patch_fn('app.order_payment(jsonb, uuid)'::regprocedure, $o$if o.status <> 'new' then raise$o$, $n$if o.status <> 'new' and v_due = 0 then raise$n$);
select pg_temp.patch_fn('app.order_payment(jsonb, uuid)'::regprocedure, $o$    if v_cents = v_due then$o$, $n$    if o.status <> 'new' then
      o := app.order_balance_paid(o.id, v_cents, 'etransfer', v_key, p_staff);
    elsif v_cents = v_due then$n$);
select pg_temp.patch_fn('app.order_payment(jsonb, uuid)'::regprocedure, $o$'owed_cents', greatest(o.total_cents - o.paid_cents, 0)$o$, $n$'owed_cents', app.order_owed(o)$n$);

-- a part paid order that a lower price settles has no payment of its own and no receipt; dates promised at the order move by the days it waited
select pg_temp.patch_fn('app.order_settled(uuid, bigint, text, text, text, uuid)'::regprocedure, $o$set status = 'paid',$o$, $n$set status = 'paid', expected_from = expected_from + greatest((now() at time zone 'America/Toronto')::date - (created_at at time zone 'America/Toronto')::date, 0),
      expected_to = expected_to + greatest((now() at time zone 'America/Toronto')::date - (created_at at time zone 'America/Toronto')::date, 0),$n$);
select pg_temp.patch_fn('app.order_settled(uuid, bigint, text, text, text, uuid)'::regprocedure, $o$insert into zil.payments (order_id, kind, amount_cents, method, stripe_ref) values (o.id, 'payment', p_amount, p_method, p_ref);$o$,
  $n$if p_amount > 0 then insert into zil.payments (order_id, kind, amount_cents, method, stripe_ref) values (o.id, 'payment', p_amount, p_method, p_ref); end if;$n$);
select pg_temp.patch_fn('app.order_settled(uuid, bigint, text, text, text, uuid)'::regprocedure, $o$case when p_method <> 'card' then$o$, $n$case when p_amount = 0 then 'What came in covers the lower price' when p_method <> 'card' then$n$);
select pg_temp.patch_fn('app.order_settled(uuid, bigint, text, text, text, uuid)'::regprocedure, $o$  perform app.email_enqueue('customer_payment_receipt', v_email, v_vars, 'transactional', 'receipt:' || o.id);
  perform app.email_enqueue('customer_order_confirmed', v_email, v_vars, 'transactional', 'confirmed:' || o.id);$o$, $n$  if p_amount > 0 then   -- else the email of the changed price says it, or staff chose no email
    perform app.email_enqueue('customer_payment_receipt', v_email, v_vars, 'transactional', 'receipt:' || o.id);
    perform app.email_enqueue('customer_order_confirmed', v_email, v_vars, 'transactional', 'confirmed:' || o.id);
  end if;$n$);

-- the card provider: a balance settles for exactly what is owed; a refund is counted for the payment it belongs to
select pg_temp.patch_fn('app.stripe_event_apply(jsonb)'::regprocedure, $o$stripe_payment_intent = p ->> 'payment_intent')
   limit 1;$o$, $n$stripe_payment_intent = p ->> 'payment_intent')
      or (p ->> 'type' = 'charge.refunded' and id = app.payment_order(p ->> 'payment_intent'))
   limit 1;$n$);
select pg_temp.patch_fn('app.stripe_event_apply(jsonb)'::regprocedure, $o$    if o.status <> 'new' then
      perform app.payment_extra(o, v_ref, v_amount, case when o.status = 'cancelled' then 'cancelled' else 'double' end);$o$, $n$    if o.status <> 'new' and app.order_due(o) > 0 and v_amount = app.order_due(o) and v_ref is not null then
      o := app.order_balance_paid(o.id, v_amount, 'card', v_ref, null);
      return jsonb_build_object('ok', true, 'applied', true, 'order_id', o.id, 'status', o.status);
    end if;
    if o.status <> 'new' then
      perform app.payment_extra(o, v_ref, v_amount, case when o.status = 'cancelled' then 'cancelled' when app.order_due(o) > 0 then 'amount' else 'double' end);$n$);
select pg_temp.patch_fn('app.stripe_event_apply(jsonb)'::regprocedure, $o$if o.status <> 'new' then return jsonb_build_object('ok', true, 'applied', false, 'reason', 'not_waiting')$o$, $n$if app.order_due(o) = 0 then return jsonb_build_object('ok', true, 'applied', false, 'reason', 'not_waiting')$n$);
select pg_temp.patch_fn('app.stripe_event_apply(jsonb)'::regprocedure, $o$where order_id = o.id and kind = 'refund' and method = 'card';$o$, $n$where order_id = o.id and kind = 'refund' and method = 'card'
      and coalesce(of_ref, o.stripe_payment_intent, p ->> 'payment_intent') is not distinct from coalesce(p ->> 'payment_intent', o.stripe_payment_intent);$n$);
select pg_temp.patch_fn('app.stripe_event_apply(jsonb)'::regprocedure, $o$o := app.order_refunded(o.id, v_amount - v_card, 'card', p ->> 'id');$o$, $n$o := app.order_refunded(o.id, v_amount - v_card, 'card', p ->> 'id');
    update zil.payments set of_ref = p ->> 'payment_intent' where stripe_ref = p ->> 'id' and kind = 'refund';$n$);

-- a refund pays the waiting difference first, unless it is exactly the refund of an open problem report
select pg_temp.patch_fn('app.order_refunded(uuid, bigint, text, text, uuid)'::regprocedure, $o$declare o zil.orders;
begin$o$, $n$declare o zil.orders; v_credit bigint;
begin
  select * into o from zil.orders where id = p_order for update;
  v_credit := app.order_credit(o);
  if p_amount <> v_credit and exists (select 1 from zil.order_claims c where c.order_id = o.id and c.status = 'refund_pending' and c.refund_cents = p_amount) then v_credit := 0; end if;
  v_credit := least(v_credit, p_amount);$n$);
select pg_temp.patch_fn('app.order_refunded(uuid, bigint, text, text, uuid)'::regprocedure, $o$update zil.orders set paid_cents =$o$, $n$update zil.orders set credited_cents = credited_cents + v_credit, paid_cents =$n$);
select pg_temp.patch_fn('app.order_refunded(uuid, bigint, text, text, uuid)'::regprocedure, $o$  perform app.live_bump(array['orders', 'money']);$o$, $n$  perform app.order_credit_todo(o);
  perform app.live_bump(array['orders', 'money']);$n$);
select pg_temp.patch_fn('app.claim_refund_follow()'::regprocedure, 'refund_cents <= new.refunded_cents', 'refund_cents <= new.refunded_cents - new.credited_cents');
select pg_temp.patch_fn('app.claim_act(jsonb, uuid)'::regprocedure, 'v_amount > o.paid_cents - o.refunded_cents then', 'v_amount > o.paid_cents - o.refunded_cents - app.order_credit(o) then');
select pg_temp.patch_fn('app.claim_act(jsonb, uuid)'::regprocedure, 'app.money(o.paid_cents - o.refunded_cents)', 'app.money(o.paid_cents - o.refunded_cents - app.order_credit(o))');
-- a cancelled order gives the waiting difference back whole, and the settings' share of the rest, as one refund
select pg_temp.patch_fn('app.order_cancel_refund()'::regprocedure, 'v_give := round(v_left * v_pct / 100.0)::bigint;', $n$v_give := app.order_credit(old) + round((v_left - app.order_credit(old)) * v_pct / 100.0)::bigint;
    perform app.order_credit_todo(new);   -- one refund, not two$n$);
select pg_temp.patch_fn('app.order_cancel_refund()'::regprocedure, $o$trim(to_char(v_pct, 'FM990')) || '%. '$o$, $n$trim(to_char(v_pct, 'FM990')) || '%' || case when app.order_credit(old) > 0 then ', and ' || app.money(app.order_credit(old)) || ' waited to go back whole because the price went down' else '' end || '. '$n$);
select pg_temp.patch_fn('app.refund_suggestion(uuid)'::regprocedure, 'greatest(round((o.paid_cents - o.refunded_cents) * pct / 100.0)::bigint, 0)', 'app.order_credit(o) + greatest(round((o.paid_cents - o.refunded_cents - app.order_credit(o)) * pct / 100.0)::bigint, 0)');
select pg_temp.patch_fn('app.rewards_on_order()'::regprocedure, 'new.refunded_cents::numeric', 'greatest(new.refunded_cents - new.credited_cents, 0)::numeric');
-- a code that ends takes its own discount away, not the money staff took off
select pg_temp.patch_fn('app.order_drop_discount(text, uuid, uuid)'::regprocedure, 'v_tax := round((o.subtotal_cents + o.shipping_cents) * v_rate / 10000.0);', $n$o.discount_cents := o.discount_cents - app.order_charged(o.id, -1);   -- the code's own part
    v_tax := round((o.subtotal_cents - app.order_charged(o.id, -1) + o.shipping_cents) * v_rate / 10000.0);$n$);
select pg_temp.patch_fn('app.order_drop_discount(text, uuid, uuid)'::regprocedure, 'discount_cents = 0,', 'discount_cents = app.order_charged(o.id, -1),');
select pg_temp.patch_fn('app.order_drop_discount(text, uuid, uuid)'::regprocedure, 'o.subtotal_cents + o.shipping_cents + v_tax', 'o.subtotal_cents - app.order_charged(o.id, -1) + o.shipping_cents + v_tax');
-- a charge added later does not make the shipping free
select pg_temp.patch_fn('app.fee_audit(date)'::regprocedure, 'o.shipping_cents > 0 and o.subtotal_cents >=', 'o.shipping_cents > 0 and o.subtotal_cents - app.order_charged(o.id, 1) >=');
-- no email names a day that is past
select pg_temp.patch_fn('app.order_email_vars(zil.orders)'::regprocedure, $o$to_char(o.expected_from, 'FMMonth FMDD')$o$, $n$case when o.expected_to >= (now() at time zone 'America/Toronto')::date then to_char(o.expected_from, 'FMMonth FMDD') end$n$);
select pg_temp.patch_fn('app.order_email_vars(zil.orders)'::regprocedure, $o$to_char(o.expected_to, 'FMMonth FMDD, YYYY')$o$, $n$case when o.expected_to >= (now() at time zone 'America/Toronto')::date then to_char(o.expected_to, 'FMMonth FMDD, YYYY') end$n$);

insert into zil.notice_kind (template, urgent, topic, title, body, link) values
  ('customer_quote_changed', false, 'quotes', 'Your quote {quote_number} changed', '{total_before_tax} before tax now, good until {expires}.', '/q/{quote_token}'),
  ('customer_order_price_changed', false, 'orders', 'The price of order {order_number} changed', '{what}. The total is {total} now.', '/account/orders/{order_number}')
on conflict (template) do nothing;
select pg_temp.patch_fn('app._agent_work(text)'::regprocedure, $o$o.status not in ('new', 'cancelled', 'refunded') and o.total_cents > o.paid_cents$o$, $n$o.status <> 'new' and app.order_owed(o) > 0$n$);
update zil.notice_kind set body = 'Your payment for order {order_number} arrived.' where template = 'customer_payment_receipt';

select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    when 'staff_do:order_note' then$o$, $n$    when 'staff_do:order_charge' then return app.order_charge(p, p_staff);
    when 'staff_do:order_note' then$n$);

do $$
declare f text;
begin
  foreach f in array array['order_owed(zil.orders)', 'order_due(zil.orders)', 'order_credit(zil.orders)', 'order_charged(uuid, integer)', 'order_credit_todo(zil.orders)', 'order_price_vars(zil.orders, bigint, text, text)',
    'order_repriced(uuid, bigint, text, uuid, boolean, text)', 'order_charge(jsonb, uuid)', 'order_balance_paid(uuid, bigint, text, text, uuid)', 'partner_rest(zil.orders, numeric)', 'order_made_of(uuid)', 'order_replaced(zil.orders)', 'notice_store(uuid, text)', 'customer_notices(uuid, integer, uuid)', 'customer_notices_read(uuid, uuid)', 'customer_orders(uuid, text, uuid)',
    'quote_order_follow(zil.quotes, zil.orders, integer[])', 'quote_opened(zil.quotes)', 'quote_change(zil.quotes, zil.quotes, jsonb, uuid)', 'quote_ask_again(text)'] loop
    execute 'revoke all on function app.' || f || ' from public, anon, authenticated';
  end loop;
end $$;
grant execute on function app.customer_orders(uuid, text, uuid), app.customer_notices(uuid, integer, uuid), app.customer_notices_read(uuid, uuid), app.quote_ask_again(text) to service_role;

update app.schema_marker set version = 154, applied_at = now();
