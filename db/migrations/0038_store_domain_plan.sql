-- Print shop stores: every store keeps its free <name>.zillions.ink address, and a domain of the shop's own is a paid
-- monthly add-on (owner rule 2026-11-15). The shop writes its domain, proves it with a DNS record (0032), then
-- subscribes (Stripe, a hosted page in subscription mode). The domain is served, and Caddy gets a certificate for it
-- (/internal/tls-allowed reads the host map), only while the add-on is paid up: a failed payment keeps it on for the
-- grace days, a cancel keeps it to the end of the paid month, then the store is back on its free address with notices.
-- An Admin can include the domain at no charge (the old site's hand-set paid domains start that way).
-- Same structure as the reference platform's partner domain add-on.

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- your default, confirm: CA$15 a month, 7 days of grace after a failed payment
update zil.settings set value = value || jsonb_build_object('domain_price_cents', 1500, 'domain_grace_days', 7),
  label = 'White-label stores: platform fee, markup limits, the DNS target of own domains, the monthly price of an own domain (cents) and its grace days after a failed payment'
 where key = 'white_label';

alter table zil.tenants
  add column domain_sub_status  text check (domain_sub_status is null or domain_sub_status in ('active', 'canceling', 'past_due', 'ended', 'included')),
  add column domain_sub_id      text unique,
  add column domain_customer_id text,
  add column domain_period_end  timestamptz,
  add column domain_grace_until timestamptz,
  add column domain_warned_at   timestamptz;
-- the old site's own domains were sold and set by hand: they stay on, included, until an Admin changes it
update zil.tenants set domain_sub_status = 'included' where custom_domain is not null and domain_status = 'verified' and not is_zillions;

-- An own domain serves while it is proven and paid for (or included by an Admin).
create function app.store_domain_live(t zil.tenants) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(t.custom_domain is not null and t.domain_status = 'verified' and t.is_active and (
    t.domain_sub_status in ('active', 'included')
    or (t.domain_sub_status = 'canceling' and coalesce(t.domain_period_end, now() - interval '1 second') > now())
    or (t.domain_sub_status = 'past_due' and coalesce(t.domain_grace_until, now() - interval '1 second') > now())), false) $$;

create function app.store_free_origin(t zil.tenants) returns text
language sql stable security definer set search_path = '' as $$
  select 'https://' || t.slug || '.' || split_part(regexp_replace(coalesce(app.setting('site') ->> 'origin', 'https://zillions.ink'), '^https?://', ''), '/', 1) $$;

create or replace function app.tenant_map() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'slug', slug, 'custom_domain', case when app.store_domain_live(t) then custom_domain end, 'name', name, 'plan', plan, 'logo_url', logo_url,
    'brand_colors', brand_colors, 'contact_email', contact_email, 'contact_phone', contact_phone, 'is_zillions', is_zillions, 'is_active', is_active,
    'markup_pct', markup_pct, 'tagline', tagline, 'platform_fee_pct', platform_fee_pct)), '[]'::jsonb)
  from zil.tenants t
$$;

select pg_temp.patch_fn('app.tenant_brand(zil.tenants)'::regprocedure,
  $o$'origin', 'https://' || case when t.domain_status = 'verified' and t.custom_domain is not null then t.custom_domain
                                else t.slug || '.' || split_part(regexp_replace(coalesce(app.setting('site') ->> 'origin', 'https://zillions.ink'), '^https?://', ''), '/', 1) end) end$o$,
  $n$'origin', case when app.store_domain_live(t) then 'https://' || t.custom_domain else app.store_free_origin(t) end) end$n$);

select pg_temp.patch_fn('app.store_json(zil.tenants)'::regprocedure,
  $o$'origin', app.tenant_brand(t) ->> 'origin', 'cname_target', app.setting('white_label') ->> 'cname_target')$o$,
  $n$'origin', coalesce(app.tenant_brand(t) ->> 'origin', app.store_free_origin(t)), 'free_origin', app.store_free_origin(t), 'cname_target', app.setting('white_label') ->> 'cname_target',
    'domain_live', app.store_domain_live(t), 'domain_sub_status', t.domain_sub_status, 'domain_period_end', t.domain_period_end, 'domain_grace_until', t.domain_grace_until,
    'domain_price_cents', coalesce((app.setting('white_label') ->> 'domain_price_cents')::bigint, 1500), 'domain_grace_days', coalesce((app.setting('white_label') ->> 'domain_grace_days')::integer, 7))$n$);

-- The shop owner tells the shop's people by email (Zillions brand) and in Updates; the urgent ones also by text.
create function app.store_tell(t zil.tenants, p_template text, p_vars jsonb, p_dedupe text) returns void
language plpgsql security definer set search_path = '' as $$
declare s zil.print_shops;
begin
  select * into s from zil.print_shops where id = t.print_shop_id;
  if s.id is null then return; end if;
  perform app.email_enqueue(p_template, s.email, jsonb_build_object('shop_name', s.name, 'store_name', t.name, 'domain', t.custom_domain, 'free_url', app.store_free_origin(t)) || p_vars, 'transactional', p_dedupe);
end $$;

-- What the server needs to start the add-on (for = subscribe) or to stop it (for = cancel).
create function app.store_domain_context(p_customer uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_shop uuid := app.shop_of(p_customer); s zil.print_shops; t zil.tenants; v_for text := coalesce(p ->> 'for', '');
begin
  select * into s from zil.print_shops where id = v_shop;
  if s.id is null then raise exception 'Sign in with your print shop account.' using errcode = '42501'; end if;
  if not exists (select 1 from zil.print_shop_members m join zil.customers c on c.email = m.email where c.id = p_customer and m.shop_id = s.id and m.role = 'owner') then
    raise exception 'Only the shop owner can change the store.' using errcode = '42501';
  end if;
  select * into t from zil.tenants where print_shop_id = s.id;
  if t.id is null then raise exception 'Open your store first.' using errcode = '22023'; end if;
  if v_for = 'subscribe' then
    if s.status <> 'active' or not t.is_active then raise exception 'An own domain can be added while your shop and store are active.' using errcode = '22023'; end if;
    if t.custom_domain is null then raise exception 'Write your domain first.' using errcode = '22023'; end if;
    if t.domain_status <> 'verified' then raise exception 'Add the DNS record first. You pay once we see it.' using errcode = '22023'; end if;
    if t.domain_sub_status in ('active', 'canceling', 'past_due', 'included') then raise exception 'Your own domain is already on.' using errcode = '22023'; end if;
  elsif v_for = 'cancel' then
    if t.domain_sub_status not in ('active', 'past_due') or t.domain_sub_id is null then raise exception 'There is no own domain plan to stop.' using errcode = '22023'; end if;
  end if;
  return jsonb_build_object('tenant_id', t.id, 'shop', s.name, 'email', s.email, 'domain', t.custom_domain, 'customer_id', t.domain_customer_id, 'sub_id', t.domain_sub_id,
    'status', t.domain_sub_status, 'price_cents', coalesce((app.setting('white_label') ->> 'domain_price_cents')::bigint, 1500));
end $$;

create function app.store_domain_customer_set(p_tenant uuid, p_customer_id text) returns void
language sql security definer set search_path = '' as $$
  update zil.tenants set domain_customer_id = p_customer_id, updated_at = now() where id = p_tenant and domain_customer_id is null and p_customer_id ~ '^cus_[A-Za-z0-9_]+$' $$;

-- A subscription event from the payment provider (signature already checked): one row of state, with notices on a change.
create function app.store_domain_event(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  t zil.tenants; v_sub text := nullif(p ->> 'sub_id', ''); v_stripe text := lower(coalesce(p ->> 'status', '')); v_old text; v_new text;
  v_end timestamptz := nullif(p ->> 'period_end', '')::timestamptz; v_grace integer := greatest(coalesce((app.setting('white_label') ->> 'domain_grace_days')::integer, 7), 0);
  v_deleted boolean := coalesce((p ->> 'deleted')::boolean, false); v_until timestamptz; d text := 'FMMonth FMDD, YYYY';
begin
  if v_sub is null then return jsonb_build_object('ok', true, 'ignored', true); end if;
  select * into t from zil.tenants where domain_sub_id = v_sub for update;
  if not found and coalesce(p ->> 'tenant_id', '') ~ '^[0-9a-f-]{36}$' then
    select * into t from zil.tenants where id = (p ->> 'tenant_id')::uuid and not is_zillions for update;
    -- a second subscription for a store that already has a live one is not ours to apply
    if found and t.domain_sub_id is not null and t.domain_sub_id <> v_sub and t.domain_sub_status in ('active', 'canceling', 'past_due') then return jsonb_build_object('ok', true, 'ignored', true); end if;
  end if;
  if not found or t.domain_sub_status = 'included' then return jsonb_build_object('ok', true, 'ignored', true); end if;
  v_old := t.domain_sub_status;
  if v_old = 'ended' and t.domain_sub_id = v_sub then return jsonb_build_object('ok', true, 'ignored', true); end if;
  v_new := case when v_deleted or v_stripe = 'canceled' then 'ended'
                when v_stripe in ('past_due', 'unpaid') then 'past_due'
                when v_stripe in ('active', 'trialing') then case when coalesce((p ->> 'cancel_at_period_end')::boolean, false) then 'canceling' else 'active' end
                else null end;
  if v_new is null then return jsonb_build_object('ok', true, 'ignored', true); end if;
  v_until := case when v_new = 'past_due' then coalesce(case when v_old = 'past_due' then t.domain_grace_until end, now() + make_interval(days => v_grace)) end;
  update zil.tenants set domain_sub_status = v_new, domain_sub_id = v_sub, domain_customer_id = coalesce(nullif(p ->> 'customer', ''), domain_customer_id),
      domain_period_end = coalesce(v_end, domain_period_end), domain_grace_until = v_until, domain_warned_at = case when v_new = 'past_due' then domain_warned_at end, updated_at = now()
    where id = t.id returning * into t;
  if v_new = 'active' and v_old is distinct from 'active' then
    perform app.store_tell(t, 'shop_domain_on', jsonb_build_object('resumed', v_old = 'past_due', 'store_url', 'https://' || t.custom_domain), 'domain_on:' || v_sub || ':' || to_char(now(), 'YYYYMMDDHH24MISS'));
  elsif v_new = 'canceling' and v_old is distinct from 'canceling' then
    perform app.store_tell(t, 'shop_domain_ending', jsonb_build_object('date', to_char(t.domain_period_end at time zone 'America/Toronto', d)), 'domain_ending:' || v_sub);
  elsif v_new = 'past_due' and v_old is distinct from 'past_due' then
    perform app.store_tell(t, 'shop_domain_payment_failed', jsonb_build_object('date', to_char(v_until at time zone 'America/Toronto', d)), 'domain_failed:' || v_sub || ':' || to_char(v_until, 'YYYYMMDD'));
  elsif v_new = 'ended' and v_old is distinct from 'ended' then
    perform app.store_tell(t, 'shop_domain_ended', '{}'::jsonb, 'domain_ended:' || v_sub);
    perform app.activity_add('changed', 'store', t.id::text, 'Own domain ended for ' || t.name || ': back on its free address', '/staff/stores');
  end if;
  perform app.live_bump(array['stores']);
  return jsonb_build_object('ok', true, 'status', v_new);
end $$;

-- The tick: two days before the grace ends a last reminder (urgent: email, Updates and a text); a failed payment past
-- its grace, or a stopped month that ran out, ends the add-on. The answer lists the provider subscriptions to cancel.
create function app.store_domains_plan_tick() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare t zil.tenants; v_cancel jsonb := '[]'::jsonb; v_ended integer := 0; d text := 'FMMonth FMDD, YYYY';
begin
  for t in select * from zil.tenants where domain_sub_status = 'past_due' and domain_grace_until <= now() + interval '2 days' and domain_grace_until > now() and domain_warned_at is null for update loop
    update zil.tenants set domain_warned_at = now() where id = t.id;
    perform app.store_tell(t, 'shop_domain_last_days', jsonb_build_object('date', to_char(t.domain_grace_until at time zone 'America/Toronto', d)), 'domain_warn:' || t.domain_sub_id);
  end loop;
  for t in select * from zil.tenants where (domain_sub_status = 'past_due' and domain_grace_until <= now()) or (domain_sub_status = 'canceling' and domain_period_end <= now()) for update loop
    update zil.tenants set domain_sub_status = 'ended', updated_at = now() where id = t.id;
    if t.domain_sub_status = 'past_due' then v_cancel := v_cancel || to_jsonb(t.domain_sub_id); end if;
    perform app.store_tell(t, 'shop_domain_ended', '{}'::jsonb, 'domain_ended:' || t.domain_sub_id);
    perform app.activity_add('changed', 'store', t.id::text, 'Own domain ended for ' || t.name || ': back on its free address', '/staff/stores');
    v_ended := v_ended + 1;
  end loop;
  if v_ended > 0 then perform app.live_bump(array['stores']); end if;
  return jsonb_build_object('ended', v_ended, 'cancel', v_cancel);
end $$;

-- Admin: include the own domain at no charge (or take that back), next to the switches of 0032.
select pg_temp.patch_fn('app.store_set(jsonb, uuid)'::regprocedure,
  $o$domain_verified_at = case when (p ->> 'verify_domain')::boolean and custom_domain is not null then now() else domain_verified_at end, updated_at = now()$o$,
  $n$domain_verified_at = case when (p ->> 'verify_domain')::boolean and custom_domain is not null then now() else domain_verified_at end,
      domain_sub_status = case when (p ->> 'include_domain')::boolean then 'included'
                               when (p ->> 'include_domain')::boolean is false and domain_sub_status = 'included' then null else domain_sub_status end,
      updated_at = now()$n$);

-- DNS seen: the email says the domain is live when included, otherwise that the plan switches it on
select pg_temp.patch_fn('app.store_domain_result(uuid, boolean)'::regprocedure,
  $o$jsonb_build_object('shop_name', s.name, 'domain', t.custom_domain)$o$,
  $n$jsonb_build_object('shop_name', s.name, 'domain', t.custom_domain, 'live', app.store_domain_live(t), 'price', app.money(coalesce((app.setting('white_label') ->> 'domain_price_cents')::bigint, 1500)))$n$);

-- The partner agreement, version 2: the store terms (free address, the own domain as a monthly add-on). Shops that signed
-- version 1 keep it; the store page shows the same terms, and a new signing takes this version.
insert into app.agreement_version (kind, version, title, body, body_sha256)
select 'print_shop_agreement', 2, title, b, app.sha256_hex(b) from (
  select title, replace(body, $o$## Customers and privacy$o$, $n$## The print shop's own store (optional)
- The print shop may open its own branded store on the platform at a free address of the form yourshop.zillions.ink, for as long as this agreement runs.
- It sets its own prices above the Zillions price. Zillions keeps the platform fee shown in the portal and the blanks cost from each store sale and pays the rest with the job.
- A domain of the print shop's own is a monthly add-on, billed by card at the price shown in the portal on the day it is switched on. It is served only while the add-on is paid. The print shop may stop it at any time and it stays on to the end of the paid month. If a payment fails it stays on for the grace days shown in the portal, then the store goes back to its free address.

## Customers and privacy$n$) as b
  from app.agreement_version where kind = 'print_shop_agreement' and version = 1) x;

insert into zil.notice_kind (template, urgent, topic, title, body, link, text_body) values
  ('shop_domain_on', false, 'account', 'Your own domain is on', '{domain} now opens your store.', '/shop/store', null),
  ('shop_domain_ending', false, 'account', 'Your own domain plan is stopped', '{domain} stays on until {date}, then your store is at its free address.', '/shop/store', null),
  ('shop_domain_payment_failed', false, 'account', 'Your own domain payment failed', 'Update your card by {date} to keep {domain}.', '/shop/store', null),
  ('shop_domain_last_days', true, 'account', 'Last days for your own domain', 'Update your card by {date} or {domain} switches off.', '/shop/store',
   'Your store domain {domain} switches off on {date}: the monthly payment did not go through. Update your card in the shop portal, Your store.'),
  ('shop_domain_ended', false, 'account', 'Your store is on its free address', '{domain} is off. Your store is at {free_url}.', '/shop/store', null);

do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'app' and p.prokind = 'f' and p.proname = any (array['store_domain_live', 'store_free_origin', 'store_tell', 'store_domain_context',
              'store_domain_customer_set', 'store_domain_event', 'store_domains_plan_tick']) loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;

update app.schema_marker set version = 38, applied_at = now();
