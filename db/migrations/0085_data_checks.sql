-- 0085: Data checks as a registry (REQ-029, REQ-035; kit 0.42.0 sql/data-checks.sql.tmpl filled with app.staff). The
-- pop-up (0053) already told a customer or a print shop what to fix and staff could email a shop; staff could not answer a
-- warning, could not remind a customer, and a payout bank account in another name went unseen. Now each check of
-- app.data_checks is a row in app.data_check with its app.dc_<key>(uuid), reading the same rule (app.data_checks stays the
-- one implementation), plus a new one: the shop's payout bank account in a name that is not the shop's or its contact's.
-- Staff see the kit pop-up on the order and print shop pages, put a warning off or mark it correct with a reason (the
-- person's own pop-up closes it too), and from /staff/data-checks email a shop, or the customer of an order, what to fix
-- (once in 20 hours; customer_data_check is new). New tables: row-level security on, no policy, no grant.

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

-- ------------------------------------------------------------------ the kit template (data-checks.sql.tmpl, kit 0.42.0)
create table app.data_check (
  key      text primary key check (key ~ '^[a-z][a-z0-9_]{2,40}$'),
  subject  text not null check (subject ~ '^[a-z][a-z_]{1,30}$'),
  severity text not null check (severity in ('blocking', 'warning')),
  label    text not null check (char_length(label) between 3 and 120),
  sort     integer not null default 0,
  active   boolean not null default true
);
create table app.data_check_answer (
  key         text not null references app.data_check (key) on delete cascade,
  subject_id  uuid not null,
  answer      text not null check (answer in ('later', 'correct')),
  reason      text check (char_length(reason) <= 300),
  fingerprint text not null,
  until       timestamptz,
  by_staff    uuid references app.staff (id) on delete set null,
  created_at  timestamptz not null default now(),
  primary key (key, subject_id)
);
create index data_check_answer_by on app.data_check_answer (by_staff);
create table app.data_check_reminder (
  subject     text not null,
  subject_id  uuid not null,
  sent_at     timestamptz not null default now(),
  by_staff    uuid references app.staff (id) on delete set null,
  primary key (subject, subject_id)
);
create index data_check_reminder_by on app.data_check_reminder (by_staff);
alter table app.data_check enable row level security;
alter table app.data_check_answer enable row level security;
alter table app.data_check_reminder enable row level security;
revoke all on app.data_check, app.data_check_answer, app.data_check_reminder from public, anon, authenticated, service_role;

create function app.dc_issue(p_message text, p_fix text, p_value text) returns jsonb language sql immutable set search_path = app, pg_temp as $$
  select jsonb_build_object('message', p_message, 'fix', p_fix, 'fingerprint', md5(coalesce(p_value, '')))
$$;
create function app.dc_postal_province(p_postal text) returns text language sql immutable set search_path = app, pg_temp as $$
  select case when upper(regexp_replace(coalesce(p_postal, ''), '\s', '', 'g')) ~ '^[ABCEGHJ-NPRSTVXY][0-9][A-Z][0-9][A-Z][0-9]$' then
    case left(upper(btrim(p_postal)), 1)
      when 'A' then 'NL' when 'B' then 'NS' when 'C' then 'PE' when 'E' then 'NB' when 'G' then 'QC' when 'H' then 'QC' when 'J' then 'QC'
      when 'K' then 'ON' when 'L' then 'ON' when 'M' then 'ON' when 'N' then 'ON' when 'P' then 'ON' when 'R' then 'MB' when 'S' then 'SK'
      when 'T' then 'AB' when 'V' then 'BC' when 'X' then 'NT' when 'Y' then 'YT' end end
$$;
create function app.dc_phone_ok(p_phone text) returns boolean language sql immutable set search_path = app, pg_temp as $$
  select coalesce(regexp_replace(regexp_replace(p_phone, '[^0-9]', '', 'g'), '^1(?=[0-9]{10}$)', '') ~ '^[2-9][0-9]{2}[2-9][0-9]{6}$', false)
$$;
create function app.dc_same_name(p_a text, p_b text) returns boolean language sql immutable set search_path = app, pg_temp as $$
  select exists (
    select 1 from regexp_split_to_table(lower(regexp_replace(coalesce(p_a, ''), '[^[:alpha:] ]', ' ', 'g')), '\s+') a
     where char_length(a) >= 2
       and a in (select b from regexp_split_to_table(lower(regexp_replace(coalesce(p_b, ''), '[^[:alpha:] ]', ' ', 'g')), '\s+') b))
$$;

create function app.data_issues_of(p_subject text, p_id uuid) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare k app.data_check; v jsonb; out jsonb := '[]'::jsonb; a app.data_check_answer;
begin
  if p_id is null then return out; end if;
  for k in select * from app.data_check where subject = p_subject and active order by sort, key loop
    continue when to_regprocedure(format('app.%I(uuid)', 'dc_' || k.key)) is null;
    execute format('select app.%I($1)', 'dc_' || k.key) into v using p_id;
    continue when v is null;
    a := null;
    select * into a from app.data_check_answer where key = k.key and subject_id = p_id;
    continue when a.key is not null and k.severity = 'warning' and a.fingerprint = v ->> 'fingerprint' and (a.answer = 'correct' or a.until > now());
    out := out || jsonb_build_object('key', k.key, 'severity', k.severity, 'label', k.label, 'message', v ->> 'message', 'fix', v ->> 'fix', 'fingerprint', v ->> 'fingerprint');
  end loop;
  return out;
end $$;

create function app.data_check_unwired() returns setof text language sql stable security definer set search_path = app, pg_temp as $$
  select k.key from app.data_check k where to_regprocedure(format('app.%I(uuid)', 'dc_' || k.key)) is null order by k.key
$$;

create function app.data_check_answer_do(p_key text, p_subject uuid, p_answer text, p_reason text, p_staff uuid, p_later_hours integer default 24)
returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare k app.data_check; v jsonb;
begin
  select * into k from app.data_check where key = p_key and active;
  if k.key is null then raise exception 'That check was not found.' using errcode = 'P0001'; end if;
  if k.severity = 'blocking' then raise exception 'This one cannot be put off: it has to be fixed.' using errcode = 'P0001'; end if;
  if p_answer is null or p_answer not in ('later', 'correct') then raise exception 'Choose Remind me later or It is correct.' using errcode = 'P0001'; end if;
  if p_answer = 'correct' and p_staff is null then raise exception 'Only staff can confirm a detail is correct.' using errcode = 'P0001'; end if;
  if p_answer = 'correct' and char_length(btrim(coalesce(p_reason, ''))) < 5 then raise exception 'Say why it is correct, in a few words.' using errcode = 'P0001'; end if;
  if to_regprocedure(format('app.%I(uuid)', 'dc_' || k.key)) is null then return; end if;
  execute format('select app.%I($1)', 'dc_' || k.key) into v using p_subject;
  if v is null then return; end if;
  insert into app.data_check_answer (key, subject_id, answer, reason, fingerprint, until, by_staff)
  values (k.key, p_subject, p_answer, nullif(left(btrim(coalesce(p_reason, '')), 300), ''), v ->> 'fingerprint',
          case when p_answer = 'later' then now() + make_interval(hours => greatest(coalesce(p_later_hours, 24), 1)) end, p_staff)
  on conflict (key, subject_id) do update set answer = excluded.answer, reason = excluded.reason, fingerprint = excluded.fingerprint,
    until = excluded.until, by_staff = excluded.by_staff, created_at = now();
end $$;

create function app.data_check_reminder_ok(p_subject text, p_id uuid, p_staff uuid) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v jsonb; last timestamptz;
begin
  select sent_at into last from app.data_check_reminder where subject = p_subject and subject_id = p_id;
  if last > now() - interval '20 hours' then raise exception 'A reminder went out in the last day. Try again tomorrow.' using errcode = 'P0001'; end if;
  delete from app.data_check_answer a using app.data_check k where a.key = k.key and k.subject = p_subject and a.subject_id = p_id and a.answer = 'later';
  v := app.data_issues_of(p_subject, p_id);
  if jsonb_array_length(v) = 0 then raise exception 'Nothing is open on this record.' using errcode = 'P0001'; end if;
  insert into app.data_check_reminder (subject, subject_id, sent_at, by_staff) values (p_subject, p_id, now(), p_staff)
  on conflict (subject, subject_id) do update set sent_at = excluded.sent_at, by_staff = excluded.by_staff;
  return v;
end $$;

insert into zil.settings (key, value, label) values ('data_checks', '{"later_hours": 24}', 'Data checks: how long Remind me later closes a warning (hours)') on conflict (key) do nothing;

-- ------------------------------------------------------------------ the registry: one row and one function per check
-- a shop's payout bank account in a name that is not the shop's or its contact's (new): in app.data_checks with the others
select pg_temp.patch_fn('app.data_checks(text, uuid)'::regprocedure,
  $o$    if s.phone is null then
      v := v || jsonb_build_object('code', 'shop_phone',$o$,
  $n$    if exists (select 1 from app.payout_bank b where b.party_id = s.id and b.is_current and not app.dc_same_name(b.account_holder, s.name) and not app.dc_same_name(b.account_holder, s.contact_name)) then
      v := v || jsonb_build_object('code', 'shop_payout_name', 'level', 'warning', 'title', 'Check the name on the bank account',
        'text', 'The payout bank account is in the name "' || (select b.account_holder from app.payout_bank b where b.party_id = s.id and b.is_current limit 1) || '", which is not the shop or its contact. Payouts go only to the shop.',
        'href', '/shop/payouts', 'value', (select b.account_holder from app.payout_bank b where b.party_id = s.id and b.is_current limit 1));
    end if;
    if s.phone is null then
      v := v || jsonb_build_object('code', 'shop_phone',$n$);

-- app.dc_pick reads one check of app.data_checks, so the rule lives once; the value the person gave is the fingerprint,
-- as in their own pop-up (zil.data_check_seen).
create function app.dc_pick(p_kind text, p_id uuid, p_code text) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select app.dc_issue(coalesce(c ->> 'title', '') || '. ' || coalesce(c ->> 'text', ''),
      case p_kind when 'order' then 'Confirm it with the customer before the order ships.' else 'The ' || case p_kind when 'shop' then 'shop' else 'customer' end
        || ' fixes it in the pop-up in their account' || coalesce(' (' || (c ->> 'href') || ')', '') || ', or staff fix it with them.' end,
      coalesce(c ->> 'value', ''))
    from jsonb_array_elements(app.data_checks(p_kind, p_id)) c where c ->> 'code' = p_code limit 1 $$;
create function app.dc_customer_phone(p uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$ select app.dc_pick('customer', p, 'customer_phone') $$;
create function app.dc_customer_name(p uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$ select app.dc_pick('customer', p, 'customer_name') $$;
create function app.dc_shop_agreement(p uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$ select app.dc_pick('shop', p, 'shop_agreement') $$;
create function app.dc_shop_payout(p uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$ select app.dc_pick('shop', p, 'shop_payout') $$;
create function app.dc_shop_payout_name(p uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$ select app.dc_pick('shop', p, 'shop_payout_name') $$;
create function app.dc_shop_postal(p uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$ select app.dc_pick('shop', p, 'shop_postal') $$;
create function app.dc_shop_phone(p uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$ select app.dc_pick('shop', p, 'shop_phone') $$;
create function app.dc_shop_capacity(p uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$ select app.dc_pick('shop', p, 'shop_capacity') $$;
create function app.dc_order_postal(p uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$ select app.dc_pick('order', p, 'order_postal') $$;
create function app.dc_order_phone(p uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$ select app.dc_pick('order', p, 'order_phone') $$;
insert into app.data_check (key, subject, severity, label, sort) values
  ('shop_agreement', 'shop', 'blocking', 'Print shop agreement not signed', 1),
  ('shop_payout', 'shop', 'blocking', 'No payout account', 2),
  ('shop_payout_name', 'shop', 'warning', 'Bank account in another name', 3),
  ('shop_postal', 'shop', 'warning', 'Postal code not in the province', 4),
  ('shop_phone', 'shop', 'warning', 'Shop phone missing', 5),
  ('shop_capacity', 'shop', 'warning', 'Daily capacity not set', 6),
  ('order_postal', 'order', 'blocking', 'Shipping postal code not in the province', 10),
  ('order_phone', 'order', 'warning', 'No phone for delivery', 11),
  ('customer_phone', 'customer', 'warning', 'Customer phone missing', 20),
  ('customer_name', 'customer', 'warning', 'Customer name missing', 21);

-- the person's own pop-up leaves out a warning staff marked correct (same value)
select pg_temp.patch_fn('app.customer_data_checks(uuid)'::regprocedure,
  $o$and d.until > now() and d.fingerprint = coalesce(x.e ->> 'value', ''))$o$,
  $n$and d.until > now() and d.fingerprint = coalesce(x.e ->> 'value', ''))
     and not exists (select 1 from app.data_check_answer y where y.answer = 'correct' and y.key = x.e ->> 'code' and y.subject_id = case x.kind when 'shop' then me.shop else me.id end
                       and y.fingerprint = md5(coalesce(x.e ->> 'value', '')))$n$);

-- ------------------------------------------------------------------ staff: the list, the record pages, the answers, the reminder
create or replace function app.data_checks_view() returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object(
    'shops', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'checks', app.data_checks('shop', s.id), 'issues', x.i,
        'reminded_at', (select r.sent_at from app.data_check_reminder r where r.subject = 'shop' and r.subject_id = s.id)) order by s.name), '[]'::jsonb)
      from zil.print_shops s cross join lateral (select app.data_issues_of('shop', s.id) i) x where s.status in ('approved', 'active') and not s.is_test and jsonb_array_length(x.i) > 0),
    'orders', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'number', o.number, 'checks', app.data_checks('order', o.id), 'issues', x.i,
        'reminded_at', (select r.sent_at from app.data_check_reminder r where r.subject = 'order' and r.subject_id = o.id)) order by o.created_at desc), '[]'::jsonb)
      from zil.orders o cross join lateral (select app.data_issues_of('order', o.id) i) x where o.status in ('paid', 'in_production') and jsonb_array_length(x.i) > 0),
    'customers', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', coalesce(nullif(btrim(c.name), ''), c.email), 'issues', x.i,
        'reminded_at', (select r.sent_at from app.data_check_reminder r where r.subject = 'customer' and r.subject_id = c.id)) order by c.created_at desc), '[]'::jsonb)
      from zil.customers c cross join lateral (select app.data_issues_of('customer', c.id) i) x
     where c.deleted_at is null and exists (select 1 from zil.orders o where o.customer_id = c.id and o.status in ('paid', 'in_production')) and jsonb_array_length(x.i) > 0)) $$;

create function app.data_check_answer_staff(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare k app.data_check; v_id uuid; v_found boolean;
begin
  select * into k from app.data_check where key = p ->> 'key';
  if k.key is null then raise exception 'That check was not found.' using errcode = 'P0001'; end if;
  begin v_id := (p ->> 'subject_id')::uuid; exception when invalid_text_representation then v_id := null; end;
  v_found := case k.subject when 'shop' then exists (select 1 from zil.print_shops where id = v_id)
                              when 'order' then exists (select 1 from zil.orders where id = v_id)
                              else exists (select 1 from zil.customers where id = v_id) end;
  if v_id is null or not v_found then
    raise exception 'That record was not found.' using errcode = 'P0001'; end if;
  perform app.data_check_answer_do(k.key, v_id, p ->> 'answer', p ->> 'reason', p_staff, coalesce((app.setting('data_checks') ->> 'later_hours')::integer, 24));
  return jsonb_build_object('ok', true);
end $$;

-- A shop: shop_data_check to the shop. An order or a customer: customer_data_check to the customer. Once in 20 hours.
create or replace function app.data_check_remind(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare s zil.print_shops; c zil.customers; v jsonb; v_subject text := coalesce(nullif(p ->> 'subject', ''), 'shop'); v_id uuid := (p ->> 'id')::uuid; v_number text;
begin
  if v_subject = 'shop' then
    select * into s from zil.print_shops where id = v_id;
    if s.id is null then raise exception 'That print shop was not found.' using errcode = 'P0002'; end if;
    v := app.data_check_reminder_ok('shop', s.id, p_staff);
    if app.email_enqueue('shop_data_check', s.email, jsonb_build_object('shop', s.name, 'items', (select jsonb_agg(e ->> 'label') from jsonb_array_elements(v) e)), 'transactional', 'datacheck:' || s.id || ':' || current_date) is null then
      raise exception 'A reminder went out today already.' using errcode = '22023';
    end if;
    delete from zil.data_check_seen d using zil.print_shop_members m where m.shop_id = s.id and d.who = app.nwho('customer', m.email) and d.code like 'shop\_%';
    return jsonb_build_object('ok', true);
  elsif v_subject in ('order', 'customer') then
    if v_subject = 'order' then
      select o.number into v_number from zil.orders o where o.id = v_id;
      select c2.* into c from zil.orders o join zil.customers c2 on c2.id = o.customer_id where o.id = v_id;
    else
      select * into c from zil.customers where id = v_id;
    end if;
    if c.id is null or c.deleted_at is not null then raise exception 'That customer was not found.' using errcode = 'P0002'; end if;
    v := app.data_check_reminder_ok(v_subject, v_id, p_staff);
    perform app.email_enqueue('customer_data_check', c.email, jsonb_build_object('first_name', split_part(coalesce(c.name, ''), ' ', 1), 'number', v_number,
      'items', (select jsonb_agg(e ->> 'label') from jsonb_array_elements(v) e)), 'transactional', 'datacheck:' || v_id || ':' || current_date);
    delete from zil.data_check_seen d where d.who = app.nwho('customer', c.email) and d.code like 'customer\_%';
    return jsonb_build_object('ok', true);
  end if;
  raise exception 'Choose a shop, an order or a customer.' using errcode = '22023';
end $$;

select pg_temp.patch_fn('app.order_detail(uuid)'::regprocedure, $o$'customer_phone', (select phone from zil.customers c where c.id = o.customer_id),$o$,
  $n$'customer_phone', (select phone from zil.customers c where c.id = o.customer_id),
    'data_checks', app.data_issues_of('order', o.id) || app.data_issues_of('customer', o.customer_id), 'customer_id', o.customer_id,$n$);
select pg_temp.patch_fn('app.print_shop_detail(uuid)'::regprocedure, $o$select app.print_shop_json(s) || jsonb_build_object($o$,
  $n$select app.print_shop_json(s) || jsonb_build_object('data_checks', app.data_issues_of('shop', s.id),$n$);
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$when 'staff_do:data_check_remind' then return app.data_check_remind(p, p_staff);$o$,
  $n$when 'staff_do:data_check_remind' then return app.data_check_remind(p, p_staff);
    when 'staff_do:data_check_answer' then return app.data_check_answer_staff(p, p_staff);$n$);

do $$ declare f text; begin
  foreach f in array array['app.dc_issue(text, text, text)', 'app.dc_postal_province(text)', 'app.dc_phone_ok(text)', 'app.dc_same_name(text, text)',
    'app.data_issues_of(text, uuid)', 'app.data_check_unwired()', 'app.data_check_answer_do(text, uuid, text, text, uuid, integer)', 'app.data_check_reminder_ok(text, uuid, uuid)',
    'app.dc_pick(text, uuid, text)', 'app.dc_customer_phone(uuid)', 'app.dc_customer_name(uuid)', 'app.dc_shop_agreement(uuid)', 'app.dc_shop_payout(uuid)', 'app.dc_shop_payout_name(uuid)',
    'app.dc_shop_postal(uuid)', 'app.dc_shop_phone(uuid)', 'app.dc_shop_capacity(uuid)', 'app.dc_order_postal(uuid)', 'app.dc_order_phone(uuid)',
    'app.data_check_answer_staff(jsonb, uuid)', 'app.data_checks_view()', 'app.data_check_remind(jsonb, uuid)'] loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;

update app.schema_marker set version = 85, applied_at = now();
