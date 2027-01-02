-- 0235 A new lead goes to one seller first, and only one person answers it (REQ-157).
--   * with two sellers or more, a new request is held for one of them for some minutes, then for the next, then it is open to all. By day only
--   * with one seller, or none, nothing waits: everybody sees it at once, as before
--   * who takes a lead has some time to make contact. Without an email, a text, a call or a quote it is open again, and everybody is told
--   * who answers a lead holds it for some minutes, so that no colleague answers it too. An Admin or Support may take over
-- Times are in Settings, group lead. 0 switches a part off.
-- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzz_lead_waves.sql
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

update zil.settings set value = value || '{"waves": 2, "wave_minutes": 10, "claim_minutes": 120, "answering_minutes": 10}'::jsonb,
  label = label || '. With two sellers or more: how many of them get a new request first, one after another, and for how many minutes each; how many minutes the person who took a lead has to make contact; and how many minutes a lead stays with the person who is answering it (0 switches each off)' where key = 'lead';

alter table app.lead add column offered_to uuid references app.staff (id) on delete set null, add column offered_until timestamptz, add column wave smallint not null default 0,
  add column answering_by uuid references app.staff (id) on delete set null, add column answering_at timestamptz;
create index lead_offered_to on app.lead (offered_to) where offered_to is not null;
create index lead_answering_by on app.lead (answering_by) where answering_by is not null;
create index lead_offered_until on app.lead (offered_until) where offered_until is not null;

-- who had it first, so that turns are fair and nobody gets the same lead twice
create table app.lead_offer (
  id       bigint generated always as identity primary key,
  lead_id  uuid not null references app.lead (id) on delete cascade,
  staff_id uuid not null references app.staff (id) on delete cascade,
  at       timestamptz not null default now(),
  ended    text check (ended in ('taken', 'passed', 'over')),
  unique (lead_id, staff_id)
);
create index lead_offer_staff on app.lead_offer (staff_id, at desc);
alter table app.lead_offer enable row level security;
revoke all on app.lead_offer from public, anon, authenticated, service_role;

create or replace function app.lead_opt(p_key text) returns integer language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce((app.setting('lead') ->> p_key)::integer, case p_key when 'capture_on' then 1 when 'capture_minutes' then 10 when 'follow_minutes' then 30 when 'keep_days' then 90 when 'finish_on' then 1 when 'finish_minutes' then 60
    when 'waves' then 2 when 'wave_minutes' then 10 when 'claim_minutes' then 120 when 'answering_minutes' then 10 end) $$;

create function app._lead_sellers() returns setof uuid language sql stable security definer set search_path = app, pg_temp as $$
  select s.id from app.staff s where s.role = 'sales' and s.active and s.suspended_at is null and not app._agent_is(s.id) $$;
create function app._clock(p timestamptz) returns text language sql stable set search_path = pg_catalog, pg_temp as $$
  select to_char(p at time zone 'America/Toronto', 'FMHH12:MI') || case when extract(hour from p at time zone 'America/Toronto') < 12 then ' a.m.' else ' p.m.' end $$;

-- ---- waves ---------------------------------------------------------------------------------------------------------------------------------
-- the next seller: one who is here now before one who is away, then who waited longest for a turn. Nobody left, or enough had it: open to all
create function app._lead_offer_next(p_lead uuid, p_now timestamptz) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare l app.lead; v_to uuid; v_until timestamptz := p_now + make_interval(mins => app.lead_opt('wave_minutes'));
begin
  select * into l from app.lead where id = p_lead for update;
  if l.wave < app.lead_opt('waves') then
    select s.id into v_to from app._lead_sellers() x(id) join app.staff s on s.id = x.id
     where not exists (select 1 from app.lead_offer o where o.lead_id = l.id and o.staff_id = s.id)
     order by coalesce(s.last_seen_at > p_now - interval '15 minutes', false) desc, (select max(o.at) from app.lead_offer o where o.staff_id = s.id) nulls first, s.name, s.id limit 1;
  end if;
  if v_to is null then
    update app.lead set offered_to = null, offered_until = null, wave = 100 where id = l.id;
  else
    update app.lead set offered_to = v_to, offered_until = v_until, wave = l.wave + 1 where id = l.id;
    insert into app.lead_offer (lead_id, staff_id, at) values (l.id, v_to, p_now);
    insert into app.alert (staff_id, code, tier, title, body, url, grp)
    values (v_to, 'lead_offered', 'urgent', 'A new lead is yours first', 'It is held for you until ' || app._clock(v_until) || ' Open it and press Take this lead.', '/staff/leads/' || l.id, 'leads');
  end if;
end $$;
-- an offer is over: taken, passed on, or its minutes are up
create function app._lead_offer_end(p_lead uuid, p_why text) returns void language sql security definer set search_path = app, pg_temp as $$
  update app.lead_offer set ended = p_why where lead_id = p_lead and ended is null;
  update app.alert set read_at = now() where code = 'lead_offered' and url = '/staff/leads/' || p_lead and read_at is null $$;

create function app.lead_waves(p_now timestamptz default now()) returns integer language plpgsql security definer set search_path = app, pg_temp as $$
declare l app.lead; n integer := 0; v_hour integer := extract(hour from p_now at time zone 'America/Toronto');
  v_on boolean := app.lead_opt('waves') > 0 and app.lead_opt('wave_minutes') > 0 and v_hour between 8 and 19 and (select count(*) from app._lead_sellers()) > 1;
begin
  for l in select * from app.lead x where x.owner_id is null and x.status = 'new' and (x.offered_until is not null and (x.offered_until <= p_now or not v_on)
              or v_on and x.wave = 0 and x.kind in ('quote', 'contact') and x.source <> 'unfinished_form' and x.last_contact_at is null and x.created_at > p_now - interval '1 hour') order by x.created_at for update skip locked loop
    perform app._lead_offer_end(l.id, 'over');
    if v_on then perform app._lead_offer_next(l.id, p_now); else update app.lead set offered_to = null, offered_until = null, wave = 100 where id = l.id; end if;
    n := n + 1;
  end loop;
  if n > 0 then perform app.live_bump(array['leads', 'alerts']); end if;
  return n;
end $$;
revoke all on function app.lead_waves(timestamptz) from public, anon, authenticated;
grant execute on function app.lead_waves(timestamptz) to service_role;

-- "Pass it on": the next person gets it now
create function app.lead_pass(p_lead uuid, p_staff uuid) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
begin
  perform 1 from app.lead where id = p_lead and offered_to = p_staff and offered_until > now() and owner_id is null for update;
  if not found then raise exception 'This lead is not held for you.' using errcode = '22023'; end if;
  perform app._lead_offer_end(p_lead, 'passed');
  perform app._lead_offer_next(p_lead, now());
  perform app.live_bump(array['leads', 'alerts']);
  return jsonb_build_object('ok', true);
end $$;

-- a lead somebody took, answered or closed is offered to nobody; contact ends the time to make contact
create function app.lead_hold_over() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if new.owner_id is not null or new.status <> 'new' then
    if new.offered_to is not null then perform app._lead_offer_end(new.id, case when new.owner_id = new.offered_to then 'taken' else 'over' end); end if;
    new.offered_to := null; new.offered_until := null;
  end if;
  if new.owner_id is null or new.status <> 'new' or new.last_contact_at is distinct from old.last_contact_at or (new.owner_id is distinct from old.owner_id and new.claim_until is not distinct from old.claim_until) then new.claim_until := null; end if;
  return new;
end $$;
create trigger lead_hold_over before update of owner_id, status, last_contact_at on app.lead for each row execute function app.lead_hold_over();

-- while it is held for one seller, it is not open for everybody: that alert comes when it is
select pg_temp.patch_fn('app.leads_unassigned_alert()'::regprocedure, $o$status = 'new' and alerted_at is null and$o$, $n$status = 'new' and alerted_at is null and (offered_until is null or offered_until < now()) and$n$);

-- ---- one person answers ------------------------------------------------------------------------------------------------------------------------
-- Everybody who writes to, calls, texts or quotes a lead passes here. Who starts holds it for some minutes, each step starts them again.
-- An agent never holds a lead and never writes while a person does.
create function app._lead_answering(p_lead uuid, p_staff uuid, p_take boolean default false) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare l app.lead; v_role text; v_who text; v_new boolean;
begin
  if p_lead is null or p_staff is null then return; end if;
  select * into l from app.lead where id = p_lead for update;
  if l.id is null then return; end if;
  select role into v_role from app.staff where id = p_staff;
  if v_role = 'sales' and l.owner_id is null and l.offered_until > now() and l.offered_to <> p_staff and not app._agent_is(p_staff) then
    select split_part(name, ' ', 1) into v_who from app.staff where id = l.offered_to;
    raise exception 'This lead is held for % until % After that it is open.', v_who, app._clock(l.offered_until) using errcode = '22023';
  end if;
  if l.answering_by <> p_staff and l.answering_at > now() - make_interval(mins => app.lead_opt('answering_minutes')) and not (p_take and v_role in ('admin', 'support')) then
    select split_part(name, ' ', 1) into v_who from app.staff where id = l.answering_by;
    raise exception '% is answering this lead since % One person answers, so nothing was sent.', v_who, app._clock(l.answering_at) using errcode = '22023';
  end if;
  if app._agent_is(p_staff) or app.lead_opt('answering_minutes') <= 0 then return; end if;
  v_new := l.answering_by is distinct from p_staff or l.answering_at < now() - make_interval(mins => app.lead_opt('answering_minutes'));
  update app.lead set answering_by = p_staff, answering_at = now() where id = l.id;
  if v_new then perform app.live_bump(array['leads']); end if;
end $$;
-- what a page calls when somebody starts to write, and the button of an Admin or Support who takes over
create function app.lead_answering(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_id uuid := (p ->> 'id')::uuid;
begin
  if current_setting('app.staff_role', true) not in ('admin', 'sales', 'support') then raise exception 'Leads are answered by Sales, Support and Admins.' using errcode = '42501'; end if;
  if not exists (select 1 from app.lead where id = v_id and app.lead_seen(owner_id)) then raise exception 'That lead does not exist.' using errcode = '22023'; end if;
  perform app._lead_answering(v_id, p_staff, coalesce(p ->> 'take', '') = 'yes');
  return jsonb_build_object('ok', true);
end $$;
-- the lead an email from a lead page or from the inbox is for
create function app._lead_of(p_id text) returns uuid language sql immutable set search_path = pg_catalog, pg_temp as $$
  select case when x ~ '^[0-9a-f]{8}-[0-9a-f-]{27}$' then x::uuid end from (select case when p_id like 'inbox:lead:%' then substr(p_id, 12) else p_id end as x) y $$;

select pg_temp.patch_fn('app.lead_email_send(uuid, jsonb)'::regprocedure, $o$  v_first := not exists$o$, $n$  perform app._lead_answering(app._lead_of(v_id), p_staff);
  v_first := not exists$n$);
select pg_temp.patch_fn('app.lead_answer(jsonb, uuid)'::regprocedure, $o$  if app.email_enqueue(case v_do$o$, $n$  perform app._lead_answering(l.id, p_staff);
  if app.email_enqueue(case v_do$n$);
select pg_temp.patch_fn('app.text_enqueue(jsonb, uuid)'::regprocedure, $o$  select split_part(name, ' ', 1) into v_name from app.staff where id = p_staff;$o$, $n$  if v_kind = 'lead' then perform app._lead_answering(v_id, p_staff); end if;
  select split_part(name, ' ', 1) into v_name from app.staff where id = p_staff;$n$);
select pg_temp.patch_fn('app.quote_save(jsonb, uuid)'::regprocedure, $o$  if coalesce(l.email, '') !~$o$, $n$  perform app._lead_answering(l.id, p_staff);
  if coalesce(l.email, '') !~$n$);
select pg_temp.patch_fn('app.quote_send(uuid, uuid)'::regprocedure, $o$  perform app.quote_opened(q);$o$, $n$  perform app._lead_answering(q.lead_id, p_staff);
  perform app.quote_opened(q);$n$);

select pg_temp.patch_fn('app.lead_call_log(jsonb, uuid)'::regprocedure, $o$  insert into zil.lead_notes$o$, $n$  perform app._lead_answering(l.id, p_by);
  insert into zil.lead_notes$n$);

-- ---- taking a lead -----------------------------------------------------------------------------------------------------------------------------
-- until when who took it may be silent. By night nobody loses a lead: it ends at ten in the morning. Where nobody else could take it, never
create function app._lead_claim_end(p_owner uuid, p_now timestamptz default now()) returns timestamptz language sql stable security definer set search_path = app, pg_temp as $$
  select case when app.lead_opt('claim_minutes') > 0 and exists (select 1 from app._lead_sellers() x(id) where x.id <> p_owner) then
    case when l::time < '10:00' then (l::date + time '10:00') at time zone 'America/Toronto' when l::time >= '20:00' then (l::date + 1 + time '10:00') at time zone 'America/Toronto' else l at time zone 'America/Toronto' end end
    from (select (p_now + make_interval(mins => app.lead_opt('claim_minutes'))) at time zone 'America/Toronto' as l) x $$;
-- nothing of the one who took it yet: no text, no press on Call, no quote they work on, and they are not writing now. An email, a saved call and an answer are contact
create function app._lead_idle(l app.lead) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select not (coalesce(l.answering_by = l.owner_id, false) and l.answering_at > now() - make_interval(mins => greatest(app.lead_opt('answering_minutes'), 1)))
     and not exists (select 1 from zil.text_outbox t where t.about_kind = 'lead' and t.about_id = l.id and t.staff_id = l.owner_id and t.created_at >= l.assigned_at)
     and not exists (select 1 from app.audit_log c where c.actor = l.owner_id::text and c.at >= l.assigned_at and c.action = 'phone.called' and c.subject = 'lead:' || l.id)
     and not exists (select 1 from zil.quotes q where q.lead_id = l.id and q.updated_at >= l.assigned_at) $$;
create function app._lead_freed(l app.lead, p_now timestamptz) returns void language plpgsql security definer set search_path = app, pg_temp as $$
begin
  update app.todo set done_at = now() where source = 'lead:' || l.id and assignee_staff_id = l.owner_id and done_at is null;
  insert into app.alert (staff_id, code, tier, title, body, url, grp)
  values (l.owner_id, 'lead_freed', 'normal', 'A lead you took is open again', 'Nobody made contact in time, so a colleague may take it now.', '/staff/leads/' || l.id, 'leads');
  update app.lead set owner_id = null, assigned_at = null, claim_until = null, follow_up_at = p_now, wave = 100, alerted_at = null, alert_count = 0, updated_at = now() where id = l.id;
end $$;
select pg_temp.patch_fn('app.lead_follow(timestamptz)'::regprocedure, $o$for l in update app.lead set owner_id = null, claim_until = null, follow_up_at = p_now where claim_until < p_now and last_contact_at is null returning * loop$o$,
  $n$for l in select x.* from app.lead x where x.claim_until < p_now and x.last_contact_at is null and x.owner_id is not null and app._lead_idle(x) for update skip locked loop
    perform app._lead_freed(l, p_now);$n$);
select pg_temp.patch_fn('app.lead_todo(uuid, text)'::regprocedure, $o$'They began the ' || app.lead_form_name(l.detail ->> 'form') || ' and did not send it.'$o$,
  $n$case when l.source = 'unfinished_form' then 'They began the ' || app.lead_form_name(l.detail ->> 'form') || ' and did not send it.' else 'Nobody has made contact yet. Take it, then call or write.' end$n$);

select pg_temp.patch_fn('app.lead_assign(uuid, uuid, uuid)'::regprocedure, $o$  update app.lead set owner_id = p_owner, assigned_at = case when p_owner is null then null else now() end, updated_at = now() where id = p_lead;$o$,
  $n$  -- a seller takes what is open, or held for them, and not what a colleague is answering. Who gives a lead to somebody decides
  if current_setting('app.staff_role', true) = 'sales' then perform app._lead_answering(p_lead, p_by); end if;
  update app.lead set owner_id = p_owner, assigned_at = case when p_owner is null then null else now() end, updated_at = now(),
    claim_until = case when p_owner is not null and last_contact_at is null and status = 'new' then app._lead_claim_end(p_owner) end where id = p_lead;$n$);

-- ---- what the pages show -----------------------------------------------------------------------------------------------------------------------
select pg_temp.patch_fn('app.lead_json(app.lead)'::regprocedure, $o$'heat', app.lead_heat(l),$o$, $n$'heat', app.lead_heat(l),
    'held', case when l.owner_id is null and l.offered_until > now() then jsonb_build_object('name', (select split_part(s.name, ' ', 1) from app.staff s where s.id = l.offered_to), 'mine', l.offered_to::text = current_setting('app.staff_id', true), 'until', l.offered_until) end,
    'claim_until', case when l.owner_id is not null and l.last_contact_at is null then l.claim_until end,
    'answering', case when l.answering_at > now() - make_interval(mins => app.lead_opt('answering_minutes')) then jsonb_build_object('name', (select split_part(s.name, ' ', 1) from app.staff s where s.id = l.answering_by), 'mine', l.answering_by::text = current_setting('app.staff_id', true), 'since', l.answering_at) end,$n$);
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    when 'staff_do:lead_email_add' then$o$, $n$    when 'staff_do:lead_pass' then return app.lead_pass((p ->> 'id')::uuid, p_staff);
    when 'staff_do:lead_answering' then return app.lead_answering(p, p_staff);
    when 'staff_do:lead_email_add' then$n$);

do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'app'::regnamespace and p.proname in ('_lead_sellers', '_clock', '_lead_offer_next', '_lead_offer_end', 'lead_pass', 'lead_hold_over', '_lead_answering', 'lead_answering', '_lead_of', '_lead_claim_end', '_lead_idle', '_lead_freed') loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;
update app.schema_marker set version = 235, applied_at = now();
