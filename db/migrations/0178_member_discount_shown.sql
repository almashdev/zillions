-- 0178 The birthday or holiday discount of a rewards member is seen before paying (platform REQ-135, REQ-035).
-- Fault: an order took it off by itself while checkout still showed the full price, and anybody who ordered with a member's email got it,
--   which told a stranger when the member's birthday is.
-- Now it counts for a member who is signed in and orders with the email of the account. Checkout and the order ask the same function.
-- docs/changes/2026-12-26-0178_member_discount_shown.md. Test: db/tests/24_rewards.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

/** p_member: who is signed in. p_other: what a code takes off; the bigger one is used, never both. Null when there is none. */
create function app.member_discount(p_member uuid, p_email text, p_subtotal bigint, p_other bigint) returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select o || jsonb_build_object('cents', x.cents) from zil.customers c
    cross join lateral app.rewards_occasion(c.id, (now() at time zone 'America/Toronto')::date) o
    cross join lateral (select round(p_subtotal * (o ->> 'pct')::integer / 100.0)::bigint as cents) x
   where c.id = p_member and c.email = app.email_norm(p_email) and x.cents > coalesce(p_other, 0) $$;
revoke execute on function app.member_discount(uuid, text, bigint, bigint) from public, anon, authenticated, service_role;

/** What checkout says: the discount itself, or one line on how to get it. Nobody who is not signed in learns whether there is one. */
create function app.checkout_reward(p_member uuid, p_email text, p_subtotal bigint, p_other bigint) returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare v_own text; d jsonb;
begin
  if not app.rewards_on() then return '{}'::jsonb; end if;
  if p_member is null then return jsonb_build_object('note', 'Zillions Rewards member? Sign in before you order. A birthday or holiday discount counts only when you are signed in.'); end if;
  select email into v_own from zil.customers where id = p_member;
  d := app.member_discount(p_member, v_own, p_subtotal, p_other);
  if d is null then return '{}'::jsonb; end if;
  if coalesce(btrim(p_email), '') <> '' and app.email_norm(p_email) <> v_own then
    return jsonb_build_object('note', format('Your %s%% %s discount needs the email of your account.', d ->> 'pct', d ->> 'tier')); end if;
  return jsonb_build_object('discount', d);
end $$;
revoke execute on function app.checkout_reward(uuid, text, bigint, bigint) from public, anon, authenticated;
grant execute on function app.checkout_reward(uuid, text, bigint, bigint) to service_role;

select pg_temp.patch_fn('app.order_create(jsonb)'::regprocedure, $o$    v_occ := app.rewards_occasion(v_customer, (now() at time zone 'America/Toronto')::date);
    v_occ_cents := coalesce(round(v_sub * (v_occ ->> 'pct')::integer / 100.0)::bigint, 0);
    if v_occ_cents > v_discount then v_discount := v_occ_cents; p := p - 'promo_code'; else v_occ := null; end if;$o$,
  $n$    v_occ := app.member_discount((p ->> 'member')::uuid, p ->> 'email', v_sub, v_discount);
    if v_occ is not null then v_discount := (v_occ ->> 'cents')::bigint; p := p - 'promo_code'; end if;$n$);
select pg_temp.patch_fn('app.order_create(jsonb)'::regprocedure, $o$v_occ jsonb; v_occ_cents bigint := 0;$o$, $n$v_occ jsonb;$n$);
-- the same cart sent again opens the unpaid order only when that order has the price checkout shows now
create function app.twin_price(o zil.orders, p jsonb) returns boolean
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select case when o.reward_occasion is null then coalesce(o.promo_code, '') = upper(coalesce(btrim(p ->> 'promo_code'), '')) and m.d is null else (m.d ->> 'cents')::bigint is not distinct from o.discount_cents end
    from (select app.member_discount((select (p ->> 'member')::uuid from zil.tenants t where t.id = o.tenant_id and t.is_zillions), p ->> 'email', o.subtotal_cents,
      case when o.reward_occasion is null then o.discount_cents when nullif(btrim(p ->> 'promo_code'), '') is null then 0
        else coalesce((app.promo_check(p ->> 'promo_code', o.subtotal_cents, p ->> 'email') ->> 'discount_cents')::bigint, 0) end) as d) m $$;
revoke execute on function app.twin_price(zil.orders, jsonb) from public, anon, authenticated, service_role;
select pg_temp.patch_fn('app.order_twin(jsonb)'::regprocedure, $o$     and coalesce(o.promo_code, '') = upper(coalesce(trim(p ->> 'promo_code'), ''))$o$,
  $n$     and app.twin_price(o, p)$n$);
select pg_temp.patch_fn('app.order_json(zil.orders, boolean)'::regprocedure, $o$'promo_code', o.promo_code,$o$, $n$'promo_code', o.promo_code, 'member_discount', o.reward_occasion is not null,$n$);
update app.schema_marker set version = 178, applied_at = now();
