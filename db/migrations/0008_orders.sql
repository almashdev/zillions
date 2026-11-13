-- Customers, orders, payments and the email queue. Orders replace the existing site's public.orders and order_items
-- (migration 001): money is integer cents, totals are computed here, and the status flow is a table.
-- Status flow: new > paid > in_production > shipped > delivered, plus cancelled and refunded.

create table zil.customers (
  id         uuid primary key default gen_random_uuid(),
  email      text not null unique check (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  name       text,
  phone      text check (phone is null or phone ~ '^\+[0-9]{8,15}$'),
  email_verified boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index customers_phone on zil.customers (phone) where phone is not null;
create index customers_updated on zil.customers (updated_at, id);

create table zil.status_transitions (
  from_status text not null,
  to_status   text not null,
  primary key (from_status, to_status)
);
insert into zil.status_transitions values
  ('new', 'paid'), ('new', 'cancelled'), ('paid', 'in_production'), ('paid', 'cancelled'), ('paid', 'refunded'),
  ('in_production', 'shipped'), ('in_production', 'cancelled'), ('in_production', 'refunded'),
  ('shipped', 'delivered'), ('shipped', 'refunded'), ('delivered', 'refunded'), ('cancelled', 'refunded');

create sequence zil.order_number_seq start 10001;

create table zil.orders (
  id               uuid primary key default gen_random_uuid(),
  number           text not null unique,
  token            text not null unique check (length(token) >= 32),
  tenant_id        uuid not null references zil.tenants (id),
  customer_id      uuid not null references zil.customers (id),
  customer_name    text not null,
  shipping_address jsonb not null,
  province         text not null references zil.tax_rules (province),
  status           text not null default 'new' check (status in ('new', 'paid', 'in_production', 'shipped', 'delivered', 'cancelled', 'refunded')),
  speed_tier       text not null default 'standard' check (speed_tier in ('economy', 'standard', 'rush')),
  subtotal_cents   bigint not null check (subtotal_cents > 0),
  setup_cents      bigint not null default 0 check (setup_cents >= 0),
  discount_cents   bigint not null default 0 check (discount_cents >= 0),
  shipping_cents   bigint not null check (shipping_cents >= 0),
  tax_cents        bigint not null check (tax_cents >= 0),
  total_cents      bigint not null check (total_cents > 0),
  paid_cents       bigint not null default 0 check (paid_cents >= 0),
  refunded_cents   bigint not null default 0 check (refunded_cents >= 0),
  currency         text not null default 'CAD' check (currency = 'CAD'),
  promo_code       text,
  expected_from    date,
  expected_to      date,
  notes            text check (notes is null or length(notes) <= 2000),
  stripe_session_id     text unique,
  stripe_payment_intent text unique,
  assignee_staff_id uuid references app.staff (id) on delete set null,
  tracking         text,
  created_at       timestamptz not null default now(),
  paid_at          timestamptz,
  updated_at       timestamptz not null default now(),
  check (total_cents = subtotal_cents - discount_cents + shipping_cents + tax_cents),
  check (discount_cents <= subtotal_cents)
);
create index orders_created on zil.orders (created_at desc, id);
create index orders_status on zil.orders (status, created_at desc);
create index orders_customer on zil.orders (customer_id, created_at desc);
create index orders_tenant on zil.orders (tenant_id, created_at desc);
create index orders_assignee on zil.orders (assignee_staff_id);
create index orders_province on zil.orders (province);

create table zil.order_items (
  id                   uuid primary key default gen_random_uuid(),
  order_id             uuid not null references zil.orders (id) on delete cascade,
  product_id           uuid references zil.products (id),
  product_name         text not null,
  color                text not null,
  sizes                jsonb not null default '{}',
  quantity             integer not null check (quantity > 0),
  print_method         text not null check (print_method in ('screen_print', 'embroidery', 'dtf', 'dtg')),
  locations            text[] not null check (cardinality(locations) between 1 and 8),
  specs                jsonb not null default '{}',
  garment_unit_cents   bigint not null check (garment_unit_cents >= 0),
  decoration_unit_cents bigint not null check (decoration_unit_cents >= 0),
  setup_cents          bigint not null default 0 check (setup_cents >= 0),
  unit_cents           bigint not null check (unit_cents > 0),
  line_total_cents     bigint not null check (line_total_cents > 0),
  design_key           text,
  render_key           text,
  created_at           timestamptz not null default now(),
  check (line_total_cents = unit_cents * quantity + setup_cents)
);
create index order_items_order on zil.order_items (order_id);
create index order_items_product on zil.order_items (product_id);

create table zil.order_events (
  id        bigint generated always as identity primary key,
  order_id  uuid not null references zil.orders (id) on delete cascade,
  at        timestamptz not null default now(),
  kind      text not null,
  from_status text,
  to_status text,
  staff_id  uuid references app.staff (id) on delete set null,
  note      text check (note is null or length(note) <= 2000)
);
create index order_events_order on zil.order_events (order_id, at desc);
create index order_events_staff on zil.order_events (staff_id);

create table zil.payments (
  id           uuid primary key default gen_random_uuid(),
  order_id     uuid not null references zil.orders (id),
  kind         text not null check (kind in ('payment', 'refund')),
  amount_cents bigint not null check (amount_cents > 0),
  method       text not null default 'card',
  stripe_ref   text unique,
  at           timestamptz not null default now()
);
create index payments_order on zil.payments (order_id);
create index payments_at on zil.payments (at);

-- Stripe events already applied: a retry of the same event does nothing.
create table zil.stripe_events (
  id          text primary key,
  type        text not null,
  received_at timestamptz not null default now()
);

-- Emails to render: database functions add a job (template code, address, variables); the minute tick renders it in the
-- Zillions theme and moves it to app.notification_outbox. A dedupe key makes a repeated trigger send once.
create table zil.email_jobs (
  id          uuid primary key default gen_random_uuid(),
  template    text not null check (template ~ '^[a-z][a-z0-9_]{2,60}$'),
  to_address  text not null check (to_address = lower(to_address)),
  vars        jsonb not null default '{}',
  category    text not null default 'transactional' check (category in ('transactional', 'marketing', 'staff')),
  dedupe_key  text unique,
  created_at  timestamptz not null default now(),
  rendered_at timestamptz,
  outbox_id   uuid references app.notification_outbox (id) on delete set null,
  error       text
);
create index email_jobs_due on zil.email_jobs (created_at) where rendered_at is null;
create index email_jobs_outbox on zil.email_jobs (outbox_id);

do $$
declare t text;
begin
  foreach t in array array['customers', 'status_transitions', 'orders', 'order_items', 'order_events', 'payments', 'stripe_events', 'email_jobs'] loop
    execute format('alter table zil.%I enable row level security', t);
    execute format('revoke all on zil.%I from public, anon, authenticated', t);
  end loop;
end $$;
revoke all on sequence zil.order_number_seq from public, anon, authenticated;

-- ---------------------------------------------------------------- email queue
create function app.email_enqueue(p_template text, p_to text, p_vars jsonb default '{}'::jsonb, p_category text default 'transactional', p_dedupe text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  if p_to is null or p_to !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then return null; end if;
  insert into zil.email_jobs (template, to_address, vars, category, dedupe_key) values (p_template, lower(p_to), coalesce(p_vars, '{}'::jsonb), p_category, p_dedupe)
  on conflict (dedupe_key) do nothing returning id into v;
  return v;
end $$;

-- Staff mail goes to the team inbox from settings.
create function app.email_staff(p_template text, p_vars jsonb, p_dedupe text default null) returns uuid
language sql security definer set search_path = '' as $$
  select app.email_enqueue(p_template, app.setting('email') ->> 'staff_address', p_vars, 'staff', p_dedupe) $$;

create function app.email_jobs_take(p_limit integer default 25) returns jsonb
language sql security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', j.id, 'template', j.template, 'to', j.to_address, 'vars', j.vars, 'category', j.category) order by j.created_at), '[]'::jsonb)
  from (select * from zil.email_jobs where rendered_at is null and error is null order by created_at limit least(greatest(p_limit, 1), 100)) j $$;

create function app.email_job_done(p_id uuid, p_subject text, p_html text, p_text text, p_unsubscribe_url text default null, p_error text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare j zil.email_jobs; v_out uuid;
begin
  select * into j from zil.email_jobs where id = p_id and rendered_at is null for update;
  if not found then return jsonb_build_object('ok', false); end if;
  if p_error is not null then
    update zil.email_jobs set error = left(p_error, 300) where id = p_id;
    return jsonb_build_object('ok', false);
  end if;
  insert into app.notification_outbox (to_address, subject, html, body_text, category, unsubscribe_url)
  values (j.to_address, p_subject, p_html, p_text, j.category, p_unsubscribe_url) returning id into v_out;
  update zil.email_jobs set rendered_at = now(), outbox_id = v_out where id = p_id;
  return jsonb_build_object('ok', true, 'outbox_id', v_out);
end $$;

create function app.outbox_due(p_limit integer default 50) returns jsonb
language sql security definer set search_path = '' as $$
  select jsonb_build_object(
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'to', o.to_address, 'subject', o.subject, 'html', o.html, 'text', o.body_text, 'category', o.category,
              'attempts', o.attempts, 'unsubscribeUrl', o.unsubscribe_url) order by o.send_after), '[]'::jsonb)
             from (select * from app.notification_outbox where status = 'queued' and send_after <= now() order by send_after limit least(greatest(p_limit, 1), 200)) o),
    'suppressed', (select coalesce(jsonb_agg(address), '[]'::jsonb) from app.email_suppression),
    'ses_today', (select count(*) from app.notification_outbox where provider = 'ses' and sent_at >= date_trunc('day', now())),
    'resend_today', (select count(*) from app.notification_outbox where provider = 'resend' and sent_at >= date_trunc('day', now())))
$$;

create function app.outbox_result(p_id uuid, p_status text, p_provider text default null, p_message_id text default null, p_error text default null, p_retry_at timestamptz default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_status = 'sent' then
    update app.notification_outbox set status = 'sent', provider = p_provider, message_id = p_message_id, sent_at = now(), attempts = attempts + 1, last_error = null where id = p_id;
  elsif p_status = 'retry' then
    update app.notification_outbox set attempts = attempts + 1, last_error = left(p_error, 300), send_after = coalesce(p_retry_at, now() + interval '5 minutes') where id = p_id;
  elsif p_status in ('failed', 'suppressed') then
    update app.notification_outbox set status = p_status, attempts = attempts + 1, last_error = left(p_error, 300) where id = p_id;
  end if;
end $$;

create function app.email_suppress(p_address text, p_reason text) returns void
language sql security definer set search_path = '' as $$
  insert into app.email_suppression (address, reason) values (lower(p_address), p_reason) on conflict (address) do nothing $$;

-- ---------------------------------------------------------------- customers
create function app.e164(p text) returns text
language sql immutable set search_path = '' as $$
  select case
    when p is null then null
    when regexp_replace(p, '[^0-9+]', '', 'g') ~ '^\+[0-9]{8,15}$' then regexp_replace(p, '[^0-9+]', '', 'g')
    when regexp_replace(p, '[^0-9]', '', 'g') ~ '^[2-9][0-9]{9}$' then '+1' || regexp_replace(p, '[^0-9]', '', 'g')
    when regexp_replace(p, '[^0-9]', '', 'g') ~ '^1[2-9][0-9]{9}$' then '+' || regexp_replace(p, '[^0-9]', '', 'g')
  end $$;

create function app.customer_upsert(p_email text, p_name text default null, p_phone text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid; v_email text := lower(trim(p_email));
begin
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Enter a valid email address.' using errcode = '22023'; end if;
  insert into zil.customers (email, name, phone) values (v_email, nullif(trim(p_name), ''), app.e164(p_phone))
  on conflict (email) do update set name = coalesce(nullif(trim(excluded.name), ''), zil.customers.name), phone = coalesce(excluded.phone, zil.customers.phone), updated_at = now()
  returning id into v;
  return v;
end $$;

-- ---------------------------------------------------------------- orders
create function app.order_json(o zil.orders, p_private boolean default true) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', o.id, 'number', o.number, 'token', case when p_private then o.token end, 'status', o.status, 'speed_tier', o.speed_tier,
    'customer_id', o.customer_id, 'customer_name', o.customer_name, 'customer_email', case when p_private then (select email from zil.customers c where c.id = o.customer_id) end,
    'shipping_address', o.shipping_address, 'province', o.province,
    'subtotal_cents', o.subtotal_cents, 'setup_cents', o.setup_cents, 'discount_cents', o.discount_cents, 'shipping_cents', o.shipping_cents, 'tax_cents', o.tax_cents,
    'total_cents', o.total_cents, 'paid_cents', o.paid_cents, 'refunded_cents', o.refunded_cents, 'currency', o.currency, 'promo_code', o.promo_code,
    'expected_from', o.expected_from, 'expected_to', o.expected_to, 'notes', o.notes, 'tracking', o.tracking, 'assignee_staff_id', o.assignee_staff_id,
    'created_at', o.created_at, 'paid_at', o.paid_at, 'updated_at', o.updated_at,
    'items', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'product_id', i.product_id, 'product_name', i.product_name, 'color', i.color, 'sizes', i.sizes,
        'quantity', i.quantity, 'print_method', i.print_method, 'locations', to_jsonb(i.locations), 'specs', i.specs, 'unit_cents', i.unit_cents, 'setup_cents', i.setup_cents,
        'line_total_cents', i.line_total_cents, 'has_design', i.design_key is not null, 'has_render', i.render_key is not null) order by i.created_at, i.id), '[]'::jsonb)
      from zil.order_items i where i.order_id = o.id))
$$;

-- The totals of a cart: shipping from settings, tax by ship-to province. One implementation, used by the quote of the
-- checkout page and by order_create.
create function app.order_totals(p_subtotal_cents bigint, p_discount_cents bigint, p_province text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  s jsonb := app.setting('shipping');
  t zil.tax_rules;
  v_ship bigint; v_rate integer; v_tax bigint;
begin
  select * into t from zil.tax_rules where province = upper(p_province);
  if not found or not t.ships then raise exception 'We ship within Canada. Choose a province from the list.' using errcode = '22023'; end if;
  v_ship := case when p_subtotal_cents >= (s ->> 'free_threshold_cents')::bigint then 0 else (s ->> 'flat_cents')::bigint end;
  v_rate := t.gst_bps + t.hst_bps + case when t.collect_pst then t.pst_bps else 0 end;
  v_tax := round((p_subtotal_cents - p_discount_cents + v_ship) * v_rate / 10000.0);
  return jsonb_build_object('subtotal_cents', p_subtotal_cents, 'discount_cents', p_discount_cents, 'shipping_cents', v_ship, 'tax_cents', v_tax, 'tax_rate_bps', v_rate,
    'total_cents', p_subtotal_cents - p_discount_cents + v_ship + v_tax, 'province', t.province);
end $$;

-- Create an order from lines the server priced with the pricing engine. The database checks every sum again, the product,
-- the method and the limits, then computes the discount of a promo code (app.promo_check, 0009), shipping, tax and the total itself.
create function app.order_create(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_tenant uuid; v_customer uuid; v_order zil.orders; v_item jsonb; v_prod zil.products;
  v_sub bigint := 0; v_setup bigint := 0; v_qty integer; v_sizes integer; v_tot jsonb;
  v_addr jsonb := coalesce(p -> 'shipping_address', '{}'::jsonb);
  v_lim jsonb := app.setting('order');
  v_discount bigint := 0; v_promo jsonb;
  v_id uuid := gen_random_uuid();
begin
  if jsonb_typeof(p -> 'items') is distinct from 'array' or jsonb_array_length(p -> 'items') not between 1 and 50 then raise exception 'Your cart is empty.' using errcode = '22023'; end if;
  if coalesce(trim(p ->> 'name'), '') = '' then raise exception 'Enter your name.' using errcode = '22023'; end if;
  if coalesce(trim(v_addr ->> 'line1'), '') = '' or coalesce(trim(v_addr ->> 'city'), '') = '' or coalesce(trim(v_addr ->> 'postal_code'), '') = '' then
    raise exception 'Enter the full shipping address.' using errcode = '22023'; end if;
  if upper(coalesce(v_addr ->> 'country', 'CA')) <> 'CA' then raise exception 'We ship within Canada.' using errcode = '22023'; end if;
  if upper(regexp_replace(v_addr ->> 'postal_code', '\s', '', 'g')) !~ '^[A-Z][0-9][A-Z][0-9][A-Z][0-9]$' then raise exception 'Enter a Canadian postal code, for example M5V 2T6.' using errcode = '22023'; end if;
  select id into v_tenant from zil.tenants where is_active and (id::text = p ->> 'tenant_id' or (p ->> 'tenant_id' is null and is_zillions));
  if v_tenant is null then raise exception 'This store is not available.' using errcode = '22023'; end if;
  v_customer := app.customer_upsert(p ->> 'email', p ->> 'name', p ->> 'phone');

  for v_item in select value from jsonb_array_elements(p -> 'items') loop
    select * into v_prod from zil.products where id::text = v_item ->> 'product_id' and is_active;
    if not found then raise exception 'A product in your cart is no longer available.' using errcode = '22023'; end if;
    if not (v_item ->> 'print_method') = any (v_prod.available_methods) then raise exception '% is not offered on %.', v_item ->> 'print_method', v_prod.name using errcode = '22023'; end if;
    v_qty := (v_item ->> 'quantity')::integer;
    if v_qty is null or v_qty < (v_lim ->> 'min_line_quantity')::integer or v_qty > (v_lim ->> 'max_line_quantity')::integer then raise exception 'The quantity of % is outside what we can take online. Ask for a quote.', v_prod.name using errcode = '22023'; end if;
    select coalesce(sum((e.value)::integer), 0) into v_sizes from jsonb_each_text(coalesce(v_item -> 'sizes', '{}'::jsonb)) e;
    if v_sizes <> v_qty then raise exception 'The sizes of % do not add up to its quantity.', v_prod.name using errcode = '22023'; end if;
    if (v_item ->> 'unit_cents')::bigint <> (v_item ->> 'garment_unit_cents')::bigint + (v_item ->> 'decoration_unit_cents')::bigint
       or (v_item ->> 'line_total_cents')::bigint <> (v_item ->> 'unit_cents')::bigint * v_qty + (v_item ->> 'setup_cents')::bigint then
      raise exception 'The price of % changed. Reload your cart.', v_prod.name using errcode = '22023'; end if;
    v_sub := v_sub + (v_item ->> 'line_total_cents')::bigint;
    v_setup := v_setup + (v_item ->> 'setup_cents')::bigint;
  end loop;

  if nullif(trim(p ->> 'promo_code'), '') is not null then
    v_promo := app.promo_check(p ->> 'promo_code', v_sub, p ->> 'email');
    if not (v_promo ->> 'ok')::boolean then raise exception '%', v_promo ->> 'message' using errcode = '22023'; end if;
    v_discount := (v_promo ->> 'discount_cents')::bigint;
  end if;
  v_tot := app.order_totals(v_sub, v_discount, v_addr ->> 'province');
  insert into zil.orders (id, number, token, tenant_id, customer_id, customer_name, shipping_address, province, speed_tier, subtotal_cents, setup_cents, discount_cents,
      shipping_cents, tax_cents, total_cents, promo_code, expected_from, expected_to, notes)
  values (v_id, (v_lim ->> 'number_prefix') || '-' || nextval('zil.order_number_seq'), encode(public.gen_random_bytes(24), 'hex'), v_tenant, v_customer, trim(p ->> 'name'),
      jsonb_build_object('line1', trim(v_addr ->> 'line1'), 'line2', nullif(trim(v_addr ->> 'line2'), ''), 'city', trim(v_addr ->> 'city'), 'province', v_tot ->> 'province',
        'postal_code', upper(trim(v_addr ->> 'postal_code')), 'country', 'CA'),
      v_tot ->> 'province', coalesce(p ->> 'speed_tier', 'standard'), v_sub, v_setup, v_discount, (v_tot ->> 'shipping_cents')::bigint, (v_tot ->> 'tax_cents')::bigint,
      (v_tot ->> 'total_cents')::bigint, case when v_discount > 0 then upper(p ->> 'promo_code') end, (p ->> 'expected_from')::date, (p ->> 'expected_to')::date, nullif(trim(p ->> 'notes'), ''))
  returning * into v_order;
  insert into zil.order_items (order_id, product_id, product_name, color, sizes, quantity, print_method, locations, specs, garment_unit_cents, decoration_unit_cents, setup_cents,
      unit_cents, line_total_cents, design_key, render_key)
  select v_id, (i ->> 'product_id')::uuid, pr.name, coalesce(i ->> 'color', ''), coalesce(i -> 'sizes', '{}'::jsonb), (i ->> 'quantity')::integer, i ->> 'print_method',
      array(select jsonb_array_elements_text(i -> 'locations')), coalesce(i -> 'specs', '{}'::jsonb), (i ->> 'garment_unit_cents')::bigint, (i ->> 'decoration_unit_cents')::bigint,
      (i ->> 'setup_cents')::bigint, (i ->> 'unit_cents')::bigint, (i ->> 'line_total_cents')::bigint, nullif(i ->> 'design_key', ''), nullif(i ->> 'render_key', '')
  from jsonb_array_elements(p -> 'items') i join zil.products pr on pr.id::text = i ->> 'product_id';
  insert into zil.order_events (order_id, kind, to_status) values (v_id, 'created', 'new');
  perform app.live_bump(array['orders']);
  return app.order_json(v_order);
end $$;

create function app.order_set_session(p_id uuid, p_session text) returns void
language sql security definer set search_path = '' as $$
  update zil.orders set stripe_session_id = p_session, updated_at = now() where id = p_id and status = 'new' $$;

create function app.order_by_token(p_token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select app.order_json(o) from zil.orders o where o.token = p_token and length(p_token) >= 32 $$;

-- Status changes go through the transitions table (trigger), whoever makes them.
create function app.order_status_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status is distinct from old.status and not exists (select 1 from zil.status_transitions t where t.from_status = old.status and t.to_status = new.status) then
    raise exception 'An order cannot go from % to %.', replace(old.status, '_', ' '), replace(new.status, '_', ' ') using errcode = '22023';
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger order_status_guard before update on zil.orders for each row execute function app.order_status_guard();

create function app.money(p_cents bigint) returns text
language sql immutable set search_path = '' as $$ select '$' || trim(to_char(p_cents / 100.0, 'FM999,999,990.00')) $$;

create function app.order_email_vars(o zil.orders) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('order_number', o.number, 'order_token', o.token, 'first_name', split_part(o.customer_name, ' ', 1), 'total', app.money(o.total_cents),
    'subtotal', app.money(o.subtotal_cents), 'discount', case when o.discount_cents > 0 then app.money(o.discount_cents) end, 'shipping', case when o.shipping_cents = 0 then 'Free' else app.money(o.shipping_cents) end,
    'tax', app.money(o.tax_cents), 'expected_from', to_char(o.expected_from, 'FMMonth FMDD'), 'expected_to', to_char(o.expected_to, 'FMMonth FMDD, YYYY'),
    'ship_to', concat_ws(', ', o.shipping_address ->> 'city', o.shipping_address ->> 'province'),
    'items', (select jsonb_agg(jsonb_build_object('name', i.product_name, 'detail', i.quantity || ' x ' || i.color || ', ' || replace(i.print_method, '_', ' '), 'total', app.money(i.line_total_cents)) order by i.created_at, i.id)
              from zil.order_items i where i.order_id = o.id))
$$;

-- Apply one Stripe event exactly once. p: { id, type, session_id, payment_intent, amount_cents, reference, reason }.
create function app.stripe_event_apply(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare o zil.orders; v_email text; v_amount bigint := (p ->> 'amount_cents')::bigint; v_vars jsonb;
begin
  insert into zil.stripe_events (id, type) values (p ->> 'id', p ->> 'type') on conflict (id) do nothing;
  if not found then return jsonb_build_object('ok', true, 'applied', false, 'reason', 'seen'); end if;
  select * into o from zil.orders
   where (p ->> 'reference' is not null and id::text = p ->> 'reference') or (p ->> 'session_id' is not null and stripe_session_id = p ->> 'session_id')
      or (p ->> 'payment_intent' is not null and stripe_payment_intent = p ->> 'payment_intent')
   limit 1 for update;
  if not found then return jsonb_build_object('ok', true, 'applied', false, 'reason', 'no_order'); end if;
  select email into v_email from zil.customers where id = o.customer_id;
  v_vars := app.order_email_vars(o);

  if p ->> 'type' in ('checkout.session.completed', 'payment_intent.succeeded') then
    if o.status <> 'new' then return jsonb_build_object('ok', true, 'applied', false, 'reason', 'already_paid'); end if;
    if v_amount is distinct from o.total_cents then
      insert into zil.order_events (order_id, kind, note) values (o.id, 'payment_mismatch', 'Paid ' || coalesce(app.money(v_amount), 'nothing') || ', order total ' || app.money(o.total_cents));
      perform app.email_staff('staff_payment_failed', v_vars || jsonb_build_object('reason', 'The amount paid does not match the order total.'), 'mismatch:' || o.id);
      return jsonb_build_object('ok', true, 'applied', false, 'reason', 'amount_mismatch');
    end if;
    update zil.orders set status = 'paid', paid_cents = v_amount, paid_at = now(), stripe_payment_intent = coalesce(p ->> 'payment_intent', stripe_payment_intent) where id = o.id returning * into o;
    insert into zil.payments (order_id, kind, amount_cents, stripe_ref) values (o.id, 'payment', v_amount, coalesce(p ->> 'payment_intent', p ->> 'session_id'));
    insert into zil.order_events (order_id, kind, from_status, to_status) values (o.id, 'paid', 'new', 'paid');
    update zil.customers set email_verified = true, updated_at = now() where id = o.customer_id;
    if o.promo_code is not null then perform app.promo_use(o.promo_code, o.id); end if;
    perform app.email_enqueue('customer_payment_receipt', v_email, v_vars, 'transactional', 'receipt:' || o.id);
    perform app.email_enqueue('customer_order_confirmed', v_email, v_vars, 'transactional', 'confirmed:' || o.id);
    perform app.email_staff('staff_order_paid', v_vars, 'staff_paid:' || o.id);
    perform app.activity_add('paid', 'order', o.id::text, 'Order ' || o.number || ' was paid, ' || app.money(o.total_cents), '/staff/orders/' || o.id, null, 'Customer');
    perform app.live_bump(array['orders', 'money']);
    return jsonb_build_object('ok', true, 'applied', true, 'order_id', o.id, 'status', 'paid');
  elsif p ->> 'type' in ('payment_intent.payment_failed', 'checkout.session.async_payment_failed') then
    insert into zil.order_events (order_id, kind, note) values (o.id, 'payment_failed', left(p ->> 'reason', 300));
    perform app.email_enqueue('customer_payment_failed', v_email, v_vars, 'transactional', 'failed:' || o.id || ':' || (p ->> 'id'));
    perform app.email_staff('staff_payment_failed', v_vars || jsonb_build_object('reason', coalesce(left(p ->> 'reason', 200), 'The card was declined.')), 'staff_failed:' || (p ->> 'id'));
    perform app.live_bump(array['orders']);
    return jsonb_build_object('ok', true, 'applied', true, 'order_id', o.id, 'status', o.status);
  elsif p ->> 'type' = 'charge.refunded' then
    if v_amount is null or v_amount <= 0 or v_amount <= o.refunded_cents then return jsonb_build_object('ok', true, 'applied', false, 'reason', 'no_new_refund'); end if;
    insert into zil.payments (order_id, kind, amount_cents, stripe_ref) values (o.id, 'refund', v_amount - o.refunded_cents, p ->> 'id');
    update zil.orders set refunded_cents = v_amount, status = case when v_amount >= paid_cents and exists (select 1 from zil.status_transitions t where t.from_status = o.status and t.to_status = 'refunded') then 'refunded' else status end
     where id = o.id returning * into o;
    insert into zil.order_events (order_id, kind, to_status, note) values (o.id, 'refund', o.status, app.money(v_amount) || ' refunded in total');
    perform app.live_bump(array['orders', 'money']);
    return jsonb_build_object('ok', true, 'applied', true, 'order_id', o.id, 'status', o.status);
  end if;
  return jsonb_build_object('ok', true, 'applied', false, 'reason', 'ignored');
end $$;

-- Activity feed writer (the table comes from the kit alerts template; the hub contract needs verb and object).
alter table app.activity add column verb text, add column object_kind text, add column object_id text, add column actor_staff_id uuid references app.staff (id) on delete set null,
  add column actor_label text not null default 'System';
create index activity_actor_staff on app.activity (actor_staff_id);
create function app.activity_add(p_verb text, p_kind text, p_id text, p_summary text, p_url text default null, p_staff uuid default null, p_label text default 'System') returns void
language sql security definer set search_path = '' as $$
  insert into app.activity (kind, verb, object_kind, object_id, summary, url, actor_staff_id, actor_label, actor)
  values (p_kind, p_verb, p_kind, p_id, left(p_summary, 300), p_url, p_staff, coalesce((select name from app.staff where id = p_staff), p_label), coalesce(p_staff::text, 'system')) $$;

update app.schema_marker set version = 8, applied_at = now();
