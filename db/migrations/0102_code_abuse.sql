-- 0102: discount codes and accounts that cannot be played.
--   1. A rewards code given back (or ended) comes off unpaid orders first: before, the points came back and the order kept
--      the discount.
--   2. One mailbox is one person: name+1@ and dots in a Gmail address no longer make a second game code or a friend.
--   3. Codes belong to Zillions, not to a print shop's own store (the shop is paid on the full price).
--   4. A partner earns nothing on an own order.
--   5. A checkout nobody signed in for no longer changes the name or phone of an account, and a payment no longer counts
--      as proof that the email address is the buyer's.
-- Tests: db/tests/51_code_abuse.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- the mailbox behind an address: no +tag, and for Gmail no dots (Gmail ignores them)
create function app.email_person(p_email text) returns text
language sql immutable parallel safe set search_path = pg_catalog, pg_temp as $$
  select case when x.dom in ('gmail.com', 'googlemail.com') then replace(x.box, '.', '') || '@gmail.com' else x.box || '@' || x.dom end
    from (select split_part(split_part(lower(btrim(p_email)), '@', 1), '+', 1) box, split_part(lower(btrim(p_email)), '@', 2) dom) x $$;
revoke all on function app.email_person(text) from public, anon, authenticated, service_role;
create index customers_email_person on zil.customers (app.email_person(email));
create index promo_codes_game_person on zil.promo_codes (app.email_person(email)) where source = 'game';

-- rewards codes
create or replace function app.customer_rewards_cancel(p_customer uuid, p_code text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare r zil.promo_codes;
begin
  perform app.promo_lock(p_code, p_customer);
  delete from zil.promo_codes where code = upper(btrim(coalesce(p_code, ''))) and reward_customer_id = p_customer and used_at is null and expires_at > now() returning * into r;
  if r.code is null then raise exception 'That code is used, ended or not yours.' using errcode = '22023'; end if;
  perform app.order_drop_discount(r.code);
  insert into zil.reward_ledger (customer_id, kind, points, label, source_key) values (p_customer, 'refund', r.reward_points, 'Code ' || r.code || ' given back', 'cancel:' || r.code);
  return jsonb_build_object('ok', true, 'points', r.reward_points);
end $$;
select pg_temp.patch_fn('app.rewards_job()'::regprocedure, $o$ loop
    insert into zil.reward_ledger (customer_id, kind, points, label, source_key) values (r.reward_customer_id, 'refund', r.reward_points, 'Code ' || r.code || ' ended unused'$o$, $n$ loop
    perform app.promo_lock(r.code, r.reward_customer_id);
    continue when exists (select 1 from zil.promo_codes where code = r.code and used_at is not null);
    perform app.order_drop_discount(r.code);
    insert into zil.reward_ledger (customer_id, kind, points, label, source_key) values (r.reward_customer_id, 'refund', r.reward_points, 'Code ' || r.code || ' ended unused'$n$);

-- the check a buyer sees
select pg_temp.patch_fn('app.promo_check(text,bigint,text)'::regprocedure, $o$if lower(btrim(p_email)) = v_ref.email then$o$, $n$if app.email_person(p_email) = app.email_person(v_ref.email) then$n$);
select pg_temp.patch_fn('app.promo_check(text,bigint,text)'::regprocedure, $o$where cc.email = lower(btrim(p_email)) and o.status$o$, $n$where app.email_person(cc.email) = app.email_person(p_email) and o.status$n$);
select pg_temp.patch_fn('app.promo_check(text,bigint,text)'::regprocedure, $o$  if c.reward_customer_id is not null and c.email is distinct$o$,
  $n$  if c.reward_customer_id is not null and nullif(btrim(coalesce(p_email, '')), '') is null then return jsonb_build_object('ok', false, 'message', 'Enter your email first: a rewards code works with the account it was made for.'); end if;
  if c.reward_customer_id is not null and c.email is distinct$n$);
select pg_temp.patch_fn('app.game_claim(jsonb)'::regprocedure, $o$where email = v_email and source = 'game'$o$, $n$where app.email_person(email) = app.email_person(v_email) and source = 'game'$n$);

-- the order
select pg_temp.patch_fn('app.order_create(jsonb)'::regprocedure, $o$  if nullif(trim(p ->> 'promo_code'), '') is not null then
$o$, $n$  if nullif(trim(p ->> 'promo_code'), '') is not null then
    if not exists (select 1 from zil.tenants where id = v_tenant and is_zillions) then raise exception 'That code cannot be used in this store.' using errcode = '22023'; end if;
$n$);
select pg_temp.patch_fn('app.order_create(jsonb)'::regprocedure, $o$  insert into zil.orders (id, number, token,$o$, $n$  if (v_tot ->> 'total_cents')::bigint <= 0 then raise exception 'That code covers the whole order, and an online order needs an amount to pay. Add an item, or write to us and we place it for you.' using errcode = '22023'; end if;
  insert into zil.orders (id, number, token,$n$);
select pg_temp.patch_fn('app.order_partner_set(uuid,text)'::regprocedure, $o$and p.status = 'active'$o$, $n$and p.status = 'active'
     and not exists (select 1 from zil.customers c where c.id = o.customer_id and app.email_person(c.email) = app.email_person(p.email))$n$);

-- accounts: name and phone of an account whose email is proven change only in the account itself (or by staff)
select pg_temp.patch_fn('app.customer_upsert(text,text,text)'::regprocedure,
  $o$set name = coalesce(nullif(trim(excluded.name), ''), zil.customers.name), phone = coalesce(excluded.phone, zil.customers.phone)$o$,
  $n$set name = case when zil.customers.email_verified then coalesce(zil.customers.name, excluded.name) else coalesce(excluded.name, zil.customers.name) end,
    phone = case when zil.customers.email_verified then coalesce(zil.customers.phone, excluded.phone) else coalesce(excluded.phone, zil.customers.phone) end$n$);
-- a paying guest still hears about new terms
select pg_temp.patch_fn('app.terms_publish(jsonb,uuid)'::regprocedure, $o$deleted_at is null and email_verified$o$,
  $n$deleted_at is null and (email_verified or exists (select 1 from zil.orders o where o.customer_id = zil.customers.id and o.paid_at is not null))$n$);

update app.schema_marker set version = 102, applied_at = now();
