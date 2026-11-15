-- R2b part 1: how a customer hears from us. Every customer email (the default, always) is also saved as an update in
-- the customer's account. A notice marked urgent (a payment that failed, a proof waiting for approval, a quote about to
-- end, a security change) is also texted through the hub's shared line, when the setting allows it, the customer has a
-- mobile number and has not replied STOP. Like every text on the shared line, the text never names the business and is
-- signed by the signer set in Settings.

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

create table zil.notice_kind (
  template  text primary key check (template ~ '^[a-z][a-z0-9_]{2,59}$'),
  urgent    boolean not null default false,
  topic     text not null check (topic in ('orders', 'proofs', 'quotes', 'account')),
  title     text not null check (length(title) between 3 and 80),
  body      text not null check (length(body) between 3 and 300),
  link      text not null check (link ~ '^/[a-z0-9/{}_-]*$'),
  text_body text check (text_body is null or (length(text_body) between 10 and 300 and text_body !~* 'zillions')),
  check (text_body is null or urgent)
);
alter table zil.notice_kind enable row level security;
revoke all on zil.notice_kind from public, anon, authenticated;

insert into zil.notice_kind (template, urgent, topic, title, body, link, text_body) values
  ('customer_order_confirmed', false, 'orders', 'Order {order_number} confirmed', 'Thanks for your order of {total}. We send a proof before anything is printed.', '/account/orders/{order_number}', null),
  ('customer_payment_receipt', false, 'orders', 'Payment received', 'We received {total} for order {order_number}.', '/account/orders/{order_number}', null),
  ('customer_payment_failed', true, 'orders', 'Your payment did not go through', 'The payment for order {order_number} was declined. Try again or use another card.', '/account/orders/{order_number}',
     'The payment for your order {order_number} did not go through. Please try again from the link in our email.'),
  ('customer_proof_ready', true, 'proofs', 'Your proof is ready to approve', 'Proof {proof_version} for order {order_number} is ready. We print as soon as you approve it.', '/account/orders/{order_number}',
     'Your proof for order {order_number} is ready. We start printing once you approve it from the link in our email.'),
  ('customer_proof_reminder', true, 'proofs', 'Your proof is still waiting', 'Proof {proof_version} for order {order_number} needs your approval before we print.', '/account/orders/{order_number}',
     'Reminder: the proof for order {order_number} still needs your approval before we can print. The link is in our email.'),
  ('customer_order_in_production', false, 'orders', 'Order {order_number} is in production', 'Your order is being printed. Expected between {expected_from} and {expected_to}.', '/account/orders/{order_number}', null),
  ('customer_order_shipped', false, 'orders', 'Order {order_number} has shipped', 'Your order is on its way. Tracking: {tracking}.', '/account/orders/{order_number}', null),
  ('customer_order_delivered', false, 'orders', 'Order {order_number} was delivered', 'Your order arrived. Tell us how it turned out.', '/account/orders/{order_number}', null),
  ('customer_order_cancelled', false, 'orders', 'Order {order_number} was cancelled', 'Your order was cancelled. Any payment is refunded.', '/account/orders/{order_number}', null),
  ('customer_order_refunded', false, 'orders', 'Order {order_number} was refunded', '{refunded} is on its way back to your card.', '/account/orders/{order_number}', null),
  ('customer_quote_ready', false, 'quotes', 'Your quote {quote_number} is ready', '{total_before_tax} before tax, good until {expires}.', '/q/{quote_token}', null),
  ('customer_quote_reminder', true, 'quotes', 'Your quote ends soon', 'Quote {quote_number} is good until {expires}. Accept it to keep the price.', '/q/{quote_token}',
     'Your quote {quote_number} ends {expires}. You can accept it from the link in our email to keep the price.'),
  ('customer_quote_expired', false, 'quotes', 'Your quote has ended', 'Quote {quote_number} has ended. Ask us for a fresh one any time.', '/q/{quote_token}', null),
  ('customer_quote_withdrawn', false, 'quotes', 'Your quote was withdrawn', 'Quote {quote_number} was withdrawn. We will be in touch.', '/q/{quote_token}', null),
  ('customer_account_created', false, 'account', 'Welcome to your account', 'Your orders, proofs and quotes are all here.', '/account/orders', null),
  ('account_security_notice', true, 'account', 'New sign-in to your account', 'Your account was signed in to on {when}. If this was not you, write to us right away.', '/account/orders',
     'Security notice: your account was signed in to on {when}. If this was not you, reply to this text right away.');

insert into zil.settings (key, value, label) values
  ('notify', '{"text_urgent": true, "texts_per_day": 3, "signer": "The team", "keep_days": 365}'::jsonb,
   'Customer updates: text urgent notices too (payment failed, proof waiting, quote ending, security), most automatic texts a day, how a text is signed (never the business name), days updates are kept');

create table zil.customer_notice (
  id          uuid primary key default gen_random_uuid(),
  customer_id uuid not null references zil.customers (id) on delete cascade,
  template    text not null references zil.notice_kind (template),
  title       text not null,
  body        text not null,
  link        text not null,
  urgent      boolean not null default false,
  dedupe_key  text unique,
  created_at  timestamptz not null default now(),
  read_at     timestamptz
);
create index customer_notice_customer on zil.customer_notice (customer_id, created_at desc);
create index customer_notice_template on zil.customer_notice (template);
alter table zil.customer_notice enable row level security;
revoke all on zil.customer_notice from public, anon, authenticated;

-- automatic texts are about a customer when they are not about an order
alter table zil.text_outbox drop constraint text_outbox_about_kind_check;
alter table zil.text_outbox add constraint text_outbox_about_kind_check check (about_kind in ('order', 'lead', 'customer'));
alter table zil.text_outbox add column template text references zil.notice_kind (template);
create index text_outbox_template on zil.text_outbox (template);

create function app.fill(p_tpl text, p_vars jsonb) returns text language plpgsql immutable set search_path = '' as $$
declare v text := p_tpl; k text; x text;
begin
  if v is null then return null; end if;
  for k, x in select key, value from jsonb_each_text(coalesce(p_vars, '{}'::jsonb)) loop v := replace(v, '{' || k || '}', coalesce(x, '')); end loop;
  return btrim(regexp_replace(regexp_replace(v, '\{[a-z_]+\}', '', 'g'), '\s{2,}', ' ', 'g'));
end $$;
create function app.text_allowed(p_phone text) returns boolean language sql stable security definer set search_path = '' as $$
  select p_phone ~ '^\+[0-9]{8,15}$' and coalesce((select status <> 'withdrawn' from app.contact_consent where phone = p_phone and channel = 'text' order by at desc, id desc limit 1), true) $$;

create function app.notice_after(p_template text, p_to text, p_vars jsonb, p_dedupe text) returns void
language plpgsql security definer set search_path = '' as $$
declare k zil.notice_kind; c zil.customers; s jsonb := coalesce(app.setting('notify'), '{}'::jsonb); v_order uuid; v_link text;
begin
  select * into k from zil.notice_kind where template = p_template;
  if k.template is null then return; end if;
  select * into c from zil.customers where email = lower(p_to) and deleted_at is null;
  if c.id is null then return; end if;
  v_link := app.fill(k.link, p_vars);
  if v_link ~ '/$' or v_link = '/q' then v_link := '/account/orders'; end if;
  insert into zil.customer_notice (customer_id, template, title, body, link, urgent, dedupe_key)
  values (c.id, k.template, left(app.fill(k.title, p_vars), 80), left(coalesce(nullif(app.fill(k.body, p_vars), ''), k.title), 300), v_link, k.urgent, p_dedupe)
  on conflict (dedupe_key) do nothing;
  if k.urgent and k.text_body is not null and coalesce((s ->> 'text_urgent')::boolean, true) and coalesce((app.setting('texts') ->> 'enabled')::boolean, true) and app.text_allowed(c.phone)
     and (select count(*) from zil.text_outbox where to_phone = c.phone and template is not null and created_at > now() - interval '1 day') < coalesce((s ->> 'texts_per_day')::integer, 3) then
    select id into v_order from zil.orders where number = p_vars ->> 'order_number';
    insert into zil.text_outbox (to_phone, body, signer, about_kind, about_id, template)
    values (c.phone, left(app.fill(k.text_body, p_vars), 300), coalesce(nullif(s ->> 'signer', ''), 'The team'), case when v_order is null then 'customer' else 'order' end, coalesce(v_order, c.id), k.template);
  end if;
end $$;
revoke all on function app.fill(text, jsonb), app.text_allowed(text), app.notice_after(text, text, jsonb, text) from public, anon, authenticated;

-- Every queued transactional email to a customer also makes the update (and the urgent text). A repeat of the same
-- dedupe key queues nothing, so it adds nothing anywhere either.
select pg_temp.patch_fn('app.email_enqueue(text, text, jsonb, text, text)'::regprocedure,
  $o$  on conflict (dedupe_key) do nothing returning id into v;
  return v;$o$,
  $n$  on conflict (dedupe_key) do nothing returning id into v;
  if v is not null and p_category = 'transactional' then perform app.notice_after(p_template, p_to, p_vars, p_dedupe); end if;
  return v;$n$);

-- set when the customer asks from the app or the account for the account to be deleted (0028)
alter table zil.customers add column deletion_requested_at timestamptz;

create function app.customer_notices(p_customer uuid, p_limit integer default 30) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('unread', (select count(*) from zil.customer_notice where customer_id = p_customer and read_at is null),
    'deletion_requested_at', (select deletion_requested_at from zil.customers where id = p_customer),
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'title', n.title, 'body', n.body, 'link', n.link, 'urgent', n.urgent, 'at', n.created_at, 'read', n.read_at is not null) order by n.created_at desc), '[]'::jsonb)
      from (select * from zil.customer_notice where customer_id = p_customer order by created_at desc limit least(greatest(p_limit, 1), 100)) n)) $$;
create function app.customer_notices_read(p_customer uuid) returns integer
language sql security definer set search_path = '' as $$
  with u as (update zil.customer_notice set read_at = now() where customer_id = p_customer and read_at is null returning 1) select count(*)::integer from u $$;
create function app.customer_notices_purge() returns integer
language sql security definer set search_path = '' as $$
  with d as (delete from zil.customer_notice where created_at < now() - make_interval(days => coalesce((app.setting('notify') ->> 'keep_days')::integer, 365)) returning 1) select count(*)::integer from d $$;
revoke all on function app.customer_notices(uuid, integer), app.customer_notices_read(uuid), app.customer_notices_purge() from public, anon, authenticated;
grant execute on function app.customer_notices(uuid, integer), app.customer_notices_read(uuid), app.customer_notices_purge() to service_role;

update app.schema_marker set version = 27, applied_at = now();
