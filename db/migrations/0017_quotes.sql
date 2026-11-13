-- R2, part 1: staff quotes. A quote request (a lead) gets one staff quote with lines; the customer opens it by a link,
-- approves it with a shipping address and pays by the hosted payment page; a quote nobody approved in time expires and
-- its lead returns to Sales with the history. From CarmaCars offers (0020_offers, 0043_offer_expiry, 0058_offer_reminders):
-- the same states and timers, with lines per product and quantity in place of one car and dates.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare
  d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then
    raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120);
  end if;
  execute replace(d, p_old, p_new);
end $$;

create sequence zil.quote_number_seq start 1001;
create table zil.quotes (
  id             uuid primary key default gen_random_uuid(),
  number         text not null unique,
  token          text not null unique check (length(token) >= 32),
  lead_id        uuid references app.lead (id) on delete set null,
  tenant_id      uuid not null references zil.tenants (id),
  customer_name  text not null check (length(customer_name) between 1 and 120),
  email          text not null check (email = lower(email)),
  phone          text,
  lines          jsonb not null check (jsonb_typeof(lines) = 'array'),
  subtotal_cents bigint not null check (subtotal_cents > 0),
  discount_cents bigint not null default 0 check (discount_cents >= 0),
  speed_tier     text not null default 'standard' check (speed_tier in ('economy', 'standard', 'rush')),
  note           text check (note is null or length(note) <= 2000),
  status         text not null default 'draft' check (status in ('draft', 'sent', 'approved', 'declined', 'expired', 'withdrawn')),
  valid_days     integer not null default 14 check (valid_days between 1 and 90),
  expires_at     timestamptz,
  sent_at        timestamptz,
  viewed_at      timestamptz,
  reminded_at    timestamptz,
  decided_at     timestamptz,
  decline_reason text check (decline_reason is null or length(decline_reason) <= 1000),
  order_id       uuid references zil.orders (id) on delete set null,
  created_by     uuid references app.staff (id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  check (discount_cents <= subtotal_cents)
);
create index quotes_lead on zil.quotes (lead_id);
create unique index quotes_one_open_per_lead on zil.quotes (lead_id) where status in ('draft', 'sent');
create index quotes_tenant on zil.quotes (tenant_id);
create index quotes_order on zil.quotes (order_id);
create index quotes_created_by on zil.quotes (created_by);
create index quotes_list on zil.quotes (created_at desc, id);
create index quotes_due on zil.quotes (expires_at) where status = 'sent';
alter table zil.quotes enable row level security;
revoke all on zil.quotes from public, anon, authenticated;
revoke all on sequence zil.quote_number_seq from public, anon, authenticated;

insert into zil.settings (key, value, label) values
  ('quote', '{"valid_days": 14, "remind_days_before": 3, "number_prefix": "Q", "max_lines": 30}', 'Quotes: days a quote stays open, when the reminder goes, the number prefix')
on conflict (key) do nothing;

-- The lines of a quote: [{ description, print_method, quantity, unit_cents, setup_cents }]. Returns them cleaned, or raises.
create function app.quote_lines(p jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare x jsonb; out jsonb := '[]'::jsonb; v_desc text; v_qty integer; v_unit bigint; v_setup bigint; n integer := 0;
begin
  if jsonb_typeof(p) is distinct from 'array' or jsonb_array_length(p) = 0 then raise exception 'Add at least one line to the quote.' using errcode = '22023'; end if;
  for x in select value from jsonb_array_elements(p) loop
    n := n + 1;
    v_desc := trim(coalesce(x ->> 'description', ''));
    if length(v_desc) < 3 or length(v_desc) > 200 then raise exception 'Line %: describe the item in 3 to 200 characters.', n using errcode = '22023'; end if;
    if coalesce(x ->> 'print_method', '') not in ('screen_print', 'embroidery', 'dtf', 'dtg') then raise exception 'Line %: choose the print method.', n using errcode = '22023'; end if;
    if coalesce(x ->> 'quantity', '') !~ '^[0-9]{1,6}$' or (x ->> 'quantity')::integer < 1 then raise exception 'Line %: the quantity is a whole number from 1.', n using errcode = '22023'; end if;
    if coalesce(x ->> 'unit_cents', '') !~ '^[0-9]{1,9}$' or (x ->> 'unit_cents')::bigint < 1 then raise exception 'Line %: enter the price per piece.', n using errcode = '22023'; end if;
    if coalesce(x ->> 'setup_cents', '0') !~ '^[0-9]{1,9}$' then raise exception 'Line %: the setup fee is an amount of 0 or more.', n using errcode = '22023'; end if;
    v_qty := (x ->> 'quantity')::integer; v_unit := (x ->> 'unit_cents')::bigint; v_setup := coalesce(x ->> 'setup_cents', '0')::bigint;
    out := out || jsonb_build_object('description', v_desc, 'print_method', x ->> 'print_method', 'quantity', v_qty, 'unit_cents', v_unit, 'setup_cents', v_setup, 'line_total_cents', v_unit * v_qty + v_setup);
  end loop;
  return out;
end $$;

create function app.quote_json(q zil.quotes, p_private boolean default true) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('number', q.number, 'token', q.token, 'customer_name', q.customer_name, 'lines', q.lines, 'subtotal_cents', q.subtotal_cents, 'discount_cents', q.discount_cents,
    'speed_tier', q.speed_tier, 'note', q.note, 'status', case when q.status = 'sent' and q.expires_at <= now() then 'expired' else q.status end, 'expires_at', q.expires_at,
    'sent_at', q.sent_at, 'decided_at', q.decided_at, 'valid_days', q.valid_days,
    'order_token', (select o.token from zil.orders o where o.id = q.order_id), 'order_paid', (select o.paid_at is not null from zil.orders o where o.id = q.order_id))
  || case when p_private then jsonb_build_object('id', q.id, 'lead_id', q.lead_id, 'email', q.email, 'phone', q.phone, 'viewed_at', q.viewed_at, 'reminded_at', q.reminded_at,
    'decline_reason', q.decline_reason, 'order_id', q.order_id, 'order_number', (select o.number from zil.orders o where o.id = q.order_id), 'created_at', q.created_at, 'updated_at', q.updated_at,
    'created_by', q.created_by, 'created_by_name', (select s.name from app.staff s where s.id = q.created_by)) else '{}'::jsonb end $$;

create function app.quote_may(p_staff uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from app.staff where id = p_staff and active and (owner or role in ('admin', 'sales', 'support'))) then
    raise exception 'Quotes are made by Sales, Support and Admin.' using errcode = '42501';
  end if;
end $$;

-- Make a draft for a lead, or change a draft. p: { id?, lead, lines, discount_cents, valid_days, note, speed_tier }.
create function app.quote_save(p jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  s jsonb := app.setting('quote'); v_lines jsonb := app.quote_lines(p -> 'lines'); l app.lead; q zil.quotes;
  v_sub bigint; v_disc bigint := coalesce(nullif(p ->> 'discount_cents', '')::bigint, 0); v_days integer := coalesce(nullif(p ->> 'valid_days', '')::integer, (s ->> 'valid_days')::integer, 14);
  v_speed text := coalesce(nullif(p ->> 'speed_tier', ''), 'standard'); v_tenant uuid;
begin
  perform app.quote_may(p_staff);
  if jsonb_array_length(v_lines) > coalesce((s ->> 'max_lines')::integer, 30) then raise exception 'A quote holds at most % lines.', coalesce((s ->> 'max_lines')::integer, 30) using errcode = '22023'; end if;
  select sum((x ->> 'line_total_cents')::bigint) into v_sub from jsonb_array_elements(v_lines) x;
  if v_disc < 0 or v_disc > v_sub then raise exception 'The discount cannot be more than the quote.' using errcode = '22023'; end if;
  if v_days not between 1 and 90 then raise exception 'A quote stays open for 1 to 90 days.' using errcode = '22023'; end if;
  if v_speed not in ('economy', 'standard', 'rush') then raise exception 'Choose the production speed.' using errcode = '22023'; end if;
  if nullif(p ->> 'id', '') is not null then
    select * into q from zil.quotes where id = (p ->> 'id')::uuid for update;
    if not found then raise exception 'That quote does not exist.' using errcode = 'P0002'; end if;
    if q.status <> 'draft' then raise exception 'A quote that was sent cannot be changed. Withdraw it and make a new one.' using errcode = '22023'; end if;
    update zil.quotes set lines = v_lines, subtotal_cents = v_sub, discount_cents = v_disc, valid_days = v_days, speed_tier = v_speed, note = nullif(trim(p ->> 'note'), ''), updated_at = now() where id = q.id;
    perform app.live_bump(array['quotes']);
    return jsonb_build_object('ok', true, 'id', q.id);
  end if;
  select * into l from app.lead where id = (p ->> 'lead')::uuid for update;
  if not found then raise exception 'That lead does not exist.' using errcode = 'P0002'; end if;
  if coalesce(l.email, '') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'This lead has no email address, so a quote cannot be sent to it.' using errcode = '22023'; end if;
  if exists (select 1 from zil.quotes where lead_id = l.id and status in ('draft', 'sent')) then raise exception 'This lead already has an open quote. Change or withdraw that one.' using errcode = '22023'; end if;
  select id into v_tenant from zil.tenants where is_active and (id = l.tenant_id or (l.tenant_id is null and is_zillions)) order by (id = l.tenant_id) desc limit 1;
  if v_tenant is null then raise exception 'This store is not available.' using errcode = '22023'; end if;
  insert into zil.quotes (number, token, lead_id, tenant_id, customer_name, email, phone, lines, subtotal_cents, discount_cents, speed_tier, note, valid_days, created_by)
  values (coalesce(s ->> 'number_prefix', 'Q') || '-' || nextval('zil.quote_number_seq'), encode(public.gen_random_bytes(24), 'hex'), l.id, v_tenant, coalesce(nullif(trim(l.name), ''), 'Customer'), lower(l.email),
    app.e164(l.phone), v_lines, v_sub, v_disc, v_speed, nullif(trim(p ->> 'note'), ''), v_days, p_staff) returning * into q;
  if l.owner_id is null then update app.lead set owner_id = p_staff, assigned_at = now(), updated_at = now() where id = l.id; end if;
  perform app.activity_add('created', 'quote', q.id::text, 'Quote ' || q.number || ' drafted', '/staff/quotes/' || q.id, p_staff, (select name from app.staff where id = p_staff));
  perform app.live_bump(array['quotes', 'leads']);
  return jsonb_build_object('ok', true, 'id', q.id, 'number', q.number);
end $$;

create function app.quote_email_vars(q zil.quotes) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('quote_number', q.number, 'quote_token', q.token, 'first_name', split_part(q.customer_name, ' ', 1), 'customer_name', q.customer_name,
    'subtotal', app.money(q.subtotal_cents), 'discount', case when q.discount_cents > 0 then app.money(q.discount_cents) end, 'total_before_tax', app.money(q.subtotal_cents - q.discount_cents),
    'expires', to_char(q.expires_at at time zone 'America/Toronto', 'FMMonth FMDD, YYYY'), 'note', q.note, 'quote_id', q.id,
    'items', (select jsonb_agg(jsonb_build_object('name', x ->> 'description', 'detail', (x ->> 'quantity') || ' pieces, ' || replace(x ->> 'print_method', '_', ' '), 'total', app.money((x ->> 'line_total_cents')::bigint)))
              from jsonb_array_elements(q.lines) x)) $$;

-- Send a draft (or send an open quote again). The clock starts at the first send.
create function app.quote_send(p_id uuid, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare q zil.quotes;
begin
  perform app.quote_may(p_staff);
  select * into q from zil.quotes where id = p_id for update;
  if not found then raise exception 'That quote does not exist.' using errcode = 'P0002'; end if;
  if q.status = 'sent' and q.expires_at <= now() then raise exception 'This quote has expired. Make a new one from the lead.' using errcode = '22023'; end if;
  if q.status not in ('draft', 'sent') then raise exception 'This quote is closed.' using errcode = '22023'; end if;
  if q.status = 'draft' then
    update zil.quotes set status = 'sent', sent_at = now(), expires_at = now() + make_interval(days => q.valid_days), updated_at = now() where id = q.id returning * into q;
    update app.lead set status = 'contacted', last_contact_at = now(), value_cents = q.subtotal_cents - q.discount_cents, updated_at = now() where id = q.lead_id and status = 'new';
    insert into zil.lead_notes (lead_id, staff_id, note) select q.lead_id, p_staff, 'Quote ' || q.number || ' sent: ' || app.money(q.subtotal_cents - q.discount_cents) || ' before shipping and tax.' where q.lead_id is not null;
  end if;
  perform app.email_enqueue('customer_quote_ready', q.email, app.quote_email_vars(q), 'transactional', 'quote_ready:' || q.id || ':' || to_char(now(), 'YYYYMMDDHH24MI'));
  perform app.activity_add('sent', 'quote', q.id::text, 'Quote ' || q.number || ' sent', '/staff/quotes/' || q.id, p_staff, (select name from app.staff where id = p_staff));
  perform app.live_bump(array['quotes', 'leads']);
  return jsonb_build_object('ok', true, 'expires_at', q.expires_at);
end $$;

create function app.quote_withdraw(p_id uuid, p_staff uuid, p_reason text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare q zil.quotes;
begin
  perform app.quote_may(p_staff);
  select * into q from zil.quotes where id = p_id for update;
  if not found then raise exception 'That quote does not exist.' using errcode = 'P0002'; end if;
  if q.status not in ('draft', 'sent') then raise exception 'This quote is closed.' using errcode = '22023'; end if;
  update zil.quotes set status = 'withdrawn', decided_at = now(), decline_reason = nullif(left(trim(p_reason), 1000), ''), updated_at = now() where id = q.id;
  if q.status = 'sent' then perform app.email_enqueue('customer_quote_withdrawn', q.email, app.quote_email_vars(q), 'transactional', 'quote_withdrawn:' || q.id); end if;
  insert into zil.lead_notes (lead_id, staff_id, note) select q.lead_id, p_staff, 'Quote ' || q.number || ' withdrawn.' || coalesce(' ' || nullif(trim(p_reason), ''), '') where q.lead_id is not null;
  perform app.activity_add('withdrew', 'quote', q.id::text, 'Quote ' || q.number || ' withdrawn', '/staff/quotes/' || q.id, p_staff, (select name from app.staff where id = p_staff));
  perform app.live_bump(array['quotes', 'leads']);
  return jsonb_build_object('ok', true);
end $$;

create function app.quotes_list(p jsonb default '{}'::jsonb) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('rows', coalesce(jsonb_agg(app.quote_json(q) order by q.created_at desc, q.id), '[]'::jsonb))
  from (select * from zil.quotes q where (nullif(p ->> 'status', '') is null or q.status = p ->> 'status') and (nullif(p ->> 'lead', '') is null or q.lead_id = (p ->> 'lead')::uuid)
        order by q.created_at desc, q.id limit 200) q $$;

create function app.quote_detail(p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$ select app.quote_json(q) from zil.quotes q where q.id = p_id $$;

-- The customer's page. The first opening is recorded. Nothing internal is shown.
create function app.quote_by_token(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare q zil.quotes;
begin
  select * into q from zil.quotes where token = p_token and status <> 'draft';
  if not found then return null; end if;
  if q.viewed_at is null and q.status = 'sent' then update zil.quotes set viewed_at = now() where id = q.id; perform app.live_bump(array['quotes']); end if;
  return app.quote_json(q, false);
end $$;

create function app.quote_totals(p_token text, p_province text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select app.order_totals(q.subtotal_cents, q.discount_cents, p_province) from zil.quotes q where q.token = p_token and q.status = 'sent' $$;

create function app.quote_decline(p_token text, p_reason text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare q zil.quotes;
begin
  select * into q from zil.quotes where token = p_token for update;
  if not found or q.status <> 'sent' or q.expires_at <= now() then return jsonb_build_object('ok', false, 'message', 'This quote is no longer open.'); end if;
  update zil.quotes set status = 'declined', decided_at = now(), decline_reason = nullif(left(trim(p_reason), 1000), ''), updated_at = now() where id = q.id;
  insert into zil.lead_notes (lead_id, note) select q.lead_id, 'The customer declined quote ' || q.number || '.' || coalesce(' Reason: ' || nullif(left(trim(p_reason), 500), ''), '') where q.lead_id is not null;
  perform app.email_staff('staff_quote_declined', app.quote_email_vars(q) || jsonb_build_object('reason', nullif(left(trim(p_reason), 500), '')), 'quote_declined:' || q.id);
  insert into app.alert (staff_id, code, tier, title, body, url, grp)
  select q.created_by, 'quote_declined', 'normal', 'Quote ' || q.number || ' was declined', q.customer_name || ' declined the quote.', '/staff/quotes/' || q.id, 'quotes' where q.created_by is not null;
  perform app.live_bump(array['quotes', 'leads', 'alerts']);
  return jsonb_build_object('ok', true);
end $$;

-- The customer approves with a shipping address: the order is made from the quote's lines at the quoted prices, with
-- shipping and tax by the ship-to province. Approving twice returns the same unpaid order, so the pay page can be reopened.
create function app.quote_approve(p_token text, p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  q zil.quotes; o zil.orders; v_addr jsonb := coalesce(p -> 'shipping_address', '{}'::jsonb); v_tot jsonb; v_customer uuid; v_id uuid := gen_random_uuid();
  v_lim jsonb := app.setting('order'); v_name text := coalesce(nullif(trim(p ->> 'name'), ''), '');
begin
  select * into q from zil.quotes where token = p_token for update;
  if not found then raise exception 'This quote is no longer open.' using errcode = '22023'; end if;
  if q.status = 'approved' and q.order_id is not null then
    select * into o from zil.orders where id = q.order_id;
    if o.paid_at is null and o.status = 'new' then return app.order_json(o); end if;
    raise exception 'This quote was already approved and paid.' using errcode = '22023';
  end if;
  if q.status <> 'sent' or q.expires_at <= now() then raise exception 'This quote is no longer open. Ask us for a new one.' using errcode = '22023'; end if;
  if v_name = '' then v_name := q.customer_name; end if;
  if coalesce(trim(v_addr ->> 'line1'), '') = '' or coalesce(trim(v_addr ->> 'city'), '') = '' or coalesce(trim(v_addr ->> 'postal_code'), '') = '' then
    raise exception 'Enter the full shipping address.' using errcode = '22023'; end if;
  if upper(regexp_replace(v_addr ->> 'postal_code', '\s', '', 'g')) !~ '^[A-Z][0-9][A-Z][0-9][A-Z][0-9]$' then raise exception 'Enter a Canadian postal code, for example M5V 2T6.' using errcode = '22023'; end if;
  v_tot := app.order_totals(q.subtotal_cents, q.discount_cents, v_addr ->> 'province');
  v_customer := app.customer_upsert(q.email, v_name, coalesce(nullif(p ->> 'phone', ''), q.phone));
  insert into zil.orders (id, number, token, tenant_id, customer_id, customer_name, shipping_address, province, speed_tier, subtotal_cents, setup_cents, discount_cents,
      shipping_cents, tax_cents, total_cents, notes)
  values (v_id, (v_lim ->> 'number_prefix') || '-' || nextval('zil.order_number_seq'), encode(public.gen_random_bytes(24), 'hex'), q.tenant_id, v_customer, v_name,
      jsonb_build_object('line1', trim(v_addr ->> 'line1'), 'line2', nullif(trim(v_addr ->> 'line2'), ''), 'city', trim(v_addr ->> 'city'), 'province', v_tot ->> 'province',
        'postal_code', upper(trim(v_addr ->> 'postal_code')), 'country', 'CA'),
      v_tot ->> 'province', q.speed_tier, q.subtotal_cents, (select coalesce(sum((x ->> 'setup_cents')::bigint), 0) from jsonb_array_elements(q.lines) x), q.discount_cents,
      (v_tot ->> 'shipping_cents')::bigint, (v_tot ->> 'tax_cents')::bigint, (v_tot ->> 'total_cents')::bigint, 'From quote ' || q.number || coalesce('. ' || q.note, ''))
  returning * into o;
  insert into zil.order_items (order_id, product_id, product_name, color, sizes, quantity, print_method, locations, specs, garment_unit_cents, decoration_unit_cents, setup_cents, unit_cents, line_total_cents, created_at)
  select v_id, null, x ->> 'description', '', '{}'::jsonb, (x ->> 'quantity')::integer, x ->> 'print_method', array['front'], jsonb_build_object('quote', q.number), 0, (x ->> 'unit_cents')::bigint,
    (x ->> 'setup_cents')::bigint, (x ->> 'unit_cents')::bigint, (x ->> 'line_total_cents')::bigint, now() + make_interval(secs => n / 1000.0)   -- keeps the quote's line order
  from jsonb_array_elements(q.lines) with ordinality t(x, n) order by n;
  insert into zil.order_events (order_id, kind, to_status, note) values (v_id, 'created', 'new', 'Approved quote ' || q.number);
  update zil.quotes set status = 'approved', decided_at = now(), order_id = v_id, customer_name = v_name, updated_at = now() where id = q.id;
  update app.lead set status = 'won', customer_id = v_customer, value_cents = q.subtotal_cents - q.discount_cents, updated_at = now() where id = q.lead_id;
  insert into zil.lead_notes (lead_id, note) select q.lead_id, 'The customer approved quote ' || q.number || '. Order ' || o.number || ' is waiting for payment.' where q.lead_id is not null;
  perform app.email_staff('staff_quote_approved', app.quote_email_vars(q) || jsonb_build_object('order_number', o.number, 'order_id', o.id), 'quote_approved:' || q.id);
  insert into app.alert (staff_id, code, tier, title, body, url, grp)
  select q.created_by, 'quote_approved', 'normal', 'Quote ' || q.number || ' was approved', q.customer_name || ' approved the quote. Order ' || o.number || ' is waiting for payment.', '/staff/orders/' || o.id, 'quotes' where q.created_by is not null;
  perform app.live_bump(array['quotes', 'leads', 'orders', 'alerts']);
  return app.order_json(o);
end $$;

-- The tick: one reminder before the last days, then expiry. An expired quote hands its lead back to Sales as new, with a
-- note, so it shows in the lead list again with its history.
create function app.quotes_tick() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s jsonb := app.setting('quote'); q zil.quotes; v_rem integer := 0; v_exp integer := 0;
begin
  for q in select * from zil.quotes where status = 'sent' and reminded_at is null and expires_at > now() and sent_at < now() - interval '1 day'
           and expires_at <= now() + make_interval(days => coalesce((s ->> 'remind_days_before')::integer, 3)) for update skip locked loop
    perform app.email_enqueue('customer_quote_reminder', q.email, app.quote_email_vars(q), 'transactional', 'quote_reminder:' || q.id);
    update zil.quotes set reminded_at = now() where id = q.id;
    v_rem := v_rem + 1;
  end loop;
  for q in select * from zil.quotes where status = 'sent' and expires_at <= now() for update skip locked loop
    update zil.quotes set status = 'expired', decided_at = now(), updated_at = now() where id = q.id;
    perform app.email_enqueue('customer_quote_expired', q.email, app.quote_email_vars(q), 'transactional', 'quote_expired:' || q.id);
    update app.lead set status = 'new', alerted_at = null, waiting_alerted_at = null, updated_at = now() where id = q.lead_id and status in ('new', 'contacted');
    insert into zil.lead_notes (lead_id, note) select q.lead_id, 'Quote ' || q.number || ' expired without an answer. The lead is back in the list.' where q.lead_id is not null;
    insert into app.alert (staff_id, code, tier, title, body, url, grp)
    select q.created_by, 'quote_expired', 'normal', 'Quote ' || q.number || ' expired', q.customer_name || ' did not answer. The lead is back in the list.', '/staff/leads/' || q.lead_id, 'quotes' where q.created_by is not null and q.lead_id is not null;
    v_exp := v_exp + 1;
  end loop;
  if v_rem + v_exp > 0 then perform app.live_bump(array['quotes', 'leads', 'alerts']); end if;
  return jsonb_build_object('reminded', v_rem, 'expired', v_exp);
end $$;

-- An order line with no colour (a quote line) reads "50 x, screen print" in emails without the empty colour.
select pg_temp.patch_fn('app.order_email_vars(zil.orders)'::regprocedure, $o$i.quantity || ' x ' || i.color || ', ' || replace(i.print_method, '_', ' ')$o$,
  $n$i.quantity || case when i.color <> '' then ' x ' || i.color else ' pieces' end || ', ' || replace(i.print_method, '_', ' ')$n$);

-- The lead page shows its quotes.
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    else raise exception 'That action is not available.'$o$,
  $n$    when 'staff_read:quotes' then return app.quotes_list(p);
    when 'staff_read:quote' then return app.quote_detail((p ->> 'id')::uuid);
    when 'staff_do:quote_save' then return app.quote_save(p, p_staff);
    when 'staff_do:quote_send' then return app.quote_send((p ->> 'id')::uuid, p_staff);
    when 'staff_do:quote_withdraw' then return app.quote_withdraw((p ->> 'id')::uuid, p_staff, p ->> 'reason');
    else raise exception 'That action is not available.'$n$);

do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app' and p.prokind = 'f' and p.proname like 'quote%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;

update app.schema_marker set version = 17, applied_at = now();
