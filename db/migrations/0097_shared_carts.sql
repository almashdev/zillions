-- 0097: a cart by link: kept to open on another device, or sent to the person who approves the spending. That person sees the items with
-- today's prices, approves or asks for a change with a name and a note, and can put the cart in their own browser and
-- pay. The maker gets the answer by email. Prices are never stored: the cart is priced again on every view. Links are deleted 90 days after the last change.
-- New table: row-level security on, no policy, no grant.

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

create table zil.shared_carts (
  id           uuid primary key default gen_random_uuid(),
  token        text not null unique default encode(public.gen_random_bytes(24), 'hex'),
  tenant_id    uuid not null references zil.tenants (id) on delete cascade,
  customer_id  uuid references zil.customers (id) on delete set null,
  owner_name   text not null check (char_length(owner_name) between 1 and 120),
  owner_email  text not null check (char_length(owner_email) <= 254),
  note         text check (char_length(note) <= 1000),
  items        jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) between 1 and 50 and pg_column_size(items) < 200000),
  status       text not null default 'open' check (status in ('open', 'approved', 'changes')),
  decided_by   text check (char_length(decided_by) <= 120),
  decided_note text check (char_length(decided_note) <= 1000),
  decided_at   timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index shared_carts_tenant on zil.shared_carts (tenant_id);
create index shared_carts_customer on zil.shared_carts (customer_id, created_at desc);
alter table zil.shared_carts enable row level security;
revoke all on zil.shared_carts from public, anon, authenticated, service_role;

create function app.shared_cart_make(p jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v zil.shared_carts; v_tenant uuid; v_email text := app.email_norm(p ->> 'email');
begin
  if coalesce(trim(p ->> 'name'), '') = '' then raise exception 'Enter your name.' using errcode = '22023'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Enter a valid email address.' using errcode = '22023'; end if;
  select id into v_tenant from zil.tenants where is_active and (id::text = p ->> 'tenant_id' or (p ->> 'tenant_id' is null and is_zillions));
  if v_tenant is null then raise exception 'This store is not available.' using errcode = '22023'; end if;
  insert into zil.shared_carts (tenant_id, customer_id, owner_name, owner_email, note, items)
  values (v_tenant, (select id from zil.customers where id::text = p ->> 'customer_id' and deleted_at is null), left(trim(p ->> 'name'), 120), v_email, nullif(left(trim(p ->> 'note'), 1000), ''), p -> 'items') returning * into v;
  return jsonb_build_object('token', v.token);
end $$;

create function app.shared_cart_get(p_token text) returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('token', c.token, 'tenant_id', c.tenant_id, 'owner_name', c.owner_name, 'note', c.note, 'items', c.items, 'status', c.status, 'decided_by', c.decided_by, 'decided_note', c.decided_note,
    'decided_at', c.decided_at, 'created_at', c.created_at) from zil.shared_carts c where c.token = p_token and length(p_token) = 48 $$;

create function app.shared_cart_decide(p_token text, p_approve boolean, p_name text, p_note text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare c zil.shared_carts; b jsonb;
begin
  select * into c from zil.shared_carts where token = p_token and length(p_token) = 48 for update;
  if not found then raise exception 'This cart could not be found. Ask for a new link.' using errcode = 'P0002'; end if;
  if c.status <> 'open' then raise exception 'This cart already has an answer.' using errcode = '22023'; end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'Type your name.' using errcode = '22023'; end if;
  if not p_approve and length(coalesce(trim(p_note), '')) < 3 then raise exception 'Say what to change.' using errcode = '22023'; end if;
  update zil.shared_carts set status = case when p_approve then 'approved' else 'changes' end, decided_by = left(trim(p_name), 120), decided_note = nullif(left(trim(p_note), 1000), ''), decided_at = now(), updated_at = now()
   where id = c.id returning * into c;
  select app.tenant_brand(t) into b from zil.tenants t where t.id = c.tenant_id;
  -- anybody with a link can answer, so the email carries no words of theirs, and one address gets at most five a day
  if (select count(*) from zil.shared_carts where owner_email = c.owner_email and decided_at > now() - interval '1 day') <= 5 then
    perform app.email_enqueue(case when p_approve then 'customer_cart_approved' else 'customer_cart_changes' end, c.owner_email,
    jsonb_strip_nulls(jsonb_build_object('cart_token', c.token, '_brand', b)), 'transactional', 'shared_cart:' || c.id);
  end if;
  return app.shared_cart_get(p_token);
end $$;

create function app.customer_saved_carts(p_customer uuid) returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('token', c.token, 'status', c.status, 'decided_by', c.decided_by, 'created_at', c.created_at, 'pieces', (select sum((i ->> 'quantity')::integer) from jsonb_array_elements(c.items) i),
      'first', c.items -> 0 ->> 'productName', 'lines', jsonb_array_length(c.items)) order by c.created_at desc), '[]'::jsonb)
    from (select * from zil.shared_carts where customer_id = p_customer order by created_at desc limit 20) c $$;

insert into zil.notice_kind (template, urgent, topic, title, body, link, text_body) values
  ('customer_cart_approved', false, 'orders', 'Your cart is approved', 'Open the cart to place the order.', '/cart/shared/{cart_token}', null),
  ('customer_cart_changes', false, 'orders', 'A change to your cart', 'The person you asked wants a change. Open the cart to read it.', '/cart/shared/{cart_token}', null);

select pg_temp.patch_fn('app.daily_purge()'::regprocedure, $o$  perform app.usage_snapshot();$o$, $n$  delete from zil.shared_carts where updated_at < now() - interval '90 days';
  perform app.usage_snapshot();$n$);

do $$
declare f text;
begin
  foreach f in array array['app.shared_cart_make(jsonb)', 'app.shared_cart_get(text)', 'app.shared_cart_decide(text,boolean,text,text)', 'app.customer_saved_carts(uuid)'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

update app.schema_marker set version = 97, applied_at = now();
