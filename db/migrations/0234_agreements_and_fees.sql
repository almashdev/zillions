-- 0234 The text of an agreement is edited by an Admin, and a change of terms or fees is told before it counts.
--   * an Admin edits an agreement as a draft: the text is kept as typed, each field must be in it, and the draft that was seen is the one that is
--     published, as a new version. A signed document keeps its own version for good
--   * a new print shop agreement asks each shop that signed one to sign again by a day at least fulfilment.notice_days ahead. It is reminded, then
--     Production calls. The signed one holds until then, and no job stops by itself
--   * a platform fee or the days to a payout change on a day, told to each shop in advance. A higher fee or a longer wait needs the notice days. A
--     job keeps the fee of the day it was routed, and a shop keeps the days in the agreement it signed until it signs a new one
-- locks-ok: one new column without a rewrite on a table of a few rows, and one row of the settings.
-- Nothing goes out when this runs. Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzz_agreements.sql
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- ---- the agreements an Admin edits, and the fields each one carries ---------------------------------------------------------------------
create table app.agreement_kind (
  kind   text primary key,
  about  text not null,
  sort   integer not null default 0,
  fields jsonb not null check (jsonb_typeof(fields) = 'array')
);
alter table app.agreement_kind enable row level security;
revoke all on app.agreement_kind from public, anon, authenticated;
insert into app.agreement_kind (kind, about, sort, fields) values
  ('print_shop_agreement', 'Each print shop signs this before its first job.', 1, '[{"name":"shop_name","label":"Name of the shop","sample":"Maple Example Press"},{"name":"shop_city","label":"City of the shop","sample":"Ottawa"},{"name":"signer_name","label":"Who signs","sample":"Pria Example"},{"name":"rates","label":"Its rates","sample":"Screen printing $3.50 a piece; Embroidery $6.00 a piece plus $40.00 setup"},{"name":"payout_hold_days","label":"Days to a payout","sample":"7"}]'),
  ('artwork_approval', 'A customer signs this to approve a proof.', 2, '[{"name":"order_number","label":"Order number","sample":"Z-10001"},{"name":"customer_name","label":"Name of the customer","sample":"Sam Example"},{"name":"items","label":"What is printed","sample":"24 x Essential T-Shirt, Black, screen print"},{"name":"proof_version","label":"Number of the proof","sample":"2"},{"name":"proof_sha256","label":"Fingerprint of the file","sample":"4f0c0a11 (64 letters and digits)"}]'),
  ('investment_agreement', 'An investor signs this before an investment starts.', 3, '[{"name":"number","label":"Number of the investment","sample":"INV-1001"},{"name":"investor_name","label":"Name of the investor","sample":"Ida Example"},{"name":"amount","label":"Amount","sample":"$1,000.00"},{"name":"yearly_pct","label":"Return a year, in percent","sample":"8"},{"name":"payment_day","label":"Day of the month it is paid","sample":"1"},{"name":"lockup_months","label":"Months it stays in","sample":"12"},{"name":"reinvest","label":"What happens to the return","sample":"paid out each month"}]');

create table app.agreement_draft (
  kind     text primary key references app.agreement_kind (kind) on delete cascade,
  title    text not null check (length(btrim(title)) between 3 and 160),
  body     text not null check (length(body) between 1 and 60000),
  summary  text not null default '' check (length(summary) <= 600),
  sign_by  date,
  saved_by uuid references app.staff (id) on delete set null,
  saved_at timestamptz not null default now()
);
create index agreement_draft_saved_by on app.agreement_draft (saved_by);
alter table app.agreement_draft enable row level security;
revoke all on app.agreement_draft from public, anon, authenticated;
alter table app.agreement_version add column summary text check (length(summary) <= 600);

-- The seal of a draft: what an Admin saw is what goes out.
create function app.agreement_seal(d app.agreement_draft) returns text
language sql immutable security definer set search_path = pg_catalog, pg_temp as $$
  select app.sha256_hex(jsonb_build_array(d.title, d.body, d.summary, d.sign_by)::text) $$;

-- What is wrong with the fields in a text, in one sentence; null when each is there and each is known.
create function app.agreement_fields_wrong(p_kind text, p_body text) returns text
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  with want as (select f ->> 'name' as n, f ->> 'label' as l from app.agreement_kind k, jsonb_array_elements(k.fields) f where k.kind = p_kind),
  have as (select distinct lower(m[1]) as n, m[1] as raw from regexp_matches(p_body, '\{\{\s*([A-Za-z][A-Za-z0-9_]*)\s*\}\}', 'g') m),
  rest as (select regexp_replace(p_body, '\{\{\s*[A-Za-z][A-Za-z0-9_]*\s*\}\}', '', 'g') as t)
  select nullif(concat_ws(' ',
    (select 'Put this back in the text: ' || string_agg('{{' || n || '}} (' || l || ')', ', ' order by n) || '.' from want where n not in (select raw from have)),
    (select 'This is no field of this agreement: ' || string_agg('{{' || raw || '}}', ', ' order by raw) || '.' from have where raw not in (select n from want)),
    (select 'A field is not closed: write it as {{name}}.' from rest where t ~ '\{\{|\}\}')), '') $$;

-- ---- shops asked to sign again -----------------------------------------------------------------------------------------------------------
create table zil.shop_resign (
  id                   uuid primary key default gen_random_uuid(),
  shop_id              uuid not null references zil.print_shops (id) on delete cascade,
  agreement_version_id uuid not null references app.agreement_version (id),
  why                  text not null check (length(why) between 3 and 600),
  sign_by              date not null,
  asked_at             timestamptz not null default now(),
  reminders            integer not null default 0,
  reminded_on          date,
  signed_at            timestamptz,
  closed_at            timestamptz
);
create unique index shop_resign_open on zil.shop_resign (shop_id) where closed_at is null;
create index shop_resign_shop on zil.shop_resign (shop_id, asked_at desc);
create index shop_resign_version on zil.shop_resign (agreement_version_id);
alter table zil.shop_resign enable row level security;
revoke all on zil.shop_resign from public, anon, authenticated;
update zil.settings set value = value || '{"notice_days": 14}' where key = 'fulfilment';

create function app.shop_notice_days() returns integer
language sql stable security definer set search_path = pg_catalog, pg_temp as $$ select greatest(coalesce((app.fulfil_setting('notice_days') #>> '{}')::integer, 14), 1) $$;

create function app.shop_resign_mail(p_id uuid, p_remind boolean) returns void
language sql security definer set search_path = pg_catalog, pg_temp as $$
  select app.email_enqueue('shop_agreement_new', s.email, jsonb_build_object('shop_name', s.name, 'first_name', split_part(coalesce(s.contact_name, ''), ' ', 1), 'summary', r.why, 'sign_by', to_char(r.sign_by, 'FMMonth FMDD, YYYY'),
      'remind', p_remind, 'late', app.today() > r.sign_by), 'transactional', 'shop_agreement_new:' || r.id || ':' || r.reminders)
    from zil.shop_resign r join zil.print_shops s on s.id = r.shop_id where r.id = p_id $$;

-- asks one shop; a newer ask takes the place of an open one
create function app.shop_resign_ask(p_shop uuid, p_version uuid, p_why text, p_sign_by date) returns uuid
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v uuid;
begin
  update zil.shop_resign set closed_at = now() where shop_id = p_shop and closed_at is null;
  update app.todo set done_at = now() where source = 'shop_resign:' || p_shop and done_at is null;
  insert into zil.shop_resign (shop_id, agreement_version_id, why, sign_by) values (p_shop, p_version, p_why, p_sign_by) returning id into v;
  perform app.shop_resign_mail(v, false);
  return v;
end $$;

-- each day: a week before, the day before, then once a week, three in all after the day. Then Production calls; the signed agreement still holds.
create function app.shop_resign_tick(p_today date default null) returns integer
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare r record; v integer := 0; d date := coalesce(p_today, app.today());
begin
  update zil.shop_resign x set closed_at = now() from zil.print_shops s where s.id = x.shop_id and s.status in ('ended', 'declined') and x.closed_at is null;
  for r in select x.*, s.name, s.is_test from zil.shop_resign x join zil.print_shops s on s.id = x.shop_id where x.closed_at is null for update of x loop
    if r.reminded_on is distinct from d and (d in (r.sign_by - 7, r.sign_by - 1) and (r.asked_at at time zone 'America/Toronto')::date < d
        or (d > r.sign_by and (d - r.sign_by) % 7 = 1 and d - r.sign_by <= 15)) then
      update zil.shop_resign set reminders = reminders + 1, reminded_on = d where id = r.id;
      perform app.shop_resign_mail(r.id, true); v := v + 1;
    end if;
    if d > r.sign_by and not r.is_test and not exists (select 1 from app.todo where source = 'shop_resign:' || r.shop_id and (done_at is null or (done_at at time zone 'America/Toronto')::date > d - 7)) then
      insert into app.todo (title, priority, source, kind, role, detail, url, object_id, due)
      values ('Call ' || r.name || ': the new agreement is not signed', 2, 'shop_resign:' || r.shop_id, 'task', 'production',
        'It was due ' || to_char(r.sign_by, 'FMMonth FMDD') || '. The agreement they signed before still holds, and their jobs go on. This closes when they sign.', '/staff/print-shops/' || r.shop_id || '#agreement', r.shop_id::text, d);
    end if;
  end loop;
  update app.todo t set done_at = now() where t.done_at is null and t.source like 'shop_resign:%' and not exists (select 1 from zil.shop_resign x where x.closed_at is null and x.shop_id::text = t.object_id);
  return v;
end $$;

-- a shop signs: what it was asked to sign again is done when it is that version
select pg_temp.patch_fn('app.shop_agreement_signed()'::regprocedure, $o$  if s.status = 'approved' and$o$,
  $n$  update zil.shop_resign set signed_at = now(), closed_at = now() where shop_id = s.id and closed_at is null and agreement_version_id = new.agreement_version_id;
  if found then update app.todo set done_at = now() where source = 'shop_resign:' || s.id and done_at is null; end if;
  if s.status = 'approved' and$n$);

-- the agreement of a shop as it stands: what it signed, and what waits
create function app.shop_agreement_state(p_shop uuid) returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object(
    'signed', (select jsonb_build_object('at', q.closed_at, 'version', v.version, 'name', q.signer_name, 'document_id', q.document_id, 'hold_days', q.fields ->> 'payout_hold_days')
                 from app.sign_request q join app.agreement_version v on v.id = q.agreement_version_id where q.subject = 'print_shop:' || p_shop and q.status = 'signed' order by q.closed_at desc limit 1),
    'waiting', (select jsonb_build_object('why', r.why, 'sign_by', r.sign_by, 'asked_at', r.asked_at, 'reminders', r.reminders, 'late', app.today() > r.sign_by, 'version', v.version)
                  from zil.shop_resign r join app.agreement_version v on v.id = r.agreement_version_id where r.shop_id = p_shop and r.closed_at is null)) $$;

-- ---- an Admin edits, sees and publishes ----------------------------------------------------------------------------------------------------
create function app.agreement_shops() returns setof zil.print_shops
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select s.* from zil.print_shops s where s.status in ('approved', 'active', 'paused') and s.agreement_signed_at is not null order by s.name $$;

create function app.agreements_view() returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('kind', k.kind, 'about', k.about, 'title', v.title, 'version', v.version, 'published_at', v.published_at, 'draft', exists (select 1 from app.agreement_draft d where d.kind = k.kind),
      'waiting', case when k.kind = 'print_shop_agreement' then (select count(*) from zil.shop_resign r where r.closed_at is null) end) order by k.sort), '[]'::jsonb)
    from app.agreement_kind k join lateral (select * from app.agreement_version x where x.kind = k.kind order by x.version desc limit 1) v on true $$;

create function app.agreement_page(p_kind text) returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('kind', k.kind, 'about', k.about, 'fields', k.fields, 'notice_days', app.shop_notice_days(), 'first_day', app.today() + app.shop_notice_days(),
    'shops', case when k.kind = 'print_shop_agreement' then (select coalesce(jsonb_agg(s.name), '[]'::jsonb) from app.agreement_shops() s) end,
    'waiting', case when k.kind = 'print_shop_agreement' then (select coalesce(jsonb_agg(jsonb_build_object('shop_id', s.id, 'name', s.name, 'sign_by', r.sign_by, 'late', app.today() > r.sign_by) order by r.sign_by, s.name), '[]'::jsonb) from zil.shop_resign r join zil.print_shops s on s.id = r.shop_id where r.closed_at is null) end,
    'draft', (select jsonb_build_object('title', d.title, 'body', d.body, 'summary', d.summary, 'sign_by', d.sign_by, 'saved_at', d.saved_at, 'saved_by', (select name from app.staff where id = d.saved_by), 'seal', app.agreement_seal(d)) from app.agreement_draft d where d.kind = k.kind),
    'versions', (select jsonb_agg(jsonb_build_object('version', v.version, 'title', v.title, 'body', v.body, 'summary', v.summary, 'published_at', v.published_at, 'published_by', (select name from app.staff where id = v.published_by),
        'signed', (select count(*) from app.sign_request q where q.agreement_version_id = v.id and q.status = 'signed')) order by v.version desc) from app.agreement_version v where v.kind = k.kind))
  from app.agreement_kind k where k.kind = p_kind $$;

create function app.agreement_act(p jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare k app.agreement_kind; d app.agreement_draft; cur app.agreement_version; v_body text; v_wrong text; r jsonb; s zil.print_shops; n integer := 0; v_by date;
begin
  select * into k from app.agreement_kind where kind = p ->> 'kind';
  if not found then raise exception 'There is no such agreement.' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended('app.agreement:' || k.kind, 0));
  select * into cur from app.agreement_version where kind = k.kind order by version desc limit 1;
  if p ->> 'do' = 'save' then
    -- a browser sends each line end as two characters; the text is otherwise kept as it was typed
    v_body := replace(coalesce(p ->> 'body', ''), E'\r\n', E'\n');
    if length(btrim(coalesce(p ->> 'title', ''))) not between 3 and 160 then raise exception 'Give the agreement a title of 3 to 160 letters.' using errcode = '22023'; end if;
    if btrim(v_body, E' \n\t') = '' then raise exception 'The agreement has no text.' using errcode = '22023'; end if;
    if length(v_body) > 60000 then raise exception 'The text is longer than 60,000 letters.' using errcode = '22023'; end if;
    if length(coalesce(p ->> 'summary', '')) > 600 then raise exception 'Say what changed in 600 letters or fewer.' using errcode = '22023'; end if;
    insert into app.agreement_draft (kind, title, body, summary, sign_by, saved_by) values (k.kind, btrim(p ->> 'title'), v_body, btrim(coalesce(p ->> 'summary', '')), nullif(p ->> 'sign_by', '')::date, p_staff)
      on conflict (kind) do update set title = excluded.title, body = excluded.body, summary = excluded.summary, sign_by = excluded.sign_by, saved_by = excluded.saved_by, saved_at = now() returning * into d;
    v_wrong := app.agreement_fields_wrong(k.kind, d.body);
    return jsonb_build_object('ok', true, 'message', coalesce('Saved as a draft. Before you publish: ' || v_wrong, 'Saved as a draft. Read it below, then publish it.'));
  end if;
  select * into d from app.agreement_draft where kind = k.kind;
  if not found then raise exception 'There is no draft. Save one first.' using errcode = '22023'; end if;
  if p ->> 'do' = 'discard' then
    delete from app.agreement_draft where kind = k.kind;
    return jsonb_build_object('ok', true, 'message', 'The draft is gone. The published text did not change.');
  end if;
  if p ->> 'do' is distinct from 'publish' then raise exception 'That action is not available.' using errcode = '22023'; end if;
  if p ->> 'seal' is distinct from app.agreement_seal(d) then raise exception 'The draft changed after you opened this page. Read it again, then publish.' using errcode = '22023'; end if;
  v_wrong := app.agreement_fields_wrong(k.kind, d.body);
  if v_wrong is not null then raise exception '%', v_wrong using errcode = '22023'; end if;
  if cur.body = d.body and cur.title = d.title then raise exception 'The text is the same as the published one.' using errcode = '22023'; end if;
  if k.kind = 'print_shop_agreement' then
    if length(d.summary) < 10 then raise exception 'Say what changed, in a sentence or two. Each shop reads it.' using errcode = '22023'; end if;
    v_by := coalesce(d.sign_by, app.today() + app.shop_notice_days());
    if v_by < app.today() + app.shop_notice_days() then raise exception 'Shops get at least % days. Pick % or later.', app.shop_notice_days(), to_char(app.today() + app.shop_notice_days(), 'FMMonth FMDD, YYYY') using errcode = '22023'; end if;
    if v_by > app.today() + 365 then raise exception 'Pick a day within a year.' using errcode = '22023'; end if;
  end if;
  r := app.agreement_publish(p_staff, jsonb_build_object('kind', k.kind, 'title', d.title, 'body', d.body, 'summary', d.summary));
  select * into cur from app.agreement_version where id = (r ->> 'id')::uuid;
  delete from app.agreement_draft where kind = k.kind;
  if k.kind = 'print_shop_agreement' then
    -- a link to the old text closes: the shop opens the new one from its portal
    update app.sign_request q set status = 'void', closed_at = now(), closed_reason = 'a new version' from app.agreement_version v where v.id = q.agreement_version_id and v.kind = k.kind and q.status = 'open';
    for s in select * from app.agreement_shops() loop perform app.shop_resign_ask(s.id, cur.id, d.summary, v_by); n := n + 1; end loop;
  end if;
  perform app.live_bump(array['fulfilment', 'agreements']);
  return jsonb_build_object('ok', true, 'version', cur.version, 'shops', n, 'message', 'Published as version ' || cur.version || '.' || case when k.kind <> 'print_shop_agreement' then ' The next one sent uses it. What is signed stays as it is.'
    when n = 0 then ' No shop has signed one yet, so nobody was asked.' else ' ' || n || case when n = 1 then ' shop is' else ' shops are' end || ' asked to sign by ' || to_char(v_by, 'FMMonth FMDD') || '.' end);
end $$;
select pg_temp.patch_fn('app.agreement_publish(uuid, jsonb)'::regprocedure, 'body_sha256, published_by)', 'body_sha256, summary, published_by)');
select pg_temp.patch_fn('app.agreement_publish(uuid, jsonb)'::regprocedure, 'v_sha, p_staff)', 'v_sha, nullif(p ->> ''summary'', ''''), p_staff)');

-- ---- fees that change on a day -----------------------------------------------------------------------------------------------------------
create table zil.shop_fee_change (
  id           uuid primary key default gen_random_uuid(),
  what         text not null check (what in ('platform_fee', 'payout_days')),
  store_id     uuid references zil.tenants (id) on delete cascade,   -- null: each store on the standard fee, and new ones
  was          numeric not null,
  value        numeric not null check (value >= 0),
  starts_on    date not null,
  note         text not null default '' check (length(note) <= 400),
  applied_to   uuid[] not null default '{}',   -- the stores whose fee it changed on its day
  told         uuid[] not null default '{}',   -- the stores (or, for the days to a payout, the shops) that were told
  planned_by   uuid references app.staff (id) on delete set null,
  created_at   timestamptz not null default now(),
  applied_at   timestamptz,
  cancelled_at timestamptz,
  check (what = 'platform_fee' or store_id is null),
  check (applied_at is null or cancelled_at is null)
);
create unique index shop_fee_change_open on zil.shop_fee_change (what, coalesce(store_id, '00000000-0000-0000-0000-000000000000')) where applied_at is null and cancelled_at is null;
create index shop_fee_change_store on zil.shop_fee_change (store_id);
create index shop_fee_change_planned_by on zil.shop_fee_change (planned_by);
alter table zil.shop_fee_change enable row level security;
revoke all on zil.shop_fee_change from public, anon, authenticated;

create function app.shop_fee_words(p_what text, p numeric) returns text
language sql immutable set search_path = pg_catalog, pg_temp as $$
  select case p_what when 'platform_fee' then trim_scale(p)::text || '%' else trim_scale(p)::text || case when p = 1 then ' day' else ' days' end end $$;

-- who a change is about: the stores on the old fee, without those that have a change of their own, or each shop that takes jobs
create function app.shop_fee_who(c zil.shop_fee_change) returns table (id uuid, name text, email text, shop_name text)
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select t.id, t.name, coalesce(s.email, t.contact_email), coalesce(s.name, t.name) from zil.tenants t left join zil.print_shops s on s.id = t.print_shop_id
   where c.what = 'platform_fee' and not t.is_zillions and t.platform_fee_pct = c.was and (s.id is null or s.status in ('approved', 'active', 'paused')) and (t.id = c.store_id or c.store_id is null and not exists (select 1 from zil.shop_fee_change x where x.store_id = t.id and x.applied_at is null and x.cancelled_at is null))
  union all
  select s.id, s.name, s.email, s.name from app.agreement_shops() s where c.what = 'payout_days' $$;

create function app.shop_fee_tell(p_id uuid, p_off boolean default false) returns integer
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare c zil.shop_fee_change; w record; n integer := 0;
begin
  select * into c from zil.shop_fee_change where id = p_id for update;
  for w in select x.* from app.shop_fee_who(c) x where (x.id = any (c.told)) = p_off loop
    perform app.email_enqueue('shop_fee_change', w.email, jsonb_build_object('shop_name', w.shop_name, 'store', case when c.what = 'platform_fee' then w.name end, 'what', c.what, 'was', app.shop_fee_words(c.what, c.was), 'value', app.shop_fee_words(c.what, c.value),
      'starts_on', to_char(c.starts_on, 'FMMonth FMDD, YYYY'), 'note', c.note, 'off', p_off, 'up', c.value > c.was, 'today', c.starts_on <= app.today()), 'transactional', 'shop_fee_change:' || c.id || ':' || w.id || case when p_off then ':off' else '' end);
    if not p_off then update zil.shop_fee_change set told = told || w.id where id = c.id; end if;
    n := n + 1;
  end loop;
  return n;
end $$;

-- The day a change starts. It runs each minute and before a job is routed. A store that opened after the plan is told too.
create function app.shop_fee_start() returns integer
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare c zil.shop_fee_change; s zil.print_shops; n integer := 0; v_by date; v_ver uuid; v_ids uuid[] := '{}';
begin
  for c in select * from zil.shop_fee_change where applied_at is null and cancelled_at is null order by created_at for update loop
    if c.starts_on > app.today() then
      if exists (select 1 from app.shop_fee_who(c) w where w.id <> all (c.told)) then perform app.shop_fee_tell(c.id); end if;
      continue;
    end if;
    perform app.shop_fee_tell(c.id);
    if c.what = 'platform_fee' then
      v_ids := array(select w.id from app.shop_fee_who(c) w);
      update zil.tenants t set platform_fee_pct = c.value, updated_at = now() where t.id = any (v_ids);
      update zil.shop_fee_change set applied_to = v_ids where id = c.id;
      if c.store_id is null then update zil.settings set value = value || jsonb_build_object('platform_fee_pct', c.value), updated_at = now(), updated_by = c.planned_by where key = 'white_label'; end if;
    else
      update zil.settings set value = value || jsonb_build_object('payout_hold_days', c.value::integer), updated_at = now(), updated_by = c.planned_by where key = 'fulfilment';
      if c.value > c.was then
        -- the days are written in the agreement each shop signed: it keeps them until it signs again
        v_by := app.today() + app.shop_notice_days();
        select id into v_ver from app.agreement_version where kind = 'print_shop_agreement' order by version desc limit 1;
        for s in select x.* from app.agreement_shops() x where app.shop_hold_days(x.id) < c.value and not exists (select 1 from zil.shop_resign r where r.shop_id = x.id and r.closed_at is null) loop
          perform app.shop_resign_ask(s.id, v_ver, 'A payout is sent ' || app.shop_fee_words('payout_days', c.value) || ' after a job ships. Until you sign, your payouts keep the ' || app.shop_fee_words('payout_days', app.shop_hold_days(s.id)) || ' you signed for.', v_by);
        end loop;
      end if;
    end if;
    update zil.shop_fee_change set applied_at = now() where id = c.id;
    insert into app.audit_log (actor, action, subject, detail) values ('system', 'shop_fee.start', c.id::text, jsonb_build_object('what', c.what, 'was', c.was, 'value', c.value));
    perform app.live_bump(array['stores', 'fulfilment']);
    n := n + 1;
  end loop;
  return n;
end $$;

-- The fee that counts for a sale: the one of the store on the day it was paid, also when its job is routed (again) later. On the day itself the shop gets the lower one.
create function app.shop_fee_at(p_store uuid, p_at timestamptz) returns numeric
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce((select c.was from zil.shop_fee_change c where c.what = 'platform_fee' and p_store = any (c.applied_to) and p_at < case when c.value > c.was then c.applied_at else c.starts_on::timestamp at time zone 'America/Toronto' end order by c.applied_at, c.created_at limit 1),
    (select t.platform_fee_pct from zil.tenants t where t.id = p_store)) $$;

-- The days from shipped to paid of one shop: the setting, and never more than the agreement it signed says.
create function app.shop_hold_days(p_shop uuid) returns integer
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select least(coalesce((app.fulfil_setting('payout_hold_days') #>> '{}')::integer, 7),
    (select substring(q.fields ->> 'payout_hold_days' from '^\d{1,3}$')::integer from app.sign_request q where q.subject = 'print_shop:' || p_shop and q.status = 'signed' order by q.closed_at desc limit 1)) $$;

-- p: {do: plan | cancel, id, what, store_id, value, starts_on, note}
create function app.shop_fee_act(p jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare c zil.shop_fee_change; v_was numeric; v numeric; v_on date := nullif(p ->> 'starts_on', '')::date; v_store uuid := nullif(p ->> 'store_id', '')::uuid; n integer; v_first date := app.today() + app.shop_notice_days();
begin
  perform pg_advisory_xact_lock(hashtext('zil.shop_fee_change'));
  if p ->> 'do' = 'cancel' then
    select * into c from zil.shop_fee_change where id = (p ->> 'id')::uuid for update;
    if c.id is null then raise exception 'That change does not exist.' using errcode = '22023'; end if;
    if c.applied_at is not null then raise exception 'It has started already. Plan a new change instead.' using errcode = '22023'; end if;
    if c.cancelled_at is not null then return jsonb_build_object('ok', true, 'message', 'It was called off before.'); end if;
    n := app.shop_fee_tell(c.id, true);
    update zil.shop_fee_change set cancelled_at = now() where id = c.id;
    insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'shop_fee.cancel', c.id::text, '{}');
    perform app.live_bump(array['stores', 'fulfilment']);
    return jsonb_build_object('ok', true, 'message', 'Called off. ' || case when n = 1 then '1 shop is told.' else n || ' shops are told.' end);
  end if;
  if coalesce(p ->> 'what', '') not in ('platform_fee', 'payout_days') then raise exception 'That fee does not exist.' using errcode = '22023'; end if;
  if coalesce(p ->> 'value', '') !~ '^\d{1,3}(\.\d{1,2})?$' then raise exception 'Give a number, like 10 or 8.5.' using errcode = '22023'; end if;
  v := (p ->> 'value')::numeric;
  if p ->> 'what' = 'platform_fee' then
    if v > 50 then raise exception 'The platform fee is at most 50%%.' using errcode = '22023'; end if;
    if v_store is not null then
      select platform_fee_pct into v_was from zil.tenants where id = v_store and not is_zillions;
      if v_was is null then raise exception 'That store does not exist.' using errcode = '22023'; end if;
    else v_was := coalesce((app.setting('white_label') ->> 'platform_fee_pct')::numeric, 10); end if;
  else
    if v <> trunc(v) or v > 60 then raise exception 'Give whole days, 60 at most.' using errcode = '22023'; end if;
    v_store := null; v_was := coalesce((app.fulfil_setting('payout_hold_days') #>> '{}')::numeric, 7);
  end if;
  if v = v_was then raise exception 'It is % now already.', app.shop_fee_words(p ->> 'what', v) using errcode = '22023'; end if;
  if exists (select 1 from zil.shop_fee_change x where x.what = p ->> 'what' and x.store_id is not distinct from v_store and x.applied_at is null and x.cancelled_at is null) then
    raise exception 'A change is planned already. Call that one off first.' using errcode = '22023'; end if;
  v_on := coalesce(v_on, case when v < v_was then app.today() else v_first end);
  if v_on < app.today() then raise exception 'That day has passed.' using errcode = '22023'; end if;
  if v > v_was and v_on < v_first then raise exception 'Shops hear about a higher fee or a longer wait % days ahead. Pick % or later.', app.shop_notice_days(), to_char(v_first, 'FMMonth FMDD, YYYY') using errcode = '22023'; end if;
  if v_on > app.today() + 365 then raise exception 'Pick a day within a year.' using errcode = '22023'; end if;
  insert into zil.shop_fee_change (what, store_id, was, value, starts_on, note, planned_by) values (p ->> 'what', v_store, v_was, v, v_on, left(btrim(coalesce(p ->> 'note', '')), 400), p_staff) returning * into c;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'shop_fee.plan', c.id::text, jsonb_build_object('what', c.what, 'store', v_store, 'was', v_was, 'value', v, 'starts_on', v_on));
  n := app.shop_fee_tell(c.id);
  perform app.shop_fee_start();
  perform app.live_bump(array['stores', 'fulfilment']);
  return jsonb_build_object('ok', true, 'id', c.id, 'message', app.shop_fee_words(c.what, v) || case when v_on <= app.today() then ' from today. ' else ' from ' || to_char(v_on, 'FMMonth FMDD, YYYY') || '. ' end || case when n = 1 then '1 shop is told by email.' else n || ' shops are told by email.' end);
end $$;

create function app.shop_fees_view() returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('notice_days', app.shop_notice_days(), 'first_day', app.today() + app.shop_notice_days(), 'today', app.today(),
    'platform_fee', coalesce((app.setting('white_label') ->> 'platform_fee_pct')::numeric, 10), 'payout_days', coalesce((app.fulfil_setting('payout_hold_days') #>> '{}')::integer, 7),
    'stores', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'fee', t.platform_fee_pct) order by t.name), '[]'::jsonb) from zil.tenants t where not t.is_zillions),
    'shops', (select count(*) from app.agreement_shops()),
    'changes', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'what', c.what, 'store', (select name from zil.tenants where id = c.store_id), 'was', app.shop_fee_words(c.what, c.was), 'value', app.shop_fee_words(c.what, c.value), 'starts_on', c.starts_on,
        'note', c.note, 'told', cardinality(c.told), 'by', (select name from app.staff where id = c.planned_by), 'state', case when c.cancelled_at is not null then 'called off' when c.applied_at is not null then 'started' else 'planned' end) order by c.created_at desc), '[]'::jsonb)
      from (select * from zil.shop_fee_change order by created_at desc limit 50) c)) $$;

-- what a shop reads in its own portal: its fee and days now, and each change that is planned
create function app.shop_fees_mine(p_shop uuid) returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('payout_days', app.shop_hold_days(p_shop), 'platform_fee', (select t.platform_fee_pct from zil.tenants t where t.print_shop_id = p_shop limit 1),
    'changes', (select coalesce(jsonb_agg(jsonb_build_object('what', c.what, 'was', app.shop_fee_words(c.what, c.was), 'value', app.shop_fee_words(c.what, c.value), 'starts_on', c.starts_on, 'note', c.note) order by c.starts_on), '[]'::jsonb)
      from zil.shop_fee_change c where c.applied_at is null and c.cancelled_at is null and (p_shop = any (c.told) or exists (select 1 from zil.tenants t where t.print_shop_id = p_shop and t.id = any (c.told))))) $$;

-- the settings page and the stores page follow the same rule
select pg_temp.patch_fn('app.setting_set(text, jsonb, uuid)'::regprocedure, $o$  update zil.settings set value$o$,
  $n$  if p_key = 'white_label' and (p_value ->> 'platform_fee_pct')::numeric is distinct from (app.setting(p_key) ->> 'platform_fee_pct')::numeric
     or p_key = 'fulfilment' and (p_value ->> 'payout_hold_days')::numeric is distinct from (app.setting(p_key) ->> 'payout_hold_days')::numeric then
    raise exception 'Print shops are told before this changes. Change it under Agreements and fees.' using errcode = '22023'; end if;
  update zil.settings set value$n$);
select pg_temp.patch_fn('app.store_set(jsonb, uuid)'::regprocedure, $o$set platform_fee_pct = coalesce((p ->> 'platform_fee_pct')::numeric, platform_fee_pct), is_active$o$, $n$set is_active$n$);
select pg_temp.patch_fn('app.store_set(jsonb, uuid)'::regprocedure, $o$declare t zil.tenants;$o$, $n$declare t zil.tenants; r jsonb;$n$);
select pg_temp.patch_fn('app.store_set(jsonb, uuid)'::regprocedure, $o$  if (p ->> 'include_domain')::boolean then
    if app.store$o$, $n$  if p ? 'platform_fee_pct' then
    r := app.shop_fee_act(jsonb_build_object('do', 'plan', 'what', 'platform_fee', 'store_id', t.id, 'value', p ->> 'platform_fee_pct', 'starts_on', p ->> 'starts_on', 'note', p ->> 'note'), p_staff);
    select * into t from zil.tenants where id = t.id;
  end if;
  if (p ->> 'include_domain')::boolean then
    if app.store$n$);
select pg_temp.patch_fn('app.store_set(jsonb, uuid)'::regprocedure, $o$  return app.store_json(t);$o$, $n$  return app.store_json(t) || case when r is null then '{}'::jsonb else jsonb_build_object('message', r ->> 'message') end;$n$);
select pg_temp.patch_fn('app.job_route(uuid, uuid, text, uuid, uuid)'::regprocedure, $o$  select * into t from zil.tenants where id = o.tenant_id;$o$, $n$  perform app.shop_fee_start();
  select * into t from zil.tenants where id = o.tenant_id;$n$);
select pg_temp.patch_fn('app.job_route(uuid, uuid, text, uuid, uuid)'::regprocedure, $o$i.line_total_cents * t.platform_fee_pct / 100.0$o$, $n$i.line_total_cents * app.shop_fee_at(t.id, coalesce(o.paid_at, o.created_at)) / 100.0$n$);
do $$ declare f regprocedure; begin
  select p.oid::regprocedure into f from pg_proc p where p.pronamespace = 'app'::regnamespace and p.prosrc like '%v_hold := coalesce((app.fulfil_setting(''payout_hold_days''))::integer, 7);%';
  perform pg_temp.patch_fn(f, $o$v_hold := coalesce((app.fulfil_setting('payout_hold_days'))::integer, 7);$o$, $n$v_hold := app.shop_hold_days(s.id);$n$);
end $$;
select pg_temp.patch_fn('app.shop_home(uuid)'::regprocedure, $o$    'steps', app.shop_steps(s.id),$o$, $n$    'agreement', app.shop_agreement_state(s.id), 'fees', app.shop_fees_mine(s.id), 'steps', app.shop_steps(s.id),$n$);
select pg_temp.patch_fn('app.print_shop_detail(uuid)'::regprocedure, $o$jsonb_build_object('data_checks',$o$, $n$jsonb_build_object('agreement', app.shop_agreement_state(s.id), 'fees', app.shop_fees_mine(s.id), 'data_checks',$n$);

-- the signed copy of the shop, for its own members
create function app.shop_agreement_copy(p_customer uuid) returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('storage_key', d.storage_key, 'content_type', d.content_type, 'filename', d.filename)
    from app.sign_request q join app.document d on d.id = q.document_id where q.subject = 'print_shop:' || app.shop_of(p_customer) and q.status = 'signed' order by q.closed_at desc limit 1 $$;
-- and for staff who work with print shops
create function app.print_shop_agreement_copy(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
begin
  if not app.staff_role_in(array['admin', 'production', 'finance']) then raise exception 'The agreement of a print shop is for Admin, Production and Finance.' using errcode = '42501'; end if;
  return (select jsonb_build_object('storage_key', d.storage_key, 'content_type', d.content_type, 'filename', d.filename)
    from app.sign_request q join app.document d on d.id = q.document_id where q.subject = 'print_shop:' || p_id and q.status = 'signed' order by q.closed_at desc limit 1);
end $$;

insert into zil.notice_kind (template, urgent, topic, title, body, link, text_body) values
  ('shop_agreement_new', false, 'account', 'Sign the new partner agreement', 'Please sign by {sign_by}. {summary}', '/shop/agreement', null),
  ('shop_fee_change', false, 'account', 'A change to your terms', 'From {was} to {value}, {starts_on}.', '/shop/agreement', null);

select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    when 'staff_read:whoami' then$o$, $n$    when 'admin_read:agreements' then return app.agreements_view();
    when 'admin_read:agreement' then return app.agreement_page(p ->> 'kind');
    when 'admin_do:agreement_act' then return app.agreement_act(p, p_staff);
    when 'admin_read:shop_fees' then return app.shop_fees_view();
    when 'admin_do:shop_fee_act' then return app.shop_fee_act(p, p_staff);
    when 'staff_read:print_shop_agreement_copy' then return app.print_shop_agreement_copy((p ->> 'id')::uuid);
    when 'staff_read:whoami' then$n$);

do $$ declare f text; begin
  foreach f in array array['agreement_seal(app.agreement_draft)', 'agreement_fields_wrong(text, text)', 'shop_notice_days()', 'shop_resign_mail(uuid, boolean)', 'shop_resign_ask(uuid, uuid, text, date)', 'shop_resign_tick(date)', 'shop_agreement_state(uuid)',
    'agreement_shops()', 'agreements_view()', 'agreement_page(text)', 'agreement_act(jsonb, uuid)', 'shop_fee_words(text, numeric)', 'shop_fee_who(zil.shop_fee_change)', 'shop_fee_tell(uuid, boolean)', 'shop_fee_start()', 'shop_fee_at(uuid, timestamptz)', 'shop_hold_days(uuid)',
    'shop_fee_act(jsonb, uuid)', 'shop_fees_view()', 'shop_fees_mine(uuid)', 'shop_agreement_copy(uuid)', 'print_shop_agreement_copy(uuid)'] loop
    execute 'revoke all on function app.' || f || ' from public, anon, authenticated, service_role';
  end loop;
  foreach f in array array['shop_resign_tick(date)', 'shop_fee_start()', 'shop_agreement_copy(uuid)'] loop execute 'grant execute on function app.' || f || ' to service_role'; end loop;
end $$;
update app.schema_marker set version = 234, applied_at = now();
