-- White-label stores for print shops (BUILD_PLAN R4 "White-label brand sites"; the old site's tenants, upgraded).
-- A partner print shop runs its own branded store on the Zillions platform: its name, logo and colours, a subdomain of
-- the root domain (free) or its own domain (verified by DNS, then given a certificate by Caddy on-demand TLS through
-- /internal/tls-allowed). Its prices are the Zillions price (the floor) plus its own markup. Orders placed in its store
-- are routed to its own shop (0031 app.job_route) and Zillions keeps the platform fee and the blanks cost; the shop is
-- paid the rest per job. Customer email for a store order goes out in the store's brand, never as Zillions.

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into zil.settings (key, value, label) values
  ('white_label', jsonb_build_object(
     'platform_fee_pct', 10,          -- Zillions' share of each line sold in a print shop's store (on top of the blanks cost)
     'markup_default_pct', 25,        -- a new store's markup over the Zillions price
     'markup_max_pct', 200,
     'cname_target', 'stores.zillions.ink',
     'reserved_slugs', jsonb_build_array('www', 'admin', 'staff', 'api', 'app', 'mail', 'shop', 'shops', 'stores', 'hub', 'internal', 'static', 'cdn', 'zillions', 'help', 'support', 'status', 'blog')),
   'White-label stores: platform fee, markup limits, the DNS target of custom domains');

alter table zil.tenants
  add column print_shop_id    uuid unique references zil.print_shops (id) on delete set null,
  add column markup_pct       numeric(6,2) not null default 0 check (markup_pct >= 0 and markup_pct <= 500),
  add column tagline          text check (tagline is null or length(tagline) <= 160),
  add column domain_status    text not null default 'none' check (domain_status in ('none', 'pending', 'verified', 'failed')),
  add column domain_token     text check (domain_token is null or domain_token ~ '^[0-9a-f]{32}$'),
  add column domain_checked_at timestamptz,
  add column domain_verified_at timestamptz;
-- the old site's paid custom domains were set by hand: they count as verified
update zil.tenants set domain_status = 'verified', domain_verified_at = now() where custom_domain is not null;

-- The host map: a custom domain is served (and gets a certificate) only once its DNS is verified.
create or replace function app.tenant_map() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'slug', slug, 'custom_domain', case when domain_status = 'verified' then custom_domain end, 'name', name, 'plan', plan, 'logo_url', logo_url,
    'brand_colors', brand_colors, 'contact_email', contact_email, 'contact_phone', contact_phone, 'is_zillions', is_zillions, 'is_active', is_active,
    'markup_pct', markup_pct, 'tagline', tagline, 'platform_fee_pct', platform_fee_pct)), '[]'::jsonb)
  from zil.tenants
$$;

-- The brand of a store for its emails and links.
create function app.tenant_brand(t zil.tenants) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when t.is_zillions or not t.is_active then null else jsonb_build_object('name', t.name, 'primary', coalesce(t.brand_colors ->> 'primary', '#111111'),
    'secondary', coalesce(t.brand_colors ->> 'secondary', '#111111'), 'logo_url', t.logo_url, 'support_email', t.contact_email,
    'origin', 'https://' || case when t.domain_status = 'verified' and t.custom_domain is not null then t.custom_domain
                                else t.slug || '.' || split_part(regexp_replace(coalesce(app.setting('site') ->> 'origin', 'https://zillions.ink'), '^https?://', ''), '/', 1) end) end $$;

-- Every customer email about a store's order or quote carries the store's brand (the renderer uses it in place of the
-- Zillions theme, and the sender name). Staff, shop and provider email stay in the Zillions brand.
create function app.email_job_brand() returns trigger
language plpgsql security definer set search_path = '' as $$
declare t zil.tenants;
begin
  if new.category = 'staff' or new.vars ? '_brand' or new.template !~ '^(customer|account)_' then return new; end if;
  select x.* into t from zil.tenants x join zil.orders o on o.tenant_id = x.id where o.token = new.vars ->> 'order_token';
  if t.id is null then select x.* into t from zil.tenants x join zil.quotes q on q.tenant_id = x.id where q.token = new.vars ->> 'quote_token'; end if;
  if t.id is not null and app.tenant_brand(t) is not null then new.vars := new.vars || jsonb_build_object('_brand', app.tenant_brand(t)); end if;
  return new;
end $$;
revoke all on function app.email_job_brand() from public, anon, authenticated;
create trigger email_job_brand before insert on zil.email_jobs for each row execute function app.email_job_brand();

-- The sender name and reply address go with the rendered email (a store's email is from the store's name).
alter table app.notification_outbox add column from_name text check (from_name is null or length(from_name) <= 120), add column reply_to text;
select pg_temp.patch_fn('app.email_job_done(uuid, text, text, text, text, text)'::regprocedure,
  $o$  insert into app.notification_outbox (to_address, subject, html, body_text, category, unsubscribe_url)
  values (j.to_address, p_subject, p_html, p_text, j.category, p_unsubscribe_url) returning id into v_out;$o$,
  $n$  insert into app.notification_outbox (to_address, subject, html, body_text, category, unsubscribe_url, from_name, reply_to)
  values (j.to_address, p_subject, p_html, p_text, j.category, p_unsubscribe_url, left(j.vars #>> '{_brand,name}', 120), lower(j.vars #>> '{_brand,support_email}')) returning id into v_out;$n$);
select pg_temp.patch_fn('app.outbox_due(integer)'::regprocedure, $o$'attempts', o.attempts, 'unsubscribeUrl', o.unsubscribe_url)$o$,
  $n$'attempts', o.attempts, 'unsubscribeUrl', o.unsubscribe_url, 'fromName', o.from_name, 'replyTo', o.reply_to)$n$);

-- ---------------------------------------------------------------- the shop's store
create function app.store_json(t zil.tenants) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', t.id, 'slug', t.slug, 'name', t.name, 'logo_url', t.logo_url, 'brand_colors', t.brand_colors, 'plan', t.plan, 'platform_fee_pct', t.platform_fee_pct,
    'markup_pct', t.markup_pct, 'tagline', t.tagline, 'contact_email', t.contact_email, 'contact_phone', t.contact_phone, 'is_active', t.is_active,
    'custom_domain', t.custom_domain, 'domain_status', t.domain_status, 'domain_token', t.domain_token, 'domain_checked_at', t.domain_checked_at, 'print_shop_id', t.print_shop_id,
    'origin', app.tenant_brand(t) ->> 'origin', 'cname_target', app.setting('white_label') ->> 'cname_target') $$;

create function app.shop_store(p_customer uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('store', (select app.store_json(t) from zil.tenants t where t.print_shop_id = s.id),
    'defaults', jsonb_build_object('markup_pct', app.setting('white_label') -> 'markup_default_pct', 'markup_max_pct', app.setting('white_label') -> 'markup_max_pct',
      'platform_fee_pct', app.setting('white_label') -> 'platform_fee_pct'),
    'orders', (select coalesce(jsonb_agg(jsonb_build_object('number', o.number, 'status', o.status, 'customer_name', o.customer_name, 'email', c.email, 'total_cents', o.total_cents, 'created_at', o.created_at) order by o.created_at desc), '[]'::jsonb)
                 from (select x.* from zil.orders x join zil.tenants t on t.id = x.tenant_id where t.print_shop_id = s.id and x.status <> 'new' order by x.created_at desc limit 200) o
                 join zil.customers c on c.id = o.customer_id),
    'customers', (select count(distinct x.customer_id) from zil.orders x join zil.tenants t on t.id = x.tenant_id where t.print_shop_id = s.id and x.status <> 'new'))
  from zil.print_shops s where s.id = app.shop_of(p_customer) $$;

-- The shop owner makes or changes its store. p: slug (new store only), name, tagline, primary, secondary, logo_url
-- (a file this site stored), contact_email, contact_phone, markup_pct, custom_domain (empty: none).
create function app.shop_store_save(p_customer uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_shop uuid := app.shop_of(p_customer); s zil.print_shops; t zil.tenants; w jsonb := app.setting('white_label'); v_slug text; v_domain text; v_markup numeric;
begin
  if v_shop is null or not exists (select 1 from zil.print_shop_members m join zil.customers c on c.email = m.email where c.id = p_customer and m.shop_id = v_shop and m.role = 'owner') then
    raise exception 'Only the shop owner can change the store.' using errcode = '42501';
  end if;
  select * into s from zil.print_shops where id = v_shop;
  if s.status not in ('active', 'paused') then raise exception 'Your store opens once your shop is active.' using errcode = '22023'; end if;
  if coalesce(p ->> 'primary', '#000000') !~ '^#[0-9a-fA-F]{6}$' or coalesce(p ->> 'secondary', '#000000') !~ '^#[0-9a-fA-F]{6}$' then raise exception 'Colours are six-digit codes like #1a2b3c.' using errcode = '22023'; end if;
  if nullif(p ->> 'logo_url', '') is not null and p ->> 'logo_url' !~ '^/files/(designs|renders)/[0-9]{4}/[0-9]{2}/[0-9a-f-]{36}\.(png|jpg)$' then raise exception 'Upload the logo as a PNG or JPEG.' using errcode = '22023'; end if;
  v_markup := coalesce((p ->> 'markup_pct')::numeric, (w ->> 'markup_default_pct')::numeric, 0);
  if v_markup < 0 then raise exception 'Your prices start at the Zillions price: the markup cannot be below 0%%.' using errcode = '22023'; end if;
  if v_markup > coalesce((w ->> 'markup_max_pct')::numeric, 200) then raise exception 'The markup can be at most % percent.', w ->> 'markup_max_pct' using errcode = '22023'; end if;
  v_domain := lower(nullif(btrim(p ->> 'custom_domain'), ''));
  if v_domain is not null and (v_domain !~ '^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$' or v_domain like '%zillions%') then raise exception 'Enter the domain like shop.example.com.' using errcode = '22023'; end if;
  select * into t from zil.tenants where print_shop_id = v_shop for update;
  if t.id is null then
    v_slug := lower(btrim(p ->> 'slug'));
    if v_slug is null or v_slug !~ '^[a-z0-9][a-z0-9-]{1,40}$' then raise exception 'Choose a store address of letters, numbers and dashes.' using errcode = '22023'; end if;
    if w -> 'reserved_slugs' ? v_slug or exists (select 1 from zil.tenants where slug = v_slug) then raise exception 'That store address is taken. Choose another.' using errcode = '22023'; end if;
    insert into zil.tenants (slug, name, contact_email, plan, platform_fee_pct, print_shop_id, markup_pct)
    values (v_slug, coalesce(nullif(btrim(p ->> 'name'), ''), s.name), coalesce(lower(nullif(btrim(p ->> 'contact_email'), '')), s.email), 'free', coalesce((w ->> 'platform_fee_pct')::numeric, 10), v_shop, v_markup)
    returning * into t;
  end if;
  update zil.tenants set name = coalesce(nullif(btrim(p ->> 'name'), ''), name), tagline = case when p ? 'tagline' then nullif(btrim(p ->> 'tagline'), '') else tagline end,
      brand_colors = jsonb_build_object('primary', coalesce(p ->> 'primary', brand_colors ->> 'primary'), 'secondary', coalesce(p ->> 'secondary', brand_colors ->> 'secondary')),
      logo_url = case when p ? 'logo_url' then coalesce(nullif(p ->> 'logo_url', ''), logo_url) else logo_url end,
      contact_email = coalesce(lower(nullif(btrim(p ->> 'contact_email'), '')), contact_email), contact_phone = case when p ? 'contact_phone' then nullif(btrim(p ->> 'contact_phone'), '') else contact_phone end,
      markup_pct = v_markup,
      domain_status = case when v_domain is distinct from custom_domain then case when v_domain is null then 'none' else 'pending' end else domain_status end,
      domain_token = case when v_domain is distinct from custom_domain then case when v_domain is null then null else encode(public.gen_random_bytes(16), 'hex') end else domain_token end,
      domain_verified_at = case when v_domain is distinct from custom_domain then null else domain_verified_at end,
      custom_domain = v_domain, updated_at = now()
    where id = t.id returning * into t;
  insert into app.audit_log (actor, action, subject, detail) values ('shop:' || v_shop, 'store.save', t.id::text, jsonb_build_object('keys', (select jsonb_agg(k) from jsonb_object_keys(p) k)));
  perform app.live_bump(array['stores']);
  return app.store_json(t);
exception when unique_violation then
  raise exception 'That domain is already used by another store.' using errcode = '22023';
end $$;

-- The tick checks pending domains (src/server/stores.ts reads DNS) and records the answer here.
create function app.store_domains_due() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'domain', custom_domain, 'token', domain_token)), '[]'::jsonb)
    from (select * from zil.tenants where custom_domain is not null and domain_status in ('pending', 'failed') and is_active
           and (domain_checked_at is null or domain_checked_at < now() - interval '5 minutes') order by domain_checked_at nulls first limit 20) t $$;

create function app.store_domain_result(p_id uuid, p_ok boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare t zil.tenants; s zil.print_shops;
begin
  update zil.tenants set domain_checked_at = now(), domain_status = case when p_ok then 'verified' when domain_status = 'pending' and created_at < now() - interval '3 days' then 'failed' else domain_status end,
      domain_verified_at = case when p_ok then now() else domain_verified_at end
    where id = p_id and domain_status in ('pending', 'failed') returning * into t;
  if p_ok and t.id is not null then
    select * into s from zil.print_shops where id = t.print_shop_id;
    if s.id is not null then perform app.email_enqueue('shop_store_domain_live', s.email, jsonb_build_object('shop_name', s.name, 'domain', t.custom_domain), 'transactional', 'domain_live:' || t.id || ':' || t.custom_domain); end if;
  end if;
end $$;

-- Admin: every store, its fee and switch.
create function app.stores_list() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(app.store_json(t) || jsonb_build_object('shop_name', (select name from zil.print_shops s where s.id = t.print_shop_id),
           'orders', (select count(*) from zil.orders o where o.tenant_id = t.id and o.status <> 'new'),
           'sales_cents', (select coalesce(sum(o.subtotal_cents - o.discount_cents), 0) from zil.orders o where o.tenant_id = t.id and o.status not in ('new', 'cancelled', 'refunded'))) order by t.created_at desc), '[]'::jsonb)
  from zil.tenants t where not t.is_zillions $$;

create function app.store_set(p jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare t zil.tenants;
begin
  update zil.tenants set platform_fee_pct = coalesce((p ->> 'platform_fee_pct')::numeric, platform_fee_pct), is_active = coalesce((p ->> 'is_active')::boolean, is_active),
      plan = coalesce(nullif(p ->> 'plan', ''), plan), domain_status = case when (p ->> 'verify_domain')::boolean and custom_domain is not null then 'verified' else domain_status end,
      domain_verified_at = case when (p ->> 'verify_domain')::boolean and custom_domain is not null then now() else domain_verified_at end, updated_at = now()
    where id = (p ->> 'id')::uuid and not is_zillions returning * into t;
  if t.id is null then raise exception 'That store does not exist.' using errcode = '22023'; end if;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'store.set', t.id::text, p - 'id');
  perform app.live_bump(array['stores']);
  return app.store_json(t);
end $$;

-- The public partner page lists active partner shops by town: name, town, province and methods only.
create function app.partner_shops_public() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('name', s.name, 'city', s.address ->> 'city', 'province', s.province, 'methods', to_jsonb(s.capabilities)) order by s.province, s.address ->> 'city', s.name), '[]'::jsonb)
    from zil.print_shops s where s.status = 'active' $$;

select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    else raise exception 'That action is not available.'$o$,
  $n$    when 'staff_read:stores' then return app.stores_list();
    when 'admin_do:store_set' then return app.store_set(p, p_staff);
    else raise exception 'That action is not available.'$n$);

do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'app' and p.prokind = 'f' and p.prorettype <> 'trigger'::regtype
              and p.proname = any (array['partner_shops_public', 'tenant_map', 'tenant_brand', 'store_json', 'shop_store', 'shop_store_save', 'store_domains_due', 'store_domain_result', 'stores_list', 'store_set']) loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;

update app.schema_marker set version = 32, applied_at = now();
