-- R2, part 4: artwork proofs with e-signature sign-off, and the document store. Kit 0.1.3 sql/esign.sql.tmpl first
-- (agreement versions, sign requests, signatures as a hash chain, documents, PDF jobs), then the Zillions part:
-- staff add a proof file to an order, the customer approves it by signing the artwork approval for that exact file
-- (its SHA-256 is in the text signed) or asks for changes, and a paid order goes into production on approval.
-- From CarmaCars: in-house e-signature everywhere (0154, 0193), document store (0001, 0032), signed copies as jobs (0077),
-- with the rental agreement replaced by the artwork approval (BUILD_PLAN R2, "What changes for Zillions").

--
-- An AGREEMENT VERSION is the text people sign; a published version never changes (a change is a new version). A SIGN
-- REQUEST is one person asked to sign one exact text: the request keeps the SHA-256 of what was shown, and a signature
-- is accepted only for that same hash, so nobody signs a text other than the one on their screen. A SIGNATURE is
-- evidence (who, when, how, from where, the consent words) and is append only. The signed PDF with its certificate is
-- made afterwards by a PDF JOB, so the person who signs never waits for it and a failed render never undoes a
-- signature. Files live in object storage; app.document keeps the key and the file's SHA-256, so a copy can be checked.
-- Signatures are electronic only (typed or drawn): there is no "signed on paper" shortcut for staff.
-- The server role only reads these tables; every write goes through a function below.

create table app.agreement_version (
  id           uuid primary key default gen_random_uuid(),
  kind         text not null check (kind ~ '^[a-z][a-z0-9_]{1,59}$'),
  version      integer not null check (version >= 1),
  title        text not null,
  body         text not null check (length(body) > 0),
  body_sha256  text not null check (body_sha256 ~ '^[0-9a-f]{64}$'),
  published_at timestamptz not null default now(),
  published_by uuid references app.staff (id),
  unique (kind, version)
);
create index agreement_version_published_by on app.agreement_version (published_by);

create table app.document (
  id           uuid primary key default gen_random_uuid(),
  created_at   timestamptz not null default now(),
  kind         text not null,
  subject      text not null,
  party_id     uuid,
  storage_key  text not null unique,
  sha256       text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  bytes        bigint not null check (bytes > 0),
  content_type text not null default 'application/pdf',
  filename     text
);
create index document_subject on app.document (subject, created_at desc);
create index document_party on app.document (party_id, created_at desc);
create index document_sha on app.document (sha256);

create table app.sign_request (
  id                   uuid primary key default gen_random_uuid(),
  created_at           timestamptz not null default now(),
  created_by           uuid references app.staff (id),
  token_sha256         text not null unique check (token_sha256 ~ '^[0-9a-f]{64}$'),
  agreement_version_id uuid not null references app.agreement_version (id),
  subject              text not null,
  party_id             uuid,
  signer_name          text not null check (length(btrim(signer_name)) >= 2),
  signer_email         text,
  -- the values merged into the text for this person, and the hash of the exact content they are shown
  fields               jsonb not null default '{}'::jsonb,
  content_sha256       text not null check (content_sha256 ~ '^[0-9a-f]{64}$'),
  status               text not null default 'open' check (status in ('open', 'signed', 'declined', 'expired', 'void')),
  expires_at           timestamptz not null,
  opened_at            timestamptz,
  closed_at            timestamptz,
  closed_reason        text,
  document_id          uuid references app.document (id)
);
create index sign_request_subject on app.sign_request (subject, created_at desc);
create index sign_request_version on app.sign_request (agreement_version_id);
create index sign_request_created_by on app.sign_request (created_by);
create index sign_request_document on app.sign_request (document_id);

create table app.signature (
  id              uuid primary key default gen_random_uuid(),
  sign_request_id uuid not null unique references app.sign_request (id),
  signed_at       timestamptz not null default now(),
  method          text not null check (method in ('typed', 'drawn')),
  signed_name     text not null check (length(btrim(signed_name)) >= 2),
  drawn_key       text,
  consent_text    text not null check (length(consent_text) >= 10),
  content_sha256  text not null check (content_sha256 ~ '^[0-9a-f]{64}$'),
  ip              text,
  user_agent      text,
  -- sha256 over the previous signature's evidence hash and this row's facts: a row changed or removed later breaks the chain
  previous_sha256 text,
  evidence_sha256 text not null check (evidence_sha256 ~ '^[0-9a-f]{64}$'),
  check (method <> 'drawn' or drawn_key is not null)
);
create index signature_signed_at on app.signature (signed_at);
create function app.signature_no_change() returns trigger language plpgsql set search_path = '' as $$ begin raise exception 'A signature cannot be changed.'; end $$;
revoke all on function app.signature_no_change() from public, anon, authenticated;
create trigger signature_no_update before update or delete on app.signature for each row execute function app.signature_no_change();
create trigger signature_no_truncate before truncate on app.signature for each statement execute function app.signature_no_change();
create function app.agreement_version_no_change() returns trigger language plpgsql set search_path = '' as $$ begin raise exception 'A published agreement cannot be changed. Publish a new version.'; end $$;
revoke all on function app.agreement_version_no_change() from public, anon, authenticated;
create trigger agreement_version_no_update before update or delete on app.agreement_version for each row execute function app.agreement_version_no_change();

create table app.pdf_job (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  kind        text not null,
  ref         text not null,
  payload     jsonb not null default '{}'::jsonb,
  status      text not null default 'queued' check (status in ('queued', 'working', 'done', 'failed')),
  attempts    integer not null default 0,
  run_after   timestamptz not null default now(),
  claimed_at  timestamptz,
  done_at     timestamptz,
  document_id uuid references app.document (id),
  error       text,
  unique (kind, ref)
);
create index pdf_job_due on app.pdf_job (run_after) where status in ('queued', 'working');
create index pdf_job_document on app.pdf_job (document_id);

-- sha256 as lower-case hex, without the pgcrypto extension.
create function app.sha256_hex(p text) returns text language sql immutable set search_path = '' as $$ select encode(sha256(convert_to(p, 'UTF8')), 'hex') $$;

-- Publish the next version of an agreement. p: kind, title, body. The same text as the current version publishes nothing.
create function app.agreement_publish(p_staff uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare v app.agreement_version; v_sha text := app.sha256_hex(p ->> 'body'); v_next integer;
begin
  if not exists (select 1 from app.staff where id = p_staff and active and (owner or role = 'admin')) then raise exception 'This is for administrators.' using errcode = '42501'; end if;
  if coalesce(btrim(p ->> 'body'), '') = '' or coalesce(btrim(p ->> 'title'), '') = '' then raise exception 'An agreement needs a title and a text.' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended('app.agreement:' || (p ->> 'kind'), 0));
  select * into v from app.agreement_version where kind = p ->> 'kind' order by version desc limit 1;
  if found and v.body_sha256 = v_sha and v.title = p ->> 'title' then return jsonb_build_object('id', v.id, 'version', v.version, 'unchanged', true); end if;
  v_next := coalesce(v.version, 0) + 1;
  insert into app.agreement_version (kind, version, title, body, body_sha256, published_by) values (p ->> 'kind', v_next, p ->> 'title', p ->> 'body', v_sha, p_staff) returning * into v;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'agreement.publish', v.id::text, jsonb_build_object('kind', v.kind, 'version', v.version, 'sha256', v_sha));
  return jsonb_build_object('id', v.id, 'version', v.version, 'sha256', v_sha);
end $$;
create function app.agreement_current(p_kind text) returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('id', id, 'kind', kind, 'version', version, 'title', title, 'body', body, 'sha256', body_sha256, 'published_at', published_at)
    from app.agreement_version where kind = p_kind order by version desc limit 1 $$;

-- Ask one person to sign. p: token_sha256, kind (the current version is used) or agreement_version_id, subject,
-- party_id, signer_name, signer_email, fields, content_sha256, expires_in (default 14 days). p_staff null: the site
-- itself asks (terms at checkout). An open request of the same subject, kind and signer is voided: one live link.
create function app.sign_request_create(p_staff uuid, p jsonb) returns uuid
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_version uuid := (p ->> 'agreement_version_id')::uuid; v_id uuid; v_kind text;
begin
  if p_staff is not null and not exists (select 1 from app.staff where id = p_staff and active) then raise exception 'You do not have access.' using errcode = '42501'; end if;
  if v_version is null then select id into v_version from app.agreement_version where kind = p ->> 'kind' order by version desc limit 1; end if;
  select kind into v_kind from app.agreement_version where id = v_version;
  if v_kind is null then raise exception 'There is no such agreement.' using errcode = 'P0002'; end if;
  update app.sign_request q set status = 'void', closed_at = now(), closed_reason = 'replaced'
    from app.agreement_version a
   where a.id = q.agreement_version_id and a.kind = v_kind and q.subject = p ->> 'subject' and q.status = 'open'
     and lower(q.signer_name) = lower(btrim(p ->> 'signer_name')) and q.signer_email is not distinct from nullif(lower(p ->> 'signer_email'), '');
  insert into app.sign_request (created_by, token_sha256, agreement_version_id, subject, party_id, signer_name, signer_email, fields, content_sha256, expires_at)
  values (p_staff, p ->> 'token_sha256', v_version, p ->> 'subject', (p ->> 'party_id')::uuid, btrim(p ->> 'signer_name'), nullif(lower(p ->> 'signer_email'), ''), coalesce(p -> 'fields', '{}'::jsonb),
          p ->> 'content_sha256', now() + coalesce(p ->> 'expires_in', '14 days')::interval)
  returning id into v_id;
  return v_id;
end $$;
-- What the sign page shows for a token (null: no such link). An open request past its time reads as expired.
create function app.sign_request_facts(p_token_sha256 text) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare q app.sign_request; a app.agreement_version;
begin
  update app.sign_request set status = 'expired', closed_at = now() where token_sha256 = p_token_sha256 and status = 'open' and expires_at <= now();
  update app.sign_request set opened_at = now() where token_sha256 = p_token_sha256 and opened_at is null and status = 'open';
  select * into q from app.sign_request where token_sha256 = p_token_sha256;
  if not found then return null; end if;
  select * into a from app.agreement_version where id = q.agreement_version_id;
  return jsonb_build_object('id', q.id, 'status', q.status, 'subject', q.subject, 'party_id', q.party_id, 'signer_name', q.signer_name, 'signer_email', q.signer_email, 'fields', q.fields,
    'content_sha256', q.content_sha256, 'expires_at', q.expires_at, 'document_id', q.document_id,
    'agreement', jsonb_build_object('id', a.id, 'kind', a.kind, 'version', a.version, 'title', a.title, 'body', a.body, 'sha256', a.body_sha256));
end $$;
-- The signature. p: method (typed|drawn), signed_name, drawn_key, consent (true), consent_text, content_sha256 (of what
-- the page showed), ip, user_agent. Refused unless the request is open, the hash is the request's own, the person
-- consented, and the name typed is the signer's. Queues the signed copy. Returns {signature_id, evidence_sha256}.
create function app.sign_complete(p_token_sha256 text, p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare q app.sign_request; s app.signature; v_prev text; v_name text := btrim(coalesce(p ->> 'signed_name', '')); v_at timestamptz := clock_timestamp(); v_ev text;
  v_norm constant text := '[^a-z0-9]+';
begin
  select * into q from app.sign_request where token_sha256 = p_token_sha256 for update;
  if not found then raise exception 'This link is not valid.' using errcode = 'P0002'; end if;
  if q.status = 'signed' then
    select * into s from app.signature where sign_request_id = q.id;
    return jsonb_build_object('signature_id', s.id, 'evidence_sha256', s.evidence_sha256, 'repeat', true);
  end if;
  if q.status <> 'open' or q.expires_at <= now() then raise exception 'This link is not open any more. Ask us for a new one.' using errcode = '22023'; end if;
  if coalesce(p ->> 'method', '') not in ('typed', 'drawn') then raise exception 'Sign by typing your name or drawing your signature.' using errcode = '22023'; end if;
  if p ->> 'method' = 'drawn' and coalesce(p ->> 'drawn_key', '') = '' then raise exception 'Draw your signature to continue.' using errcode = '22023'; end if;
  if coalesce((p ->> 'consent')::boolean, false) is not true or length(coalesce(p ->> 'consent_text', '')) < 10 then raise exception 'Tick the box to agree to sign electronically.' using errcode = '22023'; end if;
  if p ->> 'content_sha256' is distinct from q.content_sha256 then raise exception 'This document has changed. Reload the page and read it again before you sign.' using errcode = '40001'; end if;
  if regexp_replace(lower(v_name), v_norm, '', 'g') = '' or regexp_replace(lower(v_name), v_norm, '', 'g') <> regexp_replace(lower(q.signer_name), v_norm, '', 'g') then
    raise exception 'Type your full name as it appears on the document: %.', q.signer_name using errcode = '22023';
  end if;
  -- the chain: one signature at a time, each carrying the hash of the one before
  perform pg_advisory_xact_lock(hashtextextended('app.signature', 0));
  select evidence_sha256 into v_prev from app.signature order by signed_at desc, id desc limit 1;
  v_ev := app.sha256_hex(concat_ws('|', coalesce(v_prev, ''), q.id, q.content_sha256, p ->> 'method', v_name, to_char(v_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'), coalesce(p ->> 'ip', ''), coalesce(p ->> 'user_agent', ''), p ->> 'consent_text'));
  insert into app.signature (sign_request_id, signed_at, method, signed_name, drawn_key, consent_text, content_sha256, ip, user_agent, previous_sha256, evidence_sha256)
  values (q.id, v_at, p ->> 'method', v_name, p ->> 'drawn_key', p ->> 'consent_text', q.content_sha256, left(p ->> 'ip', 64), left(p ->> 'user_agent', 400), v_prev, v_ev)
  returning * into s;
  update app.sign_request set status = 'signed', closed_at = v_at where id = q.id;
  insert into app.pdf_job (kind, ref, payload) values ('signed_copy', q.id::text, jsonb_build_object('sign_request_id', q.id)) on conflict (kind, ref) do nothing;
  insert into app.audit_log (actor, action, subject, detail) values (coalesce(q.party_id::text, 'signer'), 'esign.signed', q.id::text, jsonb_build_object('subject', q.subject, 'evidence_sha256', v_ev));
  return jsonb_build_object('signature_id', s.id, 'evidence_sha256', v_ev);
end $$;
-- The signer declines (p_staff null), or staff void the request. A signed request cannot be undone.
create function app.sign_request_close(p_staff uuid, p_id uuid, p_reason text default null) returns void
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if p_staff is not null and not exists (select 1 from app.staff where id = p_staff and active) then raise exception 'You do not have access.' using errcode = '42501'; end if;
  update app.sign_request set status = case when p_staff is null then 'declined' else 'void' end, closed_at = now(), closed_reason = left(p_reason, 300) where id = p_id and status = 'open';
  if not found then raise exception 'This request is not open any more.' using errcode = '22023'; end if;
end $$;
-- Everything the signed copy and its certificate are made from (the PDF job reads it).
create function app.sign_certificate(p_request uuid) returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('request_id', q.id, 'subject', q.subject, 'status', q.status, 'signer_name', q.signer_name, 'signer_email', q.signer_email, 'fields', q.fields,
      'content_sha256', q.content_sha256, 'opened_at', q.opened_at, 'created_at', q.created_at,
      'agreement', jsonb_build_object('kind', a.kind, 'version', a.version, 'title', a.title, 'body', a.body, 'sha256', a.body_sha256),
      'signature', case when s.id is null then null else jsonb_build_object('id', s.id, 'signed_at', s.signed_at, 'method', s.method, 'signed_name', s.signed_name, 'drawn_key', s.drawn_key,
        'consent_text', s.consent_text, 'ip', s.ip, 'user_agent', s.user_agent, 'previous_sha256', s.previous_sha256, 'evidence_sha256', s.evidence_sha256) end)
    from app.sign_request q join app.agreement_version a on a.id = q.agreement_version_id left join app.signature s on s.sign_request_id = q.id
   where q.id = p_request $$;
-- Walk the chain: the first signature whose evidence hash does not follow from the one before it (null: the chain holds).
create function app.signature_chain_check() returns uuid
language plpgsql stable security definer set search_path = app, pg_temp as $$
declare s record; v_prev text := null;
begin
  for s in select g.*, q.content_sha256 as q_sha from app.signature g join app.sign_request q on q.id = g.sign_request_id order by g.signed_at, g.id loop
    if s.previous_sha256 is distinct from v_prev or s.evidence_sha256 <> app.sha256_hex(concat_ws('|', coalesce(v_prev, ''), s.sign_request_id, s.content_sha256, s.method, s.signed_name,
        to_char(s.signed_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'), coalesce(s.ip, ''), coalesce(s.user_agent, ''), s.consent_text)) then return s.id; end if;
    v_prev := s.evidence_sha256;
  end loop;
  return null;
end $$;

-- ---- documents
-- p: kind, subject, party_id, storage_key, sha256, bytes, content_type, filename, sign_request_id (the signed copy of
-- that request). The same storage key again returns the same document.
create function app.document_add(p jsonb) returns uuid
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_id uuid;
begin
  insert into app.document (kind, subject, party_id, storage_key, sha256, bytes, content_type, filename)
  values (p ->> 'kind', p ->> 'subject', (p ->> 'party_id')::uuid, p ->> 'storage_key', p ->> 'sha256', (p ->> 'bytes')::bigint, coalesce(p ->> 'content_type', 'application/pdf'), p ->> 'filename')
  on conflict (storage_key) do nothing returning id into v_id;
  if v_id is null then
    select id into v_id from app.document where storage_key = p ->> 'storage_key' and sha256 = p ->> 'sha256';
    if v_id is null then raise exception 'Another file is already stored under that key.' using errcode = '23505'; end if;
  end if;
  if (p ->> 'sign_request_id') is not null then update app.sign_request set document_id = v_id where id = (p ->> 'sign_request_id')::uuid and document_id is null; end if;
  return v_id;
end $$;
-- Is this the SHA-256 of a file we filed? (A public "verify a document" page.) Says what it is, never who it is about.
create function app.document_verify(p_sha256 text) returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('known', true, 'kind', d.kind, 'filed_at', d.created_at, 'signed', exists (select 1 from app.sign_request q where q.document_id = d.id and q.status = 'signed'))
    from app.document d where d.sha256 = lower(p_sha256) order by d.created_at limit 1 $$;

-- ---- PDF jobs
create function app.pdf_job_enqueue(p_kind text, p_ref text, p_payload jsonb default '{}'::jsonb) returns uuid
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_id uuid;
begin
  insert into app.pdf_job (kind, ref, payload) values (p_kind, p_ref, coalesce(p_payload, '{}'::jsonb)) on conflict (kind, ref) do nothing returning id into v_id;
  if v_id is null then select id into v_id from app.pdf_job where kind = p_kind and ref = p_ref; end if;
  return v_id;
end $$;
-- Claim due jobs. A job claimed more than 10 minutes ago (a run that died) is claimed again.
create function app.pdf_job_claim(p_limit integer default 5) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_out jsonb;
begin
  with due as (
    select id from app.pdf_job
     where (status = 'queued' and run_after <= now()) or (status = 'working' and claimed_at < now() - interval '10 minutes')
     order by run_after limit greatest(1, least(coalesce(p_limit, 5), 50)) for update skip locked
  ), c as (
    update app.pdf_job j set status = 'working', claimed_at = now(), attempts = j.attempts + 1 from due where j.id = due.id returning j.id, j.kind, j.ref, j.payload, j.attempts
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'kind', kind, 'ref', ref, 'payload', payload, 'attempts', attempts)), '[]'::jsonb) into v_out from c;
  return v_out;
end $$;
create function app.pdf_job_done(p_id uuid, p_document uuid default null) returns void
language sql security definer set search_path = app, pg_temp as $$
  update app.pdf_job set status = 'done', done_at = now(), document_id = p_document, error = null where id = p_id and status = 'working' $$;
-- Retries after 1, 2, 5, 15 and 60 minutes; then failed (an alert for staff: the signature itself is safe).
create function app.pdf_job_failed(p_id uuid, p_error text) returns text
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_status text;
begin
  update app.pdf_job set status = case when attempts >= 6 then 'failed' else 'queued' end, error = left(p_error, 300), claimed_at = null,
      run_after = now() + ((array[1, 2, 5, 15, 60, 60])[least(attempts, 6)] || ' minutes')::interval
    where id = p_id and status = 'working' returning status into v_status;
  return v_status;
end $$;

do $$
declare t text; f regprocedure;
begin
  foreach t in array array['agreement_version', 'document', 'sign_request', 'signature', 'pdf_job'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public, anon, authenticated, service_role', t);
    execute format('grant select on app.%I to service_role', t);
  end loop;
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'app' and p.prorettype <> 'trigger'::regtype and p.proname = any (array['sha256_hex', 'agreement_publish', 'agreement_current', 'sign_request_create', 'sign_request_facts', 'sign_complete',
              'sign_request_close', 'sign_certificate', 'signature_chain_check', 'document_add', 'document_verify', 'pdf_job_enqueue', 'pdf_job_claim', 'pdf_job_done', 'pdf_job_failed']) loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

-- Zillions keeps its stricter rule: the site's role reaches tables only through functions (db/tests/01_rls.sql).
revoke select on app.agreement_version, app.document, app.sign_request, app.signature, app.pdf_job from service_role;

-- ---------------------------------------------------------------- Zillions: artwork proofs
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into zil.settings (key, value, label) values
  ('proof', '{"required_before_production": true, "link_days": 14, "remind_after_days": 2}', 'Artwork proofs: approval needed before production, days a sign link stays open, reminder after days')
on conflict (key) do nothing;

-- The text a customer signs for one proof. Fields are filled per proof; the file's SHA-256 ties the signature to the
-- exact file shown. A change of wording is a new version (app.agreement_publish), never an edit.
insert into app.agreement_version (kind, version, title, body, body_sha256)
select 'artwork_approval', 1, 'Artwork approval', b, app.sha256_hex(b) from (select $t$# Artwork approval

Order {{order_number}}, proof {{proof_version}}, for {{customer_name}}.

## What you approve

- The proof file shown on this page, with the fingerprint {{proof_sha256}}.
- The items: {{items}}.
- Spelling, wording, colours, sizes and placement as they appear on the proof.

## What happens next

- We print exactly what is on the proof. Please check every word and number before you sign.
- Colours on a screen can look slightly different from ink on fabric.
- After you approve, the order goes into production and the artwork can only change with a new proof.
- If something needs to change, do not sign: ask for changes on this page instead.$t$ as b) x;

create table zil.order_proofs (
  id              uuid primary key default gen_random_uuid(),
  order_id        uuid not null references zil.orders (id) on delete cascade,
  version         integer not null check (version >= 1),
  document_id     uuid not null references app.document (id),
  note            text check (note is null or length(note) <= 1000),
  status          text not null default 'draft' check (status in ('draft', 'sent', 'approved', 'changes', 'replaced')),
  sign_request_id uuid unique references app.sign_request (id),
  changes_note    text check (changes_note is null or length(changes_note) <= 2000),
  created_by      uuid references app.staff (id) on delete set null,
  created_at      timestamptz not null default now(),
  sent_at         timestamptz,
  reminded_at     timestamptz,
  decided_at      timestamptz,
  unique (order_id, version)
);
create index order_proofs_document on zil.order_proofs (document_id);
create index order_proofs_created_by on zil.order_proofs (created_by);
create index order_proofs_due on zil.order_proofs (sent_at) where status = 'sent';
alter table zil.order_proofs enable row level security;
revoke all on zil.order_proofs from public, anon, authenticated, service_role;

create function app.proof_may(p_staff uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from app.staff where id = p_staff and active and (owner or role in ('admin', 'production', 'sales', 'support'))) then
    raise exception 'Proofs are sent by Production, Sales, Support and Admin.' using errcode = '42501';
  end if;
end $$;

create function app.proof_json(f zil.order_proofs, p_private boolean default true) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', f.id, 'version', f.version, 'status', f.status, 'note', f.note, 'changes_note', f.changes_note, 'created_at', f.created_at, 'sent_at', f.sent_at, 'decided_at', f.decided_at,
    'document_id', f.document_id, 'filename', d.filename, 'content_type', d.content_type, 'sha256', d.sha256,
    'signed_document_id', (select q.document_id from app.sign_request q where q.id = f.sign_request_id and q.status = 'signed'),
    'signed_at', (select s.signed_at from app.signature s where s.sign_request_id = f.sign_request_id),
    'signed_name', (select s.signed_name from app.signature s where s.sign_request_id = f.sign_request_id))
  || case when p_private then jsonb_build_object('created_by_name', (select name from app.staff s where s.id = f.created_by), 'reminded_at', f.reminded_at,
    'link_status', (select q.status from app.sign_request q where q.id = f.sign_request_id), 'opened_at', (select q.opened_at from app.sign_request q where q.id = f.sign_request_id)) else '{}'::jsonb end
  from app.document d where d.id = f.document_id $$;

-- The fields merged into the artwork approval for one proof.
create function app.proof_fields(f zil.order_proofs) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('order_number', o.number, 'proof_version', f.version::text, 'customer_name', o.customer_name, 'proof_sha256', d.sha256,
    'items', (select string_agg(i.quantity || ' x ' || i.product_name || case when i.color <> '' then ' (' || i.color || ')' else '' end || ', ' || replace(i.print_method, '_', ' '), '; ' order by i.created_at, i.id)
              from zil.order_items i where i.order_id = o.id))
  from zil.orders o, app.document d where o.id = f.order_id and d.id = f.document_id $$;

-- Staff add a proof file the server stored and checked. p: order_id, storage_key, sha256, bytes, content_type, filename,
-- note. Earlier open proofs are replaced and their links closed. Returns the proof with what the sign request needs.
create function app.proof_add(p jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare o zil.orders; f zil.order_proofs; v_doc uuid; v_email text;
begin
  perform app.proof_may(p_staff);
  select * into o from zil.orders where id = (p ->> 'order_id')::uuid for update;
  if not found then raise exception 'That order does not exist.' using errcode = 'P0002'; end if;
  if o.status not in ('new', 'paid', 'in_production') then raise exception 'Proofs are sent before an order ships. This order is %.', replace(o.status, '_', ' ') using errcode = '22023'; end if;
  if coalesce(p ->> 'storage_key', '') !~ '^proofs/[0-9]{4}/[0-9]{2}/[0-9a-f-]{36}\.(png|jpg|pdf)$' then raise exception 'Upload the proof as a PNG, JPEG or PDF file.' using errcode = '22023'; end if;
  if coalesce(p ->> 'content_type', '') not in ('image/png', 'image/jpeg', 'application/pdf') then raise exception 'Upload the proof as a PNG, JPEG or PDF file.' using errcode = '22023'; end if;
  if length(coalesce(p ->> 'note', '')) > 1000 then raise exception 'Keep the note to the customer under 1,000 characters.' using errcode = '22023'; end if;
  select email into v_email from zil.customers where id = o.customer_id;
  v_doc := app.document_add(jsonb_build_object('kind', 'proof', 'subject', 'order:' || o.id, 'party_id', o.customer_id, 'storage_key', p ->> 'storage_key', 'sha256', lower(p ->> 'sha256'),
    'bytes', (p ->> 'bytes')::bigint, 'content_type', p ->> 'content_type', 'filename', left(coalesce(nullif(trim(p ->> 'filename'), ''), 'proof'), 120)));
  update app.sign_request q set status = 'void', closed_at = now(), closed_reason = 'replaced by a new proof'
    from zil.order_proofs x where x.order_id = o.id and x.sign_request_id = q.id and q.status = 'open';
  update zil.order_proofs set status = 'replaced' where order_id = o.id and status in ('draft', 'sent', 'changes');
  insert into zil.order_proofs (order_id, version, document_id, note, created_by)
  values (o.id, coalesce((select max(version) from zil.order_proofs where order_id = o.id), 0) + 1, v_doc, nullif(trim(p ->> 'note'), ''), p_staff) returning * into f;
  insert into zil.order_events (order_id, kind, staff_id, note) values (o.id, 'proof', p_staff, 'Proof ' || f.version || ' added');
  perform app.live_bump(array['orders']);
  return app.proof_json(f) || jsonb_build_object('order_id', o.id, 'signer_name', o.customer_name, 'signer_email', v_email, 'fields', app.proof_fields(f));
end $$;

-- Link a proof to the sign request the server made for it, and send it. The token comes from the server once (the
-- database keeps only its hash in app.sign_request) and goes to the customer in the email.
create function app.proof_send(p_proof uuid, p_sign_request uuid, p_token text, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare f zil.order_proofs; o zil.orders; q app.sign_request; v_email text;
begin
  perform app.proof_may(p_staff);
  select * into f from zil.order_proofs where id = p_proof for update;
  if not found then raise exception 'That proof does not exist.' using errcode = 'P0002'; end if;
  if f.status not in ('draft', 'sent') then raise exception 'This proof is closed. Add a new proof.' using errcode = '22023'; end if;
  select * into q from app.sign_request where id = p_sign_request;
  if not found or q.status <> 'open' or q.subject <> 'order:' || f.order_id or q.token_sha256 <> app.sha256_hex(p_token) then
    raise exception 'The sign link does not belong to this proof.' using errcode = '22023';
  end if;
  select * into o from zil.orders where id = f.order_id;
  select email into v_email from zil.customers where id = o.customer_id;
  update zil.order_proofs set status = 'sent', sign_request_id = q.id, sent_at = now(), reminded_at = null where id = f.id returning * into f;
  perform app.email_enqueue('customer_proof_ready', v_email, app.order_email_vars(o) || jsonb_build_object('proof_version', f.version, 'sign_token', p_token, 'proof_note', f.note),
    'transactional', 'proof_ready:' || f.id || ':' || q.id);
  insert into zil.order_events (order_id, kind, staff_id, note) values (o.id, 'proof_sent', p_staff, 'Proof ' || f.version || ' sent to the customer');
  perform app.activity_add('sent', 'proof', f.id::text, 'Proof ' || f.version || ' of order ' || o.number || ' sent', '/staff/orders/' || o.id || '#proofs', p_staff);
  perform app.live_bump(array['orders']);
  return jsonb_build_object('ok', true, 'version', f.version);
end $$;

-- The customer opens the order page and asks to review the open proof: the server makes a new sign link (the old one
-- closes) and links it here. Only the order's own token reaches this.
create function app.proof_open(p_order_token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select app.proof_json(f, false) || jsonb_build_object('order_id', o.id, 'signer_name', o.customer_name, 'signer_email', (select email from zil.customers c where c.id = o.customer_id), 'fields', app.proof_fields(f))
  from zil.orders o join zil.order_proofs f on f.order_id = o.id and f.status = 'sent'
  where o.token = p_order_token and length(p_order_token) >= 32 $$;

create function app.proof_relink(p_order_token text, p_proof uuid, p_sign_request uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare f zil.order_proofs; q app.sign_request;
begin
  select f2.* into f from zil.order_proofs f2 join zil.orders o on o.id = f2.order_id where f2.id = p_proof and o.token = p_order_token and f2.status = 'sent' for update of f2;
  if not found then raise exception 'This proof is not waiting for your approval.' using errcode = '22023'; end if;
  select * into q from app.sign_request where id = p_sign_request and status = 'open' and subject = 'order:' || f.order_id and created_by is null;
  if not found then raise exception 'The sign link does not belong to this proof.' using errcode = '22023'; end if;
  update zil.order_proofs set sign_request_id = q.id where id = f.id;
  return jsonb_build_object('ok', true);
end $$;

-- What the sign page shows beside the text when the link is for a proof: the file to look at.
create function app.proof_for_sign(p_token_sha256 text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('proof_id', f.id, 'version', f.version, 'status', f.status, 'note', f.note, 'order_number', o.number, 'order_token', o.token,
      'storage_key', d.storage_key, 'content_type', d.content_type, 'filename', d.filename)
  from app.sign_request q join zil.order_proofs f on f.sign_request_id = q.id join zil.orders o on o.id = f.order_id join app.document d on d.id = f.document_id
  where q.token_sha256 = p_token_sha256 $$;

-- The customer asks for changes in place of signing. The link closes; staff are told with the customer's words.
create function app.proof_request_changes(p_token_sha256 text, p_note text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare q app.sign_request; f zil.order_proofs; o zil.orders; v_note text := trim(coalesce(p_note, ''));
begin
  if length(v_note) < 3 then raise exception 'Tell us what to change.' using errcode = '22023'; end if;
  if length(v_note) > 2000 then raise exception 'Keep the changes under 2,000 characters.' using errcode = '22023'; end if;
  select * into q from app.sign_request where token_sha256 = p_token_sha256 for update;
  if not found then raise exception 'This link is not valid.' using errcode = 'P0002'; end if;
  select * into f from zil.order_proofs where sign_request_id = q.id for update;
  if not found or f.status <> 'sent' or q.status <> 'open' or q.expires_at <= now() then raise exception 'This proof is not waiting for an answer any more.' using errcode = '22023'; end if;
  update app.sign_request set status = 'declined', closed_at = now(), closed_reason = 'changes requested' where id = q.id;
  update zil.order_proofs set status = 'changes', changes_note = v_note, decided_at = now() where id = f.id returning * into f;
  select * into o from zil.orders where id = f.order_id;
  insert into zil.order_events (order_id, kind, note) values (o.id, 'proof_changes', 'Changes asked for proof ' || f.version || ': ' || left(v_note, 500));
  perform app.email_staff('staff_proof_changes', app.order_email_vars(o) || jsonb_build_object('order_id', o.id, 'proof_version', f.version, 'changes', left(v_note, 1000), 'customer_name', o.customer_name), 'proof_changes:' || f.id);
  insert into app.alert (staff_id, code, tier, title, body, url, grp)
  select f.created_by, 'proof_changes', 'normal', 'Changes asked on order ' || o.number, left(v_note, 200), '/staff/orders/' || o.id || '#proofs', 'orders' where f.created_by is not null;
  perform app.activity_add('changes', 'proof', f.id::text, 'Changes asked for proof ' || f.version || ' of order ' || o.number, '/staff/orders/' || o.id || '#proofs', null, 'Customer');
  perform app.live_bump(array['orders', 'alerts']);
  return jsonb_build_object('ok', true);
end $$;

-- A signed proof link approves the proof (whoever completes the signature, the database decides). A paid order then
-- goes into production.
create function app.proof_signed() returns trigger
language plpgsql security definer set search_path = '' as $$
declare f zil.order_proofs; o zil.orders;
begin
  select * into f from zil.order_proofs where sign_request_id = new.id for update;
  if not found or f.status <> 'sent' then return new; end if;
  update zil.order_proofs set status = 'approved', decided_at = now() where id = f.id returning * into f;
  select * into o from zil.orders where id = f.order_id for update;
  insert into zil.order_events (order_id, kind, note) values (o.id, 'proof_approved', 'Proof ' || f.version || ' approved and signed by ' || new.signer_name);
  if o.status = 'paid' then
    update zil.orders set status = 'in_production' where id = o.id returning * into o;
    insert into zil.order_events (order_id, kind, from_status, to_status, note) values (o.id, 'status', 'paid', 'in_production', 'Artwork approved');
  end if;
  perform app.email_staff('staff_proof_approved', app.order_email_vars(o) || jsonb_build_object('order_id', o.id, 'proof_version', f.version, 'customer_name', o.customer_name, 'in_production', o.status = 'in_production'), 'proof_approved:' || f.id);
  insert into app.alert (staff_id, code, tier, title, body, url, grp)
  select f.created_by, 'proof_approved', 'normal', 'Proof approved on order ' || o.number, o.customer_name || ' signed proof ' || f.version || '.', '/staff/orders/' || o.id || '#proofs', 'orders' where f.created_by is not null;
  perform app.activity_add('approved', 'proof', f.id::text, 'Proof ' || f.version || ' of order ' || o.number || ' approved', '/staff/orders/' || o.id || '#proofs', null, 'Customer');
  perform app.live_bump(array['orders', 'alerts']);
  return new;
end $$;
revoke all on function app.proof_signed() from public, anon, authenticated;
create trigger proof_signed after update of status on app.sign_request for each row when (new.status = 'signed' and old.status is distinct from 'signed') execute function app.proof_signed();

-- The tick: one reminder for a proof with no answer after the set days. It links to the order page, which makes a
-- fresh sign link (the first link's token is never stored).
create function app.proofs_tick() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s jsonb := app.setting('proof'); f zil.order_proofs; o zil.orders; n integer := 0;
begin
  for f in select * from zil.order_proofs where status = 'sent' and reminded_at is null and sent_at < now() - make_interval(days => coalesce((s ->> 'remind_after_days')::integer, 2)) for update skip locked loop
    select * into o from zil.orders where id = f.order_id;
    perform app.email_enqueue('customer_proof_reminder', (select email from zil.customers where id = o.customer_id), app.order_email_vars(o) || jsonb_build_object('proof_version', f.version), 'transactional', 'proof_reminder:' || f.id);
    update zil.order_proofs set reminded_at = now() where id = f.id;
    n := n + 1;
  end loop;
  return jsonb_build_object('reminded', n);
end $$;

-- Production needs the approved proof (setting proof.required_before_production).
select pg_temp.patch_fn('app.order_status_set(uuid, text, uuid, text, text)'::regprocedure,
  $o$  v_from := o.status;$o$,
  $n$  v_from := o.status;
  if p_status = 'in_production' and coalesce((app.setting('proof') ->> 'required_before_production')::boolean, true)
     and not exists (select 1 from zil.order_proofs f where f.order_id = p_id and f.status = 'approved') then
    raise exception 'Send a proof and wait for the customer to approve it before production starts.' using errcode = '22023';
  end if;$n$);

-- Documents of an order, for staff (every staff role) and for the customer by the order's token.
create function app.order_documents(p_order uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'kind', d.kind, 'filename', d.filename, 'content_type', d.content_type, 'bytes', d.bytes, 'created_at', d.created_at) order by d.created_at desc), '[]'::jsonb)
  from app.document d where d.subject = 'order:' || p_order $$;

create function app.order_document_file(p_order uuid, p_doc uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('storage_key', d.storage_key, 'content_type', d.content_type, 'filename', d.filename, 'sha256', d.sha256)
  from app.document d where d.id = p_doc and d.subject = 'order:' || p_order $$;

create function app.order_document_by_token(p_order_token text, p_doc uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select app.order_document_file(o.id, p_doc) from zil.orders o where o.token = p_order_token and length(p_order_token) >= 32 $$;

create function app.order_proofs_public(p_order_token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(app.proof_json(f, false) order by f.version desc), '[]'::jsonb)
  from zil.orders o join zil.order_proofs f on f.order_id = o.id where o.token = p_order_token and length(p_order_token) >= 32 and f.status <> 'draft' $$;

-- The staff order page in sections: items and artwork, proofs, payment, shipping, messages.
create or replace function app.order_detail(p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select app.order_json(o) || jsonb_build_object(
    'customer_phone', (select phone from zil.customers c where c.id = o.customer_id),
    'next', (select coalesce(jsonb_agg(t.to_status), '[]'::jsonb) from zil.status_transitions t where t.from_status = o.status and t.to_status not in ('paid', 'refunded')),
    'events', (select coalesce(jsonb_agg(jsonb_build_object('at', e.at, 'kind', e.kind, 'to', e.to_status, 'note', e.note, 'by', (select name from app.staff s where s.id = e.staff_id)) order by e.at desc, e.id desc), '[]'::jsonb)
               from zil.order_events e where e.order_id = o.id),
    'proofs', (select coalesce(jsonb_agg(app.proof_json(f) order by f.version desc), '[]'::jsonb) from zil.order_proofs f where f.order_id = o.id),
    'proof_required', coalesce((app.setting('proof') ->> 'required_before_production')::boolean, true),
    'documents', app.order_documents(o.id),
    'payments', (select coalesce(jsonb_agg(jsonb_build_object('kind', p.kind, 'amount_cents', p.amount_cents, 'method', p.method, 'at', p.at) order by p.at desc), '[]'::jsonb) from zil.payments p where p.order_id = o.id),
    'designs', (select coalesce(jsonb_agg(jsonb_build_object('item_id', i.id, 'product_name', i.product_name, 'design_key', i.design_key, 'render_key', i.render_key) order by i.created_at, i.id), '[]'::jsonb)
                from zil.order_items i where i.order_id = o.id and (i.design_key is not null or i.render_key is not null)))
  from zil.orders o where o.id = p_id $$;

select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    else raise exception 'That action is not available.'$o$,
  $n$    when 'staff_read:order_document' then return app.order_document_file((p ->> 'order_id')::uuid, (p ->> 'id')::uuid);
    when 'staff_do:proof_add' then return app.proof_add(p, p_staff);
    when 'staff_do:proof_send' then return app.proof_send((p ->> 'id')::uuid, (p ->> 'sign_request_id')::uuid, p ->> 'token', p_staff);
    else raise exception 'That action is not available.'$n$);

do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'app' and p.prokind = 'f' and p.prorettype <> 'trigger'::regtype
              and (p.proname like 'proof%' or p.proname like 'order_document%' or p.proname in ('order_proofs_public', 'order_detail')) loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;

update app.schema_marker set version = 21, applied_at = now();
