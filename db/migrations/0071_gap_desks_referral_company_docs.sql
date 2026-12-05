-- 0071 (REQ-068 rows 26 to 28): the staff Invoices desk, the customer referral (invite a friend, paid in Rewards points) and
-- the Company documents desk (Admin), from CarmaCars' invoices desk, referral and company documents, adapted to Zillions.
--   1. Invoices desk: every invoice (an order that is not new), with what is still owed. Reads go through the door.
--   2. Customer referral: each customer has a code (ZF + 8 characters). A friend types it as the discount code at checkout
--      and takes the set amount off a first order (settings key `referral`). When that order is delivered the referrer earns
--      the set points through Rewards. A person cannot refer themselves; a friend with an earlier paid order is refused.
--   3. Company documents: Admin keeps the company's own papers (articles, insurance, lease, agreements) as versions of
--      a file, each with an optional end date. Admins and the team address hear 30, 7 and 0 days before it ends.

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- ---------------------------------------------------------------- 1. invoices desk
-- p: { show: 'owing' | 'paid' | 'all', q: text }
create function app.invoices_desk(p_staff uuid, p jsonb default '{}'::jsonb) returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare v_show text := coalesce(nullif(p ->> 'show', ''), 'all'); v_q text := nullif(btrim(coalesce(p ->> 'q', '')), '');
begin
  if not exists (select 1 from app.staff where id = p_staff and active and role in ('admin', 'finance', 'sales', 'support')) then
    raise exception 'This is for Admin, Finance, Sales and Support.' using errcode = '42501';
  end if;
  if v_show not in ('owing', 'paid', 'all') then v_show := 'all'; end if;
  return jsonb_build_object(
    'owing_count', (select count(*) from zil.orders where status not in ('new', 'cancelled') and total_cents > paid_cents),
    'owing_cents', (select coalesce(sum(total_cents - paid_cents), 0) from zil.orders where status not in ('new', 'cancelled') and total_cents > paid_cents),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'number', r.number, 'name', r.customer_name, 'email', r.email, 'status', r.status,
        'date', r.d, 'total_cents', r.total_cents, 'paid_cents', r.paid_cents, 'refunded_cents', r.refunded_cents,
        'balance_cents', case when r.status = 'cancelled' then 0 else greatest(r.total_cents - r.paid_cents, 0) end) order by r.d desc, r.id desc)
      from (select o.*, coalesce(o.paid_at, o.created_at) d, c.email from zil.orders o join zil.customers c on c.id = o.customer_id
            where o.status <> 'new'
              and (v_show = 'all' or (v_show = 'owing' and o.status <> 'cancelled' and o.total_cents > o.paid_cents) or (v_show = 'paid' and o.paid_cents >= o.total_cents))
              and (v_q is null or o.number ilike '%' || v_q || '%' or o.customer_name ilike '%' || v_q || '%' or c.email ilike '%' || v_q || '%')
            order by coalesce(o.paid_at, o.created_at) desc, o.id desc limit 200) r), '[]'::jsonb));
end $$;

-- ---------------------------------------------------------------- 2. customer referral
insert into zil.settings (key, value, label) values
  -- your defaults, confirm
  ('referral', jsonb_build_object('enabled', true, 'friend_cents', 1000, 'min_subtotal_cents', 5000, 'points', 500),
   'Customer referral: on or off, what a friend takes off a first order (cents), the smallest order for it, and the Rewards points the person who invited them earns when that order is delivered');

create table zil.customer_referral_codes (
  customer_id uuid primary key references zil.customers (id) on delete cascade,
  code        text not null unique check (code ~ '^ZF[A-Z0-9]{8}$'),
  created_at  timestamptz not null default now()
);
create table zil.customer_referrals (
  id          uuid primary key default gen_random_uuid(),
  referrer_id uuid not null references zil.customers (id) on delete cascade,
  friend_id   uuid not null references zil.customers (id) on delete cascade,
  order_id    uuid not null unique references zil.orders (id) on delete cascade,
  points      integer check (points is null or points > 0),
  rewarded_at timestamptz,
  created_at  timestamptz not null default now(),
  check (referrer_id <> friend_id)
);
create index customer_referrals_referrer on zil.customer_referrals (referrer_id, created_at desc);
create index customer_referrals_friend on zil.customer_referrals (friend_id);
do $$
declare t text;
begin
  foreach t in array array['customer_referral_codes', 'customer_referrals'] loop
    execute format('alter table zil.%I enable row level security', t);
    execute format('revoke all on zil.%I from public, anon, authenticated, service_role', t);
    execute format('create policy %I on zil.%I for all to service_role using (false)', t || '_none', t);
  end loop;
end $$;

create function app.referral_on() returns boolean
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce((app.setting('referral') ->> 'enabled')::boolean, false) and app.rewards_on() $$;

-- the customer's own code, made on the first ask
create function app.customer_referral(p_customer uuid) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_code text; cfg jsonb := coalesce(app.setting('referral'), '{}'::jsonb);
begin
  select code into v_code from zil.customer_referral_codes where customer_id = p_customer;
  if v_code is null then
    loop
      v_code := 'ZF' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
      begin
        insert into zil.customer_referral_codes (customer_id, code) values (p_customer, v_code);
        exit;
      exception when unique_violation then
        select code into v_code from zil.customer_referral_codes where customer_id = p_customer;
        exit when v_code is not null;
      end;
    end loop;
  end if;
  return jsonb_build_object('on', app.referral_on(), 'code', v_code, 'friend_cents', coalesce((cfg ->> 'friend_cents')::bigint, 1000),
    'min_subtotal_cents', coalesce((cfg ->> 'min_subtotal_cents')::bigint, 5000), 'points', coalesce((cfg ->> 'points')::integer, 500),
    'invited', (select count(*) from zil.customer_referrals where referrer_id = p_customer),
    'earned_points', (select coalesce(sum(points), 0) from zil.customer_referrals where referrer_id = p_customer and rewarded_at is not null),
    'waiting', (select count(*) from zil.customer_referrals where referrer_id = p_customer and rewarded_at is null));
end $$;

-- A referral code is a discount code at checkout: the friend takes the set amount off a first order. The checks run
-- again with the email when the order is made (order_create passes it).
select pg_temp.patch_fn('app.promo_check(text, bigint, text)'::regprocedure, $o$  select * into c from zil.promo_codes where code = upper(trim(p_code));$o$,
  $n$  if upper(trim(p_code)) ~ '^ZF[A-Z0-9]{8}$' and exists (select 1 from zil.customer_referral_codes where code = upper(trim(p_code))) then
    declare cfg jsonb := coalesce(app.setting('referral'), '{}'::jsonb); v_ref zil.customers; v_min bigint := coalesce((cfg ->> 'min_subtotal_cents')::bigint, 5000);
    begin
      if not app.referral_on() then return jsonb_build_object('ok', false, 'message', 'Friend codes are paused right now.'); end if;
      select cu.* into v_ref from zil.customer_referral_codes rc join zil.customers cu on cu.id = rc.customer_id where rc.code = upper(trim(p_code)) and cu.deleted_at is null;
      if v_ref.id is null then return jsonb_build_object('ok', false, 'message', 'That code is not valid.'); end if;
      if nullif(btrim(coalesce(p_email, '')), '') is not null then
        if lower(btrim(p_email)) = v_ref.email then return jsonb_build_object('ok', false, 'message', 'You cannot use your own friend code. Share it with someone new.'); end if;
        if exists (select 1 from zil.orders o join zil.customers cc on cc.id = o.customer_id where cc.email = lower(btrim(p_email)) and o.status not in ('new', 'cancelled')) then
          return jsonb_build_object('ok', false, 'message', 'Friend codes are for a first order. Your Rewards points work on the next one.');
        end if;
      end if;
      if p_subtotal_cents < v_min then return jsonb_build_object('ok', false, 'message', 'That code needs an order of ' || app.money(v_min) || ' or more.'); end if;
      return jsonb_build_object('ok', true, 'code', upper(trim(p_code)), 'discount_cents', least(coalesce((cfg ->> 'friend_cents')::bigint, 1000), p_subtotal_cents));
    end;
  end if;
  select * into c from zil.promo_codes where code = upper(trim(p_code));$n$);

-- the order that used it is the proof: a friend code is never "used up", each friend gets one first order
select pg_temp.patch_fn('app.promo_use(text, uuid)'::regprocedure, $o$  update zil.promo_codes set used_at = now(), used_order_id = p_order where code = upper(trim(p_code)) and used_at is null$o$,
  $n$  insert into zil.customer_referrals (referrer_id, friend_id, order_id)
  select rc.customer_id, o.customer_id, o.id from zil.customer_referral_codes rc, zil.orders o
   where rc.code = upper(trim(p_code)) and o.id = p_order and rc.customer_id <> o.customer_id
  on conflict (order_id) do nothing;
  update zil.promo_codes set used_at = now(), used_order_id = p_order where code = upper(trim(p_code)) and used_at is null$n$);

-- the referrer is paid in Rewards points when the friend's order is delivered
create function app.referral_on_order() returns trigger
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare r zil.customer_referrals; c zil.customers; v_pts integer := coalesce((app.setting('referral') ->> 'points')::integer, 500);
begin
  if new.status <> 'delivered' or old.status = 'delivered' or not app.referral_on() then return new; end if;
  select * into r from zil.customer_referrals where order_id = new.id and rewarded_at is null;
  if r.id is null then return new; end if;
  select * into c from zil.customers where id = r.referrer_id and deleted_at is null;
  if c.id is null or v_pts <= 0 then return new; end if;
  if app.rewards_award(r.referrer_id, v_pts, 'A friend you invited got their first order', 'referral:' || r.order_id, new.id) > 0 then
    update zil.customer_referrals set points = v_pts, rewarded_at = now() where id = r.id;
    perform app.email_enqueue('customer_rewards_referral', c.email, jsonb_build_object('name', coalesce(c.name, ''), 'points', v_pts, 'balance', app.rewards_balance(r.referrer_id)),
      'transactional', 'rwref:' || r.order_id);
  end if;
  return new;
end $$;
create trigger orders_referral after update of status on zil.orders for each row execute function app.referral_on_order();

insert into zil.notice_kind (template, urgent, topic, title, body, link, text_body) values
  ('customer_rewards_referral', false, 'account', 'Your friend ordered: {points} points added', 'A friend you invited got their first order. You have {balance} points to use.', '/account/rewards', null);

-- ---------------------------------------------------------------- 3. company documents (Admin)
create table zil.company_documents (
  id              uuid primary key default gen_random_uuid(),
  kind            text not null check (kind in ('articles', 'insurance', 'lease', 'agreement', 'licence', 'tax', 'other')),
  title           text not null check (length(btrim(title)) between 3 and 120),
  notes           text check (notes is null or length(notes) <= 2000),
  expires_on      date,
  current_version integer not null default 0 check (current_version >= 0),
  archived_at     timestamptz,
  created_by      uuid references app.staff (id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index company_documents_kind on zil.company_documents (kind, title);
create index company_documents_expiry on zil.company_documents (expires_on) where archived_at is null and expires_on is not null;
create index company_documents_created_by on zil.company_documents (created_by);
create table zil.company_document_versions (
  id          uuid primary key default gen_random_uuid(),
  document_id uuid not null references zil.company_documents (id) on delete cascade,
  version     integer not null check (version >= 1),
  file_key    text not null check (file_key ~ '^company-documents/[0-9]{4}/[0-9]{2}/[0-9a-f-]{36}\.(pdf|png|jpg)$'),
  content_type text not null check (content_type in ('application/pdf', 'image/png', 'image/jpeg')),
  size_bytes  integer not null check (size_bytes between 1 and 20971520),
  sha256      text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  note        text check (note is null or length(note) <= 500),
  uploaded_by uuid references app.staff (id) on delete set null,
  created_at  timestamptz not null default now(),
  unique (document_id, version)
);
create index company_document_versions_by on zil.company_document_versions (uploaded_by);
do $$
declare t text;
begin
  foreach t in array array['company_documents', 'company_document_versions'] loop
    execute format('alter table zil.%I enable row level security', t);
    execute format('revoke all on zil.%I from public, anon, authenticated, service_role', t);
    execute format('create policy %I on zil.%I for all to service_role using (false)', t || '_none', t);
  end loop;
end $$;

create function app.company_documents_desk(p_staff uuid) returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
begin
  if not exists (select 1 from app.staff where id = p_staff and active and role = 'admin') then raise exception 'Company documents are for Admins.' using errcode = '42501'; end if;
  return jsonb_build_object('rows', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'kind', d.kind, 'title', d.title, 'notes', d.notes, 'expires_on', d.expires_on,
      'archived', d.archived_at is not null, 'version', d.current_version,
      'days_left', case when d.expires_on is null then null else d.expires_on - (now() at time zone 'America/Toronto')::date end,
      'current', (select jsonb_build_object('id', v.id, 'size_bytes', v.size_bytes, 'content_type', v.content_type, 'created_at', v.created_at, 'note', v.note) from zil.company_document_versions v where v.document_id = d.id and v.version = d.current_version),
      'history', (select coalesce(jsonb_agg(jsonb_build_object('id', h.id, 'version', h.version, 'created_at', h.created_at, 'note', h.note, 'size_bytes', h.size_bytes) order by h.version desc), '[]'::jsonb)
                   from zil.company_document_versions h where h.document_id = d.id))
    order by d.archived_at is not null, d.expires_on nulls last, d.title) from zil.company_documents d), '[]'::jsonb));
end $$;

-- the title, kind, notes and end date (a new one when p.id is empty)
create function app.company_document_save(p_staff uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_id uuid := nullif(p ->> 'id', '')::uuid; v_exp date;
begin
  if not exists (select 1 from app.staff where id = p_staff and active and role = 'admin') then raise exception 'Company documents are for Admins.' using errcode = '42501'; end if;
  v_exp := nullif(btrim(coalesce(p ->> 'expires_on', '')), '')::date;
  if v_id is null then
    insert into zil.company_documents (kind, title, notes, expires_on, created_by)
    values (coalesce(p ->> 'kind', 'other'), btrim(coalesce(p ->> 'title', '')), nullif(btrim(coalesce(p ->> 'notes', '')), ''), v_exp, p_staff) returning id into v_id;
  else
    update zil.company_documents set kind = coalesce(p ->> 'kind', kind), title = btrim(coalesce(p ->> 'title', title)), notes = nullif(btrim(coalesce(p ->> 'notes', '')), ''),
      expires_on = v_exp, updated_at = now(), archived_at = case when (p ->> 'archived') = 'true' then coalesce(archived_at, now()) when (p ->> 'archived') = 'false' then null else archived_at end where id = v_id;
    if not found then raise exception 'That document does not exist.' using errcode = '22023'; end if;
  end if;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'company_document.save', v_id::text, jsonb_build_object('kind', p ->> 'kind'));
  perform app.live_bump(array['company_documents']);
  return jsonb_build_object('ok', true, 'id', v_id);
exception when check_violation or invalid_datetime_format or datetime_field_overflow then
  raise exception 'Check the title (3 to 120 characters), the kind and the end date (like 2027-06-30).' using errcode = '22023';
end $$;

-- the server stored the file and says so: this is its new current version
create function app.company_document_file_add(p_staff uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare d zil.company_documents; v_n integer;
begin
  if not exists (select 1 from app.staff where id = p_staff and active and role = 'admin') then raise exception 'Company documents are for Admins.' using errcode = '42501'; end if;
  select * into d from zil.company_documents where id = (p ->> 'document')::uuid for update;
  if d.id is null then raise exception 'That document does not exist.' using errcode = '22023'; end if;
  v_n := d.current_version + 1;
  insert into zil.company_document_versions (document_id, version, file_key, content_type, size_bytes, sha256, note, uploaded_by)
  values (d.id, v_n, p ->> 'key', p ->> 'content_type', (p ->> 'size')::integer, p ->> 'sha256', nullif(btrim(coalesce(p ->> 'note', '')), ''), p_staff);
  update zil.company_documents set current_version = v_n where id = d.id;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'company_document.version', d.id::text, jsonb_build_object('version', v_n));
  perform app.live_bump(array['company_documents']);
  return jsonb_build_object('ok', true, 'version', v_n);
end $$;

-- the stored key of one version, for the Admin download
create function app.company_document_file(p_staff uuid, p jsonb) returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare v zil.company_document_versions; d zil.company_documents;
begin
  if not exists (select 1 from app.staff where id = p_staff and active and role = 'admin') then raise exception 'Company documents are for Admins.' using errcode = '42501'; end if;
  select * into v from zil.company_document_versions where id = (p ->> 'id')::uuid;
  if v.id is null then raise exception 'That file does not exist.' using errcode = '22023'; end if;
  select * into d from zil.company_documents where id = v.document_id;
  return jsonb_build_object('key', v.file_key, 'content_type', v.content_type, 'title', d.title, 'version', v.version);
end $$;

-- daily: 30, 7 and 0 days before a document ends, and once when it has ended
create function app.company_documents_job() returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare d record; v_n integer := 0; v_today date := (now() at time zone 'America/Toronto')::date; v_days integer;
begin
  for d in select id, title, kind, expires_on from zil.company_documents where archived_at is null and expires_on is not null and expires_on - v_today in (30, 7, 0) loop
    v_days := d.expires_on - v_today;
    perform app.email_staff('staff_company_document_due', jsonb_build_object('title', d.title, 'on', to_char(d.expires_on, 'FMMonth FMDD, YYYY'), 'days', v_days), 'cdoc:' || d.id || ':' || v_days);
    insert into app.alert (staff_id, code, tier, title, body, url, grp)
    select st.id, 'company_document_due', case when v_days <= 7 then 'urgent' else 'normal' end,
           case when v_days = 0 then d.title || ' ends today' else d.title || ' ends in ' || v_days || ' days' end,
           'Replace it with a new version on Company documents.', '/admin/company-documents', 'company_documents'
      from app.staff st where st.active and st.role = 'admin';
    v_n := v_n + 1;
  end loop;
  return jsonb_build_object('due', v_n);
end $$;

-- ---------------------------------------------------------------- the door and grants
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    else raise exception 'That action is not available.'$o$,
  $n$    when 'staff_read:invoices' then return app.invoices_desk(p_staff, p);
    when 'admin_read:company_documents' then return app.company_documents_desk(p_staff);
    when 'admin_read:company_document_file' then return app.company_document_file(p_staff, p);
    when 'admin_do:company_document_save' then return app.company_document_save(p_staff, p);
    when 'admin_do:company_document_file_add' then return app.company_document_file_add(p_staff, p);
    else raise exception 'That action is not available.'$n$);

do $$
declare f text;
begin
  for f in select p.oid::regprocedure::text from pg_proc p where p.pronamespace = 'app'::regnamespace
           and p.proname in ('invoices_desk', 'referral_on', 'customer_referral', 'referral_on_order', 'company_documents_desk', 'company_document_save', 'company_document_file_add', 'company_document_file', 'company_documents_job') loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
revoke execute on function app.referral_on_order() from service_role;

update app.schema_marker set version = 71, applied_at = now();
