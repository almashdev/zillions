-- 0241 One person with two accounts, and a new sign-in email (platform REQ-001, account-merge).
--   * Support and Admin ask to join two accounts after a look at what moves. Nothing tells us that two addresses are one person: a phone number
--     is typed by anybody, and a sign-in proves one address only. So a link goes to the other address, and only the person who presses it there
--     joins the accounts. Nobody of the team can skip that
--   * then the account that was open stays; orders, quotes, requests, chats, problems, points and codes of the other one move to it, its sessions
--     end, and both addresses are told
--   * the address of the other account becomes a second way in (zil.customer_emails), through a sign-in link sent to it. Support can take it away again
--   * marketing consent is for one address: the other address gets no news any more, and nothing is added to the one that stays
--   * a customer changes the sign-in email in the profile. It changes only when the link sent to the new address is opened and confirmed;
--     the old address is told, and every session ends but the one that confirmed
-- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzz_account_merge.sql
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

create table zil.customer_emails (
  email       text primary key check (email = lower(btrim(email))),
  customer_id uuid not null references zil.customers (id) on delete cascade,
  verified_at timestamptz,
  added_by    uuid references app.staff (id) on delete set null,
  created_at  timestamptz not null default now()
);
create index customer_emails_customer on zil.customer_emails (customer_id);
create index customer_emails_added_by on zil.customer_emails (added_by) where added_by is not null;
create table zil.email_changes (
  token_hash  text primary key,
  customer_id uuid not null references zil.customers (id) on delete cascade,
  email       text not null,
  staff_id    uuid references app.staff (id) on delete cascade,   -- set: the account of this address joins customer_id, asked by this person
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null,
  used_at     timestamptz
);
create index email_changes_customer on zil.email_changes (customer_id, created_at);
create index email_changes_staff on zil.email_changes (staff_id) where staff_id is not null;
alter table zil.customers add column merged_into uuid references zil.customers (id) on delete set null;
create index customers_merged_into on zil.customers (merged_into) where merged_into is not null;
alter table zil.customer_emails enable row level security;
alter table zil.email_changes enable row level security;
revoke all on zil.customer_emails, zil.email_changes from public, anon, authenticated;

/* Why this address cannot be joined or changed here: somebody else's way in hangs on it. */
create function app.email_tied(p_email text) returns text
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select case
    when exists (select 1 from app.staff where lower(email) = p_email and active) then 'a team account'
    when exists (select 1 from zil.print_shop_members where lower(email) = p_email) or exists (select 1 from zil.print_shops where lower(email) = p_email and status not in ('declined', 'ended')) then 'a print shop'
    when exists (select 1 from zil.partners where lower(email) = p_email) then 'a partner'
    when exists (select 1 from zil.investors where lower(email) = p_email) or exists (select 1 from app.investor where lower(email) = p_email) then 'an investor' end $$;

/* What was sent to, or made for, one address goes with the person to another. */
create function app.customer_mail_move(p_from text, p_to text, p_customer uuid) returns void
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  update app.lead set customer_id = p_customer where customer_id is null and lower(email) = p_from;
  update zil.quotes set email = p_to, updated_at = now() where lower(email) = p_from;
  update zil.shared_carts set owner_email = p_to where lower(owner_email) = p_from;
  update zil.promo_codes c set email = p_to where c.email = p_from and not (c.source = 'game' and exists (select 1 from zil.promo_codes x where x.email = p_to and x.source = 'game'));
  delete from zil.sign_in_tokens where email = p_from;
end $$;

/* Why these two stay apart; null when they can be joined. */
create function app.customer_merge_stop(k zil.customers, g zil.customers) returns text
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select case when k.deletion_requested_at is not null or g.deletion_requested_at is not null then 'One of them asked to have the account deleted. Finish that first.'
    else 'One of the two is also the way in of ' || coalesce(app.email_tied(g.email), app.email_tied(k.email)) || ', so they stay apart.' end $$;
create function app.count_of(n bigint, p_word text) returns text language sql immutable set search_path = pg_catalog, pg_temp as $$
  select case when coalesce(n, 0) <> 0 then to_char(n, 'FM999,999,990') || ' ' || p_word || case when n = 1 then '' else 's' end end $$;
/* What moves from an account, in words. */
create function app.customer_merge_what(g zil.customers) returns text[]
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select array_remove(array[
      (select app.count_of(count(*), 'order') from zil.orders where customer_id = g.id), (select app.count_of(count(*), 'quote') from zil.quotes where lower(email) = g.email),
      (select app.count_of(count(*), 'request') from app.lead where customer_id = g.id or lower(email) = g.email), (select app.count_of(count(*), 'chat') from app.chat_conversation where customer_id = g.id),
      (select app.count_of(count(*), 'problem report') from zil.order_claims where customer_id = g.id), (select app.count_of(coalesce(sum(points), 0)::bigint, 'point') from zil.reward_ledger where customer_id = g.id),
      (select app.count_of(count(*), 'unused code') from zil.promo_codes where used_at is null and (gift_customer_id = g.id or reward_customer_id = g.id or email = g.email))], null) $$;

/* p: id (the account that stays), email (of the other one), do = look or merge (sends the link that joins them), sure. Or do = drop_email to take a
   second address away, or to stop a link that waits. */
create function app.customer_merge(p jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare k zil.customers; g zil.customers; v_email text := app.email_norm(p ->> 'email'); v_do text := coalesce(p ->> 'do', ''); v_stop text; v_what text[]; v_token text;
begin
  if not app.staff_role_in(array['admin', 'support']) then raise exception 'Support and Admins join accounts.' using errcode = '42501'; end if;
  if v_do not in ('look', 'merge', 'drop_email') then raise exception 'That action is not available.' using errcode = '22023'; end if;
  if coalesce(p ->> 'id', '') !~ '^[0-9a-f-]{36}$' then raise exception 'That customer does not exist.' using errcode = '22023'; end if;
  -- both rows in one order, so two people who do this at once never wait for each other
  perform 1 from zil.customers where id = (p ->> 'id')::uuid or email = v_email order by id for update;
  select * into k from zil.customers where id = (p ->> 'id')::uuid and deleted_at is null;
  if k.id is null then raise exception 'That customer does not exist.' using errcode = '22023'; end if;
  if v_do = 'drop_email' then
    update zil.email_changes set used_at = now() where customer_id = k.id and email = v_email and staff_id is not null and used_at is null;
    if found then
      insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'customer.merge_stopped', k.id::text, '{}');
      return jsonb_build_object('ok', true, 'message', 'Done. The link does not work any more, and the two accounts stay apart.');
    end if;
    delete from zil.customer_emails where email = v_email and customer_id = k.id;
    if not found then raise exception 'That address does not open this account.' using errcode = '22023'; end if;
    delete from zil.sign_in_tokens where email = v_email;
    update zil.customer_sessions set ended_at = now() where customer_id = k.id and ended_at is null;   -- a session does not say which address opened it
    insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'customer.email_dropped', k.id::text, '{}');
    return jsonb_build_object('ok', true, 'message', 'Done. That address does not open this account any more, and everybody in it was signed out.');
  end if;
  select * into g from zil.customers where email = v_email and deleted_at is null;
  if g.id is null then raise exception 'No account has that email. Write it as it is on the other account.' using errcode = '22023'; end if;
  if g.id = k.id then raise exception 'That is this account. Write the email of the other one.' using errcode = '22023'; end if;
  v_stop := app.customer_merge_stop(k, g);
  if v_stop is not null then raise exception '%', v_stop using errcode = '22023'; end if;
  v_what := app.customer_merge_what(g);
  if v_do = 'look' then
    return jsonb_build_object('ok', true, 'look', true, 'proven', jsonb_build_object(k.email, k.email_verified, g.email, g.email_verified), 'what', to_jsonb(v_what), 'message', 'This moves from ' || coalesce(nullif(btrim(g.name), '') || ', ', '') || g.email || ': ' || case when v_what = '{}' then 'nothing but the address' else array_to_string(v_what, ', ') end
      || '. This account stays as ' || coalesce(nullif(btrim(k.name), '') || ', ', '') || k.email || '. The other one closes and is signed out everywhere. Its address opens this account with a sign-in link. Both addresses are told. This cannot be taken back. '
      || k.email || case when k.email_verified then ' is proven: somebody signed in with it. ' else ' is not proven: nobody signed in with it yet. ' end || g.email || case when g.email_verified then ' is proven: somebody signed in with it. ' else ' is not proven: nobody signed in with it yet. ' end
      || 'That does not say that they are one person' || case when k.phone = g.phone then ', and the same phone number is no proof: nobody checked it' when k.phone <> g.phone then ', and the phone numbers differ' else '' end || '. So the person joins them, with a link we send to ' || g.email || '.');
  end if;
  if coalesce(p ->> 'sure', '') not in ('on', 'true') then raise exception 'Tick that you checked that both are the same person.' using errcode = '22023'; end if;
  if (select count(*) from zil.email_changes where email = g.email and staff_id is not null and created_at > now() - interval '1 day') >= 3 then raise exception 'Three links went to % today already. Wait for the answer.', g.email using errcode = '22023'; end if;
  update zil.email_changes set used_at = now() where email = g.email and staff_id is not null and used_at is null;   -- only the newest link works
  v_token := encode(public.gen_random_bytes(24), 'hex');
  insert into zil.email_changes (token_hash, customer_id, email, staff_id, expires_at) values (app.sha256_hex(v_token), k.id, g.email, p_staff, now() + interval '3 days');
  if not app.email_may_send(g.email, 'transactional') or app.email_enqueue('account_merge_confirm', g.email, jsonb_build_object('first_name', split_part(coalesce(g.name, ''), ' ', 1), 'email', k.email, 'other', g.email, 'what', to_jsonb(v_what), 'token', v_token), 'transactional', 'merge_ask:' || app.sha256_hex(v_token)) is null then
    raise exception '% does not take our email, so nobody can confirm there. The accounts stay apart.', g.email using errcode = '22023'; end if;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'customer.merge_asked', k.id::text, jsonb_build_object('from', g.id));
  return jsonb_build_object('ok', true, 'message', 'We sent a link to ' || g.email || '. The accounts are joined when it is pressed there, within three days. Nothing moved yet.');
end $$;

/* The person pressed the link in the inbox of the other address: that account goes into the one that stays. */
create function app.customer_merge_do(p_keep uuid, p_email text, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare k zil.customers; g zil.customers; v_stop text; v_what text[]; v_gone text; a text;
begin
  perform 1 from zil.customers where id = p_keep or email = p_email order by id for update;
  select * into k from zil.customers where id = p_keep and deleted_at is null;
  select * into g from zil.customers where email = p_email and deleted_at is null;
  v_stop := app.customer_merge_stop(k, g);
  if k.id is null or g.id is null or g.id = k.id or v_stop is not null then raise exception 'These two accounts cannot be joined any more. Write to us and we look at it.' using errcode = '22023'; end if;
  v_what := app.customer_merge_what(g);
  perform app.inbox_moved('customer:' || g.id, 'customer:' || k.id);   -- before the records move
  update zil.orders set customer_id = k.id where customer_id = g.id;
  update zil.order_claims set customer_id = k.id where customer_id = g.id;
  update app.lead set customer_id = k.id where customer_id = g.id;
  update app.chat_conversation set customer_id = k.id where customer_id = g.id;
  update zil.reward_ledger set customer_id = k.id where customer_id = g.id;
  update zil.reward_kit_requests set customer_id = k.id where customer_id = g.id;
  update zil.customer_notice set customer_id = k.id where customer_id = g.id;
  update zil.shared_carts set customer_id = k.id where customer_id = g.id;
  update zil.promo_codes set gift_customer_id = k.id where gift_customer_id = g.id;
  update zil.promo_codes set reward_customer_id = k.id where reward_customer_id = g.id;
  delete from zil.customer_referrals where (referrer_id = g.id and friend_id = k.id or referrer_id = k.id and friend_id = g.id) and rewarded_at is null;   -- nobody invites themselves
  update zil.customer_referrals set referrer_id = k.id where referrer_id = g.id;
  update zil.customer_referrals set friend_id = k.id where friend_id = g.id;
  if exists (select 1 from zil.customer_referral_codes where customer_id = k.id) then delete from zil.customer_referral_codes where customer_id = g.id; else update zil.customer_referral_codes set customer_id = k.id where customer_id = g.id; end if;
  if exists (select 1 from app.payment_customer where party_id = k.id) then delete from app.payment_customer where party_id = g.id; else update app.payment_customer set party_id = k.id where party_id = g.id; end if;
  perform app.customer_mail_move(g.email, k.email, k.id);
  update app.contact_consent set status = 'withdrawn' where lower(email) = g.email and status <> 'withdrawn';
  delete from zil.notify_pref where who = app.nwho('customer', g.email); delete from zil.notify_profile where who = app.nwho('customer', g.email); delete from zil.notify_token where who = app.nwho('customer', g.email);
  delete from zil.data_check_seen where who = app.nwho('customer', g.email);
  delete from app.glance_phone where who = 'customer:' || g.id; delete from zil.push_device where customer_id = g.id;
  update zil.customer_sessions set ended_at = now() where customer_id = g.id and ended_at is null;
  update zil.email_changes set used_at = now() where (customer_id = g.id or email = g.email and staff_id is not null) and used_at is null;
  update app.todo set url = replace(url, g.id::text, k.id::text) where done_at is null and url like '%/staff/customers/' || g.id || '%';
  update app.alert set url = replace(url, g.id::text, k.id::text) where url like '%/staff/customers/' || g.id || '%';
  v_gone := 'merged-' || g.id || '@account.invalid';
  update zil.customers set email = v_gone, email_verified = false, name = null, phone = null, notes = null, birthday = null, deleted_at = now(), merged_into = k.id, updated_at = now() where id = g.id;
  update zil.customer_emails set customer_id = k.id where customer_id = g.id;
  insert into zil.customer_emails (email, customer_id, verified_at, added_by) values (g.email, k.id, now(), p_staff);
  update zil.customers set name = coalesce(name, g.name), phone = coalesce(phone, g.phone), birthday = coalesce(birthday, g.birthday), notes = nullif(left(concat_ws(E'\n', notes, g.notes), 2000), ''), person_only = person_only or g.person_only,
      created_at = least(created_at, g.created_at), updated_at = now() where id = k.id;
  foreach a in array array[k.email, g.email] loop
    perform app.email_enqueue('account_merged', a, jsonb_build_object('first_name', split_part(coalesce(k.name, g.name, ''), ' ', 1), 'email', k.email, 'other', g.email), 'transactional', 'merged:' || g.id || ':' || md5(a));
  end loop;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'customer.merged', k.id::text, jsonb_build_object('from', g.id, 'moved', to_jsonb(v_what)));
  perform app.activity_add('changed', 'customer', k.id::text, 'Two accounts joined: ' || coalesce(array_to_string(v_what, ', '), 'nothing') || ' moved', '/staff/customers/' || k.id, p_staff);
  perform app.live_bump(array['orders', 'leads', 'quotes', 'claims', 'messages']);
  return jsonb_build_object('ok', true, 'joined', true, 'email', k.email);
end $$;

/* A new sign-in email. The answer is the same whether or not the address has an account; the email says which. */
create function app.email_change_ask(p_customer uuid, p_email text, p_token_hash text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare c zil.customers; v_email text := app.email_norm(p_email); v_tie text;
begin
  select * into c from zil.customers where id = p_customer and deleted_at is null;
  if c.id is null then raise exception 'Please sign in again.' using errcode = '22023'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(v_email) > 200 then raise exception 'Enter a valid email address.' using errcode = '22023'; end if;
  if v_email = c.email then raise exception 'That is your email already.' using errcode = '22023'; end if;
  v_tie := app.email_tied(c.email);
  if v_tie is not null then raise exception 'Your email is also the way in of %. Write to us and we change it with you.', v_tie using errcode = '22023'; end if;
  if (select count(*) from zil.email_changes where customer_id = c.id and staff_id is null and created_at > now() - interval '1 hour') >= 5 then raise exception 'You asked for this a few times already. Wait an hour, then try again.' using errcode = '22023'; end if;
  update zil.email_changes set used_at = now() where customer_id = c.id and staff_id is null and used_at is null;   -- only the newest link works
  insert into zil.email_changes (token_hash, customer_id, email, expires_at) values (p_token_hash, c.id, v_email, now() + interval '1 hour');
  return jsonb_build_object('ok', true, 'email', v_email, 'account', c.email, 'first_name', split_part(coalesce(c.name, ''), ' ', 1),
    'taken', app.email_tied(v_email) is not null or exists (select 1 from zil.customers where email = v_email) or exists (select 1 from zil.customer_emails where email = v_email and customer_id <> c.id));
end $$;
/* The link, pressed. p_session_hash: the sign-in of the browser that pressed it. Whoever reads the new address owns the account from now on, so
   every other sign-in ends, the one that asked too. */
create function app.email_change_confirm(p_token_hash text, p_session_hash text default null) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare e zil.email_changes; c zil.customers; t text; v_here boolean;
begin
  select * into e from zil.email_changes where token_hash = p_token_hash and used_at is null and expires_at > now() for update;
  if e.token_hash is null then raise exception 'This link has expired or was already used. Ask for a new one.' using errcode = '22023'; end if;
  if e.staff_id is not null then
    update zil.email_changes set used_at = now() where token_hash = e.token_hash;
    return app.customer_merge_do(e.customer_id, e.email, e.staff_id);
  end if;
  select * into c from zil.customers where id = e.customer_id and deleted_at is null for update;
  if c.id is null or app.email_tied(e.email) is not null or exists (select 1 from zil.customers where email = e.email) or exists (select 1 from zil.customer_emails where email = e.email and customer_id <> c.id) then
    raise exception 'This address has an account of its own. Write to us and we join the two.' using errcode = '22023'; end if;
  update zil.email_changes set used_at = now() where token_hash = e.token_hash;
  delete from zil.customer_emails where email = e.email;
  perform app.customer_mail_move(c.email, e.email, c.id);
  update zil.customers set email = e.email, email_verified = true, updated_at = now() where id = c.id;
  -- the choices about messages are the person's, so they go along; a yes or no to news goes along with its date
  update app.contact_consent set email = e.email where lower(email) = c.email;
  foreach t in array array['notify_pref', 'notify_profile', 'notify_token', 'terms_accept', 'data_check_seen'] loop
    execute format('update zil.%I set who = $1 where who = $2 and not exists (select 1 from zil.%I x where x.who = $1)', t, t) using app.nwho('customer', e.email), app.nwho('customer', c.email);
  end loop;
  update zil.customer_sessions set ended_at = now() where customer_id = c.id and ended_at is null and token_hash is distinct from p_session_hash;
  v_here := exists (select 1 from zil.customer_sessions where customer_id = c.id and token_hash = p_session_hash and ended_at is null);
  perform app.email_enqueue('account_email_changed', c.email, jsonb_build_object('first_name', split_part(coalesce(c.name, ''), ' ', 1)), 'transactional', 'email_changed:' || e.token_hash);
  insert into app.audit_log (actor, action, subject, detail) values ('customer:' || c.id, 'customer.email_changed', c.id::text, '{}');
  return jsonb_build_object('ok', true, 'email', e.email, 'signed_in', v_here);
end $$;

/* A second address of an account is that account, everywhere an address is looked up. */
select pg_temp.patch_fn('app.customer_upsert(text, text, text)'::regprocedure, $o$  insert into zil.customers (email, name, phone)$o$, $n$  select customer_id into v from zil.customer_emails where email = v_email;
  if v is not null then return v; end if;
  insert into zil.customers (email, name, phone)$n$);
select pg_temp.patch_fn('app.signin_request(text, text, text)'::regprocedure, $o$from zil.customers where email = v_email));$o$, $n$from zil.customers where email = v_email or id = (select customer_id from zil.customer_emails where email = v_email)));$n$);
-- a link proves the address it was sent to, and only that one
select pg_temp.patch_fn('app.signin_verify(text, text)'::regprocedure, $o$  v_new := not exists (select 1 from zil.customers where email = t.email);$o$, $n$  v_new := not exists (select 1 from zil.customers where email = t.email) and not exists (select 1 from zil.customer_emails where email = t.email);$n$);
select pg_temp.patch_fn('app.signin_verify(text, text)'::regprocedure, $o$  update zil.customers set email_verified = true, updated_at = now() where id = v_customer;$o$, $n$  update zil.customers set email_verified = true, updated_at = now() where id = v_customer and email = t.email;
  update zil.customer_emails set verified_at = coalesce(verified_at, now()) where email = t.email;
  t.email := (select email from zil.customers where id = v_customer);   -- the notice goes to the address of the account$n$);
select pg_temp.patch_fn('app.almash_signin(text, text)'::regprocedure, $o$  v_new := not exists (select 1 from zil.customers where email = v_email);$o$, $n$  v_new := not exists (select 1 from zil.customers where email = v_email) and not exists (select 1 from zil.customer_emails where email = v_email);$n$);
select pg_temp.patch_fn('app.almash_signin(text, text)'::regprocedure, $o$  update zil.customers set email_verified = true, updated_at = now() where id = v_customer;$o$, $n$  update zil.customers set email_verified = true, updated_at = now() where id = v_customer and email = v_email;
  update zil.customer_emails set verified_at = coalesce(verified_at, now()) where email = v_email;
  v_email := (select email from zil.customers where id = v_customer);$n$);
select pg_temp.patch_fn('app._mail_people(text)'::regprocedure, $o$where lower(k.email) = p_address and k.deleted_at is null
  union all$o$, $n$where (lower(k.email) = p_address or k.id = (select e.customer_id from zil.customer_emails e where e.email = p_address)) and k.deleted_at is null
  union all$n$);
-- an account that is removed takes its second addresses along: v_mails holds every address for the steps that follow
select pg_temp.patch_fn('app.customer_remove(jsonb, uuid)'::regprocedure, $o$v_files text;
begin$o$, $n$v_files text; v_mails text[];
begin$n$);
select pg_temp.patch_fn('app.customer_remove(jsonb, uuid)'::regprocedure, $o$  delete from zil.customer_sessions where customer_id = c.id;$o$, $n$  v_mails := array[c.email] || array(select email from zil.customer_emails where customer_id = c.id);
  for v_files in select email from zil.customer_emails where customer_id = c.id loop
    perform app.inbox_forget(v_files, 'customer:' || c.id, '{}');
    perform app.email_suppress(v_files, 'unsubscribe');
    delete from app.contact_consent where lower(email) = v_files and status <> 'withdrawn';
    delete from zil.sign_in_tokens where email = v_files; delete from app.lead_capture where lower(email) = v_files; delete from zil.unsubscribe_tokens where email = v_files;
    delete from app.notification_outbox where lower(to_address) = v_files; delete from zil.email_jobs where lower(to_address) = v_files;
    update zil.promo_codes set email = null where email = v_files;
  end loop;
  delete from zil.customer_emails where customer_id = c.id; delete from zil.email_changes where customer_id = c.id or email = c.email;
  delete from zil.email_jobs where template in ('account_merged', 'account_merge_confirm') and vars ->> 'email' = c.email;
  delete from zil.customer_sessions where customer_id = c.id;$n$);
select pg_temp.patch_fn('app.customer_page(uuid)'::regprocedure, $o$'created_at', c.created_at,
$o$, $n$'created_at', c.created_at,
    'emails', (select coalesce(jsonb_agg(jsonb_build_object('email', e.email, 'proven', e.verified_at is not null) order by e.created_at), '[]') from zil.customer_emails e where e.customer_id = c.id),
    'joins', (select coalesce(jsonb_agg(jsonb_build_object('email', e.email, 'until', e.expires_at) order by e.created_at desc), '[]') from zil.email_changes e where e.customer_id = c.id and e.staff_id is not null and e.used_at is null and e.expires_at > now()),
    'twins', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'email', x.email, 'proven', x.email_verified, 'orders', (select count(*) from zil.orders o where o.customer_id = x.id))), '[]') from (select * from zil.customers y where y.phone = c.phone and y.id <> c.id and y.deleted_at is null order by y.created_at desc limit 5) x),
$n$);
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    when 'staff_do:customer_remove' then$o$, $n$    when 'staff_do:customer_merge' then return app.customer_merge(p, p_staff);
    when 'staff_do:customer_remove' then$n$);

revoke all on function app.email_tied(text), app.customer_mail_move(text, text, uuid), app.customer_merge(jsonb, uuid), app.customer_merge_stop(zil.customers, zil.customers), app.customer_merge_what(zil.customers), app.customer_merge_do(uuid, text, uuid), app.count_of(bigint, text), app.email_change_ask(uuid, text, text), app.email_change_confirm(text, text) from public, anon, authenticated, service_role;
grant execute on function app.email_change_ask(uuid, text, text), app.email_change_confirm(text, text) to service_role;
update app.schema_marker set version = 241, applied_at = now();
