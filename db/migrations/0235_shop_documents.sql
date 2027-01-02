-- 0235 Documents of a print shop: insurance, tax form, registration, licence and others.
--   * the owner of the shop uploads a file (or staff ask for one first), staff approve it or send it back with the reason, and the end day is
--     followed: an email 30 and 7 days before and on the day, then a To do for Production
--   * a newer file takes the place of the old one only when it is approved, so a shop is never without the one that counts
--   * the shop's own people and Admin, Production and Finance see them. A file is read through a page that checks who asks, each time
-- No job waits for a document: what a missing one means stays a choice of a person. Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzza_shop_documents.sql
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

create table zil.shop_documents (
  id           uuid primary key default gen_random_uuid(),
  shop_id      uuid not null references zil.print_shops (id) on delete cascade,
  kind         text not null check (kind in ('insurance', 'tax_form', 'registration', 'licence', 'other')),
  title        text not null check (length(btrim(title)) between 2 and 120),
  status       text not null check (status in ('asked', 'review', 'approved', 'returned', 'replaced')),
  storage_key  text unique check (storage_key ~ '^shop-documents/\d{4}/\d{2}/[0-9a-f-]{36}\.(pdf|png|jpg)$'),
  content_type text check (content_type in ('application/pdf', 'image/png', 'image/jpeg')),
  bytes        bigint check (bytes between 1 and 20971520),
  sha256       text check (sha256 ~ '^[0-9a-f]{64}$'),
  filename     text check (length(filename) <= 120),
  expires_on   date,
  note         text check (length(note) <= 500),     -- what staff asked for
  reason       text check (length(reason) <= 500),   -- why it was sent back
  asked_by     uuid references app.staff (id) on delete set null,
  sent_at      timestamptz,
  decided_by   uuid references app.staff (id) on delete set null,
  decided_at   timestamptz,
  told_days    integer,                              -- the last reminder before its end: 30, 7 or 0
  created_at   timestamptz not null default now(),
  check ((status = 'asked') = (storage_key is null)),
  check (status <> 'returned' or reason is not null)
);
create index shop_documents_shop on zil.shop_documents (shop_id, created_at desc);
create index shop_documents_asked_by on zil.shop_documents (asked_by);
create index shop_documents_decided_by on zil.shop_documents (decided_by);
create index shop_documents_ends on zil.shop_documents (expires_on) where status = 'approved' and expires_on is not null;
create unique index shop_documents_one_approved on zil.shop_documents (shop_id, kind, lower(title)) where status = 'approved';
create unique index shop_documents_one_open on zil.shop_documents (shop_id, kind, lower(title)) where status in ('asked', 'review', 'returned');
alter table zil.shop_documents enable row level security;
revoke all on zil.shop_documents from public, anon, authenticated;

create function app.shop_document_title(p_kind text, p_title text) returns text
language plpgsql immutable set search_path = pg_catalog, pg_temp as $$
declare v text := case p_kind when 'insurance' then 'Proof of insurance' when 'tax_form' then 'Tax form' when 'registration' then 'Business registration' when 'licence' then 'Licence' when 'other' then btrim(regexp_replace(coalesce(p_title, ''), '\s+', ' ', 'g')) end;
begin
  if v is null then raise exception 'Choose what the document is.' using errcode = '22023'; end if;
  if length(v) not between 2 and 120 then raise exception 'Give the document a name.' using errcode = '22023'; end if;
  return v;
end $$;

create function app.shop_document_json(d zil.shop_documents) returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('id', d.id, 'kind', d.kind, 'title', d.title, 'status', case when d.status = 'approved' and d.expires_on < app.today() then 'ended' else d.status end, 'file', d.storage_key is not null, 'filename', d.filename, 'bytes', d.bytes,
    'expires_on', d.expires_on, 'note', d.note, 'reason', d.reason, 'sent_at', d.sent_at, 'decided_at', d.decided_at, 'decided_by', (select name from app.staff where id = d.decided_by), 'created_at', d.created_at) $$;

create function app.shop_documents_of(p_shop uuid) returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce(jsonb_agg(app.shop_document_json(d) order by d.status = 'replaced', d.created_at desc), '[]'::jsonb) from zil.shop_documents d where d.shop_id = p_shop $$;

create function app.shop_document_mail(d zil.shop_documents, p_template text, p_key text) returns void
language sql security definer set search_path = pg_catalog, pg_temp as $$
  select app.email_enqueue(p_template, s.email, jsonb_build_object('shop_name', s.name, 'first_name', split_part(coalesce(s.contact_name, ''), ' ', 1), 'document', d.title, 'note', d.note, 'reason', d.reason, 'ends', to_char(d.expires_on, 'FMMonth FMDD, YYYY'), 'over', d.expires_on <= app.today()), 'transactional', p_template || ':' || d.id || ':' || p_key)
    from zil.print_shops s where s.id = d.shop_id $$;

create function app.shop_owner_is(p_customer uuid, p_shop uuid) returns boolean
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select exists (select 1 from zil.print_shop_members m join zil.customers c on c.email = m.email where c.id = p_customer and c.deleted_at is null and m.shop_id = p_shop and m.role = 'owner') $$;
-- the shop: its list, and a new file (the web server checked the size and read the type from the bytes)
create function app.shop_documents_mine(p_customer uuid) returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('name', s.name, 'owner', app.shop_owner_is(p_customer, s.id), 'items', (select coalesce(jsonb_agg(app.shop_document_json(d) - 'decided_by' order by d.created_at desc), '[]'::jsonb) from zil.shop_documents d where d.shop_id = s.id and d.status <> 'replaced'))
    from zil.print_shops s where s.id = app.shop_of(p_customer) $$;

-- may this person send one now? Asked before the file is stored.
create function app.shop_document_may(p_customer uuid, p jsonb) returns text
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_shop uuid := app.shop_of(p_customer); v_end date;
begin
  if v_shop is null then raise exception 'Your account does not belong to a print shop.' using errcode = '42501'; end if;
  if not app.shop_owner_is(p_customer, v_shop) then raise exception 'Only the owner of the shop sends its documents.' using errcode = '42501'; end if;
  if coalesce(p ->> 'expires_on', '') !~ '^(\d{4}-\d{2}-\d{2})?$' then raise exception 'Give the end day as a date.' using errcode = '22023'; end if;
  v_end := nullif(p ->> 'expires_on', '')::date;
  if p ->> 'kind' = 'insurance' and v_end is null then raise exception 'Give the day your insurance ends. It is on the certificate.' using errcode = '22023'; end if;
  if v_end < app.today() then raise exception 'That document has ended already. Send the one that counts now.' using errcode = '22023'; end if;
  return app.shop_document_title(p ->> 'kind', p ->> 'title');
end $$;

create function app.shop_document_add(p_customer uuid, p jsonb) returns uuid
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_title text := app.shop_document_may(p_customer, p); s zil.print_shops; d zil.shop_documents; was zil.shop_documents;
begin
  select * into s from zil.print_shops where id = app.shop_of(p_customer) for update;
  if not app.rate_check('shop_document:' || s.id, 20, '1 hour') then raise exception 'That is a lot of files in one hour. Try again later.' using errcode = '22023'; end if;
  update zil.shop_documents set status = 'replaced' where shop_id = s.id and kind = p ->> 'kind' and lower(title) = lower(v_title) and status in ('review', 'returned') returning * into was;
  update app.todo set done_at = now() where source = 'shop_document:' || was.id and done_at is null;
  update zil.shop_documents set status = 'review', storage_key = p ->> 'key', content_type = p ->> 'content_type', bytes = (p ->> 'bytes')::bigint, sha256 = p ->> 'sha256', filename = left(p ->> 'filename', 120), expires_on = nullif(p ->> 'expires_on', '')::date, sent_at = now()
    where shop_id = s.id and kind = p ->> 'kind' and lower(title) = lower(v_title) and status = 'asked' returning * into d;
  if d.id is null then
    insert into zil.shop_documents (shop_id, kind, title, status, storage_key, content_type, bytes, sha256, filename, expires_on, sent_at)
    values (s.id, p ->> 'kind', v_title, 'review', p ->> 'key', p ->> 'content_type', (p ->> 'bytes')::bigint, p ->> 'sha256', left(p ->> 'filename', 120), nullif(p ->> 'expires_on', '')::date, now()) returning * into d;
  end if;
  if not s.is_test then
    insert into app.todo (title, priority, source, kind, role, detail, url, object_id, due)
    values ('Check a document of ' || s.name || ': ' || d.title, 2, 'shop_document:' || d.id, 'task', 'production', 'Open the file, then approve it or send it back with the reason. This closes by itself.', '/staff/print-shops/' || s.id || '?on=' || d.id || '#documents', s.id::text, app.today() + 2);
  end if;
  perform app.activity_add('shop_document.sent', 'print_shop', s.id::text, s.name || ' sent a document: ' || d.title, '/staff/print-shops/' || s.id || '?on=' || d.id || '#documents', null, s.name);
  perform app.live_bump(array['fulfilment', 'todos']);
  return d.id;
end $$;

create function app.shop_document_file(p_customer uuid, p_id uuid) returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('storage_key', d.storage_key, 'content_type', d.content_type, 'filename', d.filename) from zil.shop_documents d where d.id = p_id and d.shop_id = app.shop_of(p_customer) and d.storage_key is not null $$;

-- staff
create function app.print_shop_document_file(p_id uuid) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare d zil.shop_documents;
begin
  if not app.staff_role_in(array['admin', 'production', 'finance']) then raise exception 'The documents of a print shop are for Admin, Production and Finance.' using errcode = '42501'; end if;
  select * into d from zil.shop_documents where id = p_id and storage_key is not null;
  if d.id is null then return null; end if;
  insert into app.audit_log (actor, action, subject, detail) values (current_setting('app.staff_id', true), 'shop_document.open', d.id::text, '{}');
  return jsonb_build_object('storage_key', d.storage_key, 'content_type', d.content_type, 'filename', d.filename);
end $$;

-- p: {do: ask | approve | return | take_back, id | shop_id + kind + title, note, reason, expires_on}
create function app.print_shop_document_act(p jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare d zil.shop_documents; s zil.print_shops; v_title text; v_reason text := btrim(coalesce(p ->> 'reason', ''));
begin
  if not app.staff_role_in(array['admin', 'production', 'finance']) then raise exception 'The documents of a print shop are for Admin, Production and Finance.' using errcode = '42501'; end if;
  if p ->> 'do' = 'ask' then
    select * into s from zil.print_shops where id = (p ->> 'shop_id')::uuid and status in ('approved', 'active', 'paused') for update;
    if s.id is null then raise exception 'Ask a print shop that is approved, active or paused.' using errcode = '22023'; end if;
    v_title := app.shop_document_title(p ->> 'kind', p ->> 'title');
    select * into d from zil.shop_documents where shop_id = s.id and kind = p ->> 'kind' and lower(title) = lower(v_title) and status in ('asked', 'review', 'returned');
    if d.status = 'review' then raise exception 'They sent one already. Check it first.' using errcode = '22023'; end if;
    if d.id is not null then raise exception 'They were asked for it on %. It is still open.', to_char(coalesce(d.decided_at, d.created_at) at time zone 'America/Toronto', 'FMMonth FMDD') using errcode = '22023'; end if;
    insert into zil.shop_documents (shop_id, kind, title, status, note, asked_by) values (s.id, p ->> 'kind', v_title, 'asked', nullif(left(btrim(coalesce(p ->> 'note', '')), 500), ''), p_staff) returning * into d;
    perform app.shop_document_mail(d, 'shop_document_asked', '1');
    perform app.live_bump(array['fulfilment']);
    return jsonb_build_object('ok', true, 'message', s.name || ' is asked by email for: ' || d.title || '.');
  end if;
  select * into d from zil.shop_documents where id = (p ->> 'id')::uuid for update;
  if d.id is null then raise exception 'That document does not exist.' using errcode = '22023'; end if;
  if p ->> 'do' = 'take_back' then
    if d.status <> 'asked' then raise exception 'It is not waiting for the shop any more.' using errcode = '22023'; end if;
    delete from zil.shop_documents where id = d.id;
    perform app.live_bump(array['fulfilment']);
    return jsonb_build_object('ok', true, 'message', 'They are not asked for it any more.');
  end if;
  if d.status <> 'review' then raise exception 'This document was decided before.' using errcode = '22023'; end if;
  if p ->> 'do' = 'approve' then
    if nullif(p ->> 'expires_on', '') is not null then d.expires_on := (p ->> 'expires_on')::date; end if;
    if d.expires_on < app.today() then raise exception 'It has ended already. Send it back.' using errcode = '22023'; end if;
    update zil.shop_documents set status = 'replaced' where shop_id = d.shop_id and kind = d.kind and lower(title) = lower(d.title) and status = 'approved';
    update zil.shop_documents set status = 'approved', expires_on = d.expires_on, decided_by = p_staff, decided_at = now() where id = d.id returning * into d;
    update app.todo t set done_at = now() from zil.shop_documents o where t.source = 'shop_document_end:' || o.id and o.shop_id = d.shop_id and o.status = 'replaced' and t.done_at is null;
    perform app.shop_document_mail(d, 'shop_document_approved', '1');
  elsif p ->> 'do' = 'return' then
    if length(v_reason) < 5 then raise exception 'Say what is wrong, so the shop can send the right one.' using errcode = '22023'; end if;
    update zil.shop_documents set status = 'returned', reason = left(v_reason, 500), decided_by = p_staff, decided_at = now() where id = d.id returning * into d;
    perform app.shop_document_mail(d, 'shop_document_returned', '1');
  else raise exception 'That action is not available.' using errcode = '22023'; end if;
  update app.todo set done_at = now() where source = 'shop_document:' || d.id and done_at is null;
  perform app.live_bump(array['fulfilment', 'todos']);
  return jsonb_build_object('ok', true, 'message', case when d.status = 'approved' then 'Approved. The shop is told.' else 'Sent back. The shop reads your reason.' end);
end $$;

-- each morning: an approved document that ends
create function app.shop_documents_tick(p_today date default null) returns integer
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare d zil.shop_documents; s zil.print_shops; n integer := 0; t date := coalesce(p_today, app.today()); v_step integer;
begin
  for d in select x.* from zil.shop_documents x join zil.print_shops y on y.id = x.shop_id and y.status in ('approved', 'active', 'paused') where x.status = 'approved' and x.expires_on <= t + 30 for update of x loop
    select * into s from zil.print_shops where id = d.shop_id;
    v_step := case when d.expires_on <= t then 0 when d.expires_on <= t + 7 then 7 else 30 end;
    -- one that waits for a check is not asked for again
    if v_step < coalesce(d.told_days, 99) and not exists (select 1 from zil.shop_documents o where o.shop_id = d.shop_id and o.kind = d.kind and lower(o.title) = lower(d.title) and o.status = 'review') then
      update zil.shop_documents set told_days = v_step where id = d.id;
      perform app.shop_document_mail(d, 'shop_document_ending', v_step::text); n := n + 1;
    end if;
    if d.expires_on < t and not s.is_test and not exists (select 1 from app.todo where source = 'shop_document_end:' || d.id) then
      insert into app.todo (title, priority, source, kind, role, detail, url, object_id, due)
      values (s.name || ': ' || d.title || ' has ended', 2, 'shop_document_end:' || d.id, 'task', 'production', 'They were told 30 and 7 days ahead. Ask them for the new one. Their jobs go on until you decide otherwise. This closes when a new one is approved.', '/staff/print-shops/' || s.id || '?on=' || d.id || '#documents', s.id::text, t);
    end if;
  end loop;
  update app.todo x set done_at = now() from zil.shop_documents o join zil.print_shops p on p.id = o.shop_id where x.done_at is null and x.source in ('shop_document:' || o.id, 'shop_document_end:' || o.id) and p.status in ('ended', 'declined');
  return n;
end $$;

insert into zil.notice_kind (template, urgent, topic, title, body, link, text_body) values
  ('shop_document_asked', false, 'account', 'We need a document', 'Please send: {document}.', '/shop/documents', null),
  ('shop_document_approved', false, 'account', 'Your document is approved', '{document}', '/shop/documents', null),
  ('shop_document_returned', false, 'account', 'Please send a document again', '{document}: {reason}', '/shop/documents', null),
  ('shop_document_ending', false, 'account', 'A document of yours ends', '{document} ends on {ends}.', '/shop/documents', null);

select pg_temp.patch_fn('app.print_shop_detail(uuid)'::regprocedure, $o$jsonb_build_object('agreement',$o$, $n$jsonb_build_object('documents', case when app.staff_role_in(array['admin', 'production', 'finance']) then app.shop_documents_of(s.id) end, 'agreement',$n$);
select pg_temp.patch_fn('app.shop_home(uuid)'::regprocedure, $o$    'agreement', app.shop_agreement_state(s.id),$o$, $n$    'agreement', app.shop_agreement_state(s.id), 'documents_due', (select coalesce(jsonb_agg(d.title order by d.created_at), '[]'::jsonb) from zil.shop_documents d where d.shop_id = s.id and d.status in ('asked', 'returned')),$n$);
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    when 'staff_read:whoami' then$o$, $n$    when 'staff_read:print_shop_document' then return app.print_shop_document_file((p ->> 'id')::uuid);
    when 'staff_do:print_shop_document_act' then return app.print_shop_document_act(p, p_staff);
    when 'staff_read:whoami' then$n$);

do $$ declare f text; begin
  foreach f in array array['shop_document_title(text, text)', 'shop_document_json(zil.shop_documents)', 'shop_documents_of(uuid)', 'shop_document_mail(zil.shop_documents, text, text)', 'shop_documents_mine(uuid)', 'shop_owner_is(uuid, uuid)', 'shop_document_may(uuid, jsonb)',
    'shop_document_add(uuid, jsonb)', 'shop_document_file(uuid, uuid)', 'print_shop_document_file(uuid)', 'print_shop_document_act(jsonb, uuid)', 'shop_documents_tick(date)'] loop
    execute 'revoke all on function app.' || f || ' from public, anon, authenticated, service_role';
  end loop;
  foreach f in array array['shop_documents_mine(uuid)', 'shop_document_may(uuid, jsonb)', 'shop_document_add(uuid, jsonb)', 'shop_document_file(uuid, uuid)', 'shop_documents_tick(date)'] loop execute 'grant execute on function app.' || f || ' to service_role'; end loop;
end $$;
update app.schema_marker set version = 235, applied_at = now();
