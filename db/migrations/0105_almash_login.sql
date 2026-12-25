-- 0105 almash REQ-114, REQ-038: a customer signs in with their Almash login. The hub proves that a person owns an email
-- address (kit customer-login: signature, state, nonce, single use); this function decides what that address opens here.
-- A copy of app.signin_verify from customer_upsert on, without the link token. Customers have no password here, so an
-- account that somebody else made with this address (a guest checkout) holds nothing to clear.
-- It never opens an account that can do more than buy: a staff address (staff sign in through the hub with a second step)
-- and a print shop's address (jobs, payouts, bank details) keep their own way in.
-- Tests: db/tests/100_almash_login.sql, tests/unit/almash-login.test.ts, scripts/smoke.mjs.
create function app.almash_signin(p_email text, p_session_hash text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_email text := app.email_norm(p_email); v_customer uuid; v_new boolean;
begin
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then return jsonb_build_object('ok', false, 'reason', 'no_account'); end if;
  if exists (select 1 from app.staff where lower(email) = v_email)
     or exists (select 1 from zil.print_shop_members where lower(email) = v_email) or exists (select 1 from zil.print_shops where lower(email) = v_email) then
    return jsonb_build_object('ok', false, 'reason', 'own_way_in');
  end if;
  if exists (select 1 from zil.customers where email = v_email and deleted_at is not null) then return jsonb_build_object('ok', false, 'reason', 'closed'); end if;
  v_new := not exists (select 1 from zil.customers where email = v_email);
  v_customer := app.customer_upsert(v_email);
  update zil.customers set email_verified = true, updated_at = now() where id = v_customer;
  insert into zil.customer_sessions (token_hash, customer_id, expires_at) values (p_session_hash, v_customer, now() + interval '30 days');
  if v_new then perform app.email_enqueue('customer_account_created', v_email, '{}'::jsonb, 'transactional', 'welcome:' || v_customer);
  else perform app.email_enqueue('account_security_notice', v_email, jsonb_build_object('when', to_char(now() at time zone 'America/Toronto', 'FMMonth FMDD, YYYY at HH24:MI')), 'transactional', 'signin:' || p_session_hash); end if;
  return jsonb_build_object('ok', true, 'customer_id', v_customer);
end $$;
revoke all on function app.almash_signin(text, text) from public, anon, authenticated;
grant execute on function app.almash_signin(text, text) to service_role;

update app.schema_marker set version = 105, applied_at = now();
