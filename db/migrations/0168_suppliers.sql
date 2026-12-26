-- 0168 Suppliers (REQ-112; reference platform REQ-1340, REQ-1360, REQ-1374). Three things for print shops and other suppliers:
--   1. Guided steps: a shop sees the one thing to do now, why and how long it takes. A step that waits on the shop is reminded by email
--      after 2, 5 and 10 days; after the last one Production gets a To-do to call.
--   2. Supplier prices side by side: blanks and print work, from an email, a PDF or by hand, confirmed by a person.
--   3. First choice: an Admin picks the shop that gets a new job first when it can print it. A shop chosen by hand stays.
-- locks-ok: a few dozen print shops at most, so the file ends in milliseconds: one new column without a rewrite and one row per shop.
-- docs/changes/2026-12-26-0168_suppliers.md. Test: db/tests/99_zzzzzzzzzz_suppliers.sql.
create or replace function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- ================================================================ 1. guided steps, from the kit: steps.sql.tmpl
-- The owner or supplier step pipeline (kit steps; reference platform release 50, 4510 to 4513): onboarding as one
-- guided pipeline per subject (a property, a listing, a supplier), with one next action for the right person, nudges,
-- stall alerts and an Admin override. Built for marketplaces with owners or listers.
--   app.step_flow      one row a pipeline: its title, on, the days a stage may wait before it stalls (3)
--   app.step_def       the stages of a flow in order, with who acts (owner, sales, ops, admin), the action in the owner's
--                      and in staff's words, what to bring, where, the expected time and the call script (wording an Admin
--                      may change: a table, not code)
--   app.step_pipeline  one row a subject: its owner, the stage and since when, who was told, nudges, stalled
--   app.step_override  an Admin marks a stage done or not needed (or takes that back), with a note; audited by the business
-- The business answers what is true with its own function, defined after this template:
--   app.step_facts(flow text, subject uuid) returns jsonb
--     {"owner_id": uuid, "name": "the subject's name", "owner_name": "...", "codes": {"<code>": {"done": bool, "needed": bool,
--      "items": [{"label": "...", "done": bool}], "href": "/where/to/act"}}}
--   app.step_subjects(flow text) returns setof uuid      the subjects in the pipeline now
-- Functions (the server role alone, through the business's door):
--   app.step_track(flow, subject)        every stage done, current, later or not needed; the current one's actor, action,
--                                        blockers (its items not done) and days in stage
--   app.step_sweep()                     every flow: the pipeline rows kept current; returns the notices to send, each
--                                        once: your_turn (the owner), staff_turn (a To do for sales, ops or an Admin),
--                                        stalled (the Admins, after stall_days), listed (every stage done)
--   app.step_board(flow)                 every subject by stage, days in stage, the next action and whose it is
--   app.step_nudge(flow, subject, by)    a nudge was sent (the business sends it); counted
--   app.step_override_set(flow, subject, code, status, note, by)
create table app.step_flow (
  flow        text primary key check (flow ~ '^[a-z][a-z_]{2,30}$'),
  title       text not null check (char_length(title) between 3 and 80),
  enabled     boolean not null default true,
  stall_days  int not null default 3 check (stall_days between 1 and 60),
  updated_at  timestamptz not null default now()
);
create table app.step_def (
  flow          text not null references app.step_flow on delete cascade,
  code          text not null check (code ~ '^[a-z][a-z_]{1,30}$'),
  label         text not null check (char_length(label) between 3 and 80),
  sort          int not null,
  actor         text not null check (actor in ('owner', 'sales', 'ops', 'admin')),
  owner_action  text not null check (char_length(owner_action) between 3 and 300),
  staff_action  text not null check (char_length(staff_action) between 3 and 300),
  bring         text check (char_length(bring) <= 300),
  where_text    text check (char_length(where_text) <= 300),
  expected      text not null check (char_length(expected) between 3 and 80),
  call_script   text not null check (char_length(call_script) between 10 and 600),
  updated_at    timestamptz not null default now(),
  primary key (flow, code),
  unique (flow, sort)
);
create table app.step_pipeline (
  flow           text not null references app.step_flow on delete cascade,
  subject_id     uuid not null,
  owner_id       uuid,
  stage          text,
  actor          text check (actor in ('owner', 'sales', 'ops', 'admin')),
  since          timestamptz not null default now(),
  told_stage     text,
  stalled_stage  text,
  nudges         int not null default 0,
  last_nudge_at  timestamptz,
  done_at        timestamptz,
  updated_at     timestamptz not null default now(),
  primary key (flow, subject_id)
);
create index step_pipeline_owner_idx on app.step_pipeline (owner_id);
create index step_pipeline_stage_idx on app.step_pipeline (flow, stage, since);
create table app.step_override (
  flow        text not null,
  subject_id  uuid not null,
  code        text not null,
  status      text not null check (status in ('done', 'not_needed')),
  note        text not null check (char_length(btrim(note)) between 3 and 300),
  by_staff    uuid,
  at          timestamptz not null default now(),
  primary key (flow, subject_id, code),
  foreign key (flow, code) references app.step_def on delete cascade
);
create index step_override_code_idx on app.step_override (flow, code);
create index step_override_by_idx on app.step_override (by_staff);
alter table app.step_flow enable row level security;
alter table app.step_def enable row level security;
alter table app.step_pipeline enable row level security;
alter table app.step_override enable row level security;
revoke all on app.step_flow, app.step_def, app.step_pipeline, app.step_override from public, anon, authenticated;

set local check_function_bodies = off;

create function app.step_track(p_flow text, p_subject uuid) returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare f app.step_flow; fx jsonb; d app.step_def; o app.step_override; c jsonb; st text; cur app.step_def; stages jsonb := '[]'; n_done int := 0; n_all int := 0; p app.step_pipeline;
  v_items jsonb; v_block jsonb;
begin
  select * into f from app.step_flow where flow = p_flow;
  if f.flow is null then raise exception 'No such pipeline.' using errcode = 'P0001'; end if;
  fx := app.step_facts(p_flow, p_subject);
  if fx is null then raise exception 'No such subject.' using errcode = 'P0001'; end if;
  select * into p from app.step_pipeline where flow = p_flow and subject_id = p_subject;
  for d in select * from app.step_def where flow = p_flow order by sort loop
    c := coalesce(fx -> 'codes' -> d.code, '{}');
    select * into o from app.step_override where flow = p_flow and subject_id = p_subject and code = d.code;
    v_items := coalesce(c -> 'items', '[]');
    st := case when o.status = 'not_needed' or (o.status is null and (c ->> 'needed')::boolean is false) then 'not_needed'
               when o.status = 'done' or coalesce((c ->> 'done')::boolean, false) then 'done'
               when cur.code is null then 'current' else 'todo' end;
    if st = 'current' then cur := d; end if;
    if st <> 'not_needed' then n_all := n_all + 1; end if;
    if st = 'done' then n_done := n_done + 1; end if;
    select coalesce(jsonb_agg(i ->> 'label'), '[]') into v_block from jsonb_array_elements(v_items) i where st = 'current' and not coalesce((i ->> 'done')::boolean, false);
    stages := stages || jsonb_build_object('code', d.code, 'label', d.label, 'state', st, 'actor', d.actor, 'owner_action', d.owner_action, 'staff_action', d.staff_action,
      'bring', d.bring, 'where', d.where_text, 'expected', d.expected, 'call_script', d.call_script, 'items', v_items, 'href', c ->> 'href', 'blockers', v_block,
      'override', case when o.status is not null then jsonb_build_object('status', o.status, 'note', o.note, 'at', o.at) end);
  end loop;
  return jsonb_build_object('flow', p_flow, 'title', f.title, 'subject_id', p_subject, 'name', fx ->> 'name', 'owner_id', fx ->> 'owner_id', 'owner_name', fx ->> 'owner_name',
    'stages', stages, 'stage', cur.code, 'actor', cur.actor, 'done', n_done, 'total', n_all, 'stall_days', f.stall_days,
    'since', coalesce(case when p.stage is not distinct from cur.code then p.since end, now()),
    'days_in_stage', coalesce(case when p.stage is not distinct from cur.code then floor(extract(epoch from now() - p.since) / 86400)::int end, 0),
    'nudges', coalesce(p.nudges, 0), 'last_nudge_at', p.last_nudge_at);
end $$;

create function app.step_sweep() returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare f app.step_flow; s uuid; t jsonb; p app.step_pipeline; v_out jsonb := '[]'; v_stage text; v_actor text;
begin
  for f in select * from app.step_flow where enabled loop
    for s in select x from app.step_subjects(f.flow) x loop
      t := app.step_track(f.flow, s);
      v_stage := t ->> 'stage'; v_actor := t ->> 'actor';
      select * into p from app.step_pipeline where flow = f.flow and subject_id = s for update;
      if p.flow is null then
        insert into app.step_pipeline (flow, subject_id, owner_id, stage, actor) values (f.flow, s, (t ->> 'owner_id')::uuid, v_stage, v_actor) returning * into p;
      elsif p.stage is distinct from v_stage then
        update app.step_pipeline set stage = v_stage, actor = v_actor, since = now(), stalled_stage = null, updated_at = now(),
          owner_id = (t ->> 'owner_id')::uuid, done_at = case when v_stage is null then now() end where flow = f.flow and subject_id = s returning * into p;
      end if;
      if v_stage is null then
        if p.told_stage is distinct from '__listed' then
          update app.step_pipeline set told_stage = '__listed' where flow = f.flow and subject_id = s;
          v_out := v_out || jsonb_build_object('kind', 'listed', 'flow', f.flow, 'subject', s, 'owner_id', t ->> 'owner_id', 'name', t ->> 'name');
        end if;
        continue;
      end if;
      if p.told_stage is distinct from v_stage then
        update app.step_pipeline set told_stage = v_stage where flow = f.flow and subject_id = s;
        v_out := v_out || jsonb_build_object('kind', case when v_actor = 'owner' then 'your_turn' else 'staff_turn' end, 'flow', f.flow, 'subject', s,
          'owner_id', t ->> 'owner_id', 'name', t ->> 'name', 'stage', v_stage, 'actor', v_actor,
          'action', (select case when v_actor = 'owner' then x ->> 'owner_action' else x ->> 'staff_action' end from jsonb_array_elements(t -> 'stages') x where x ->> 'code' = v_stage));
      end if;
      if p.since < now() - make_interval(days => f.stall_days) and p.stalled_stage is distinct from v_stage then
        update app.step_pipeline set stalled_stage = v_stage where flow = f.flow and subject_id = s;
        v_out := v_out || jsonb_build_object('kind', 'stalled', 'flow', f.flow, 'subject', s, 'owner_id', t ->> 'owner_id', 'name', t ->> 'name', 'stage', v_stage, 'actor', v_actor,
          'days', floor(extract(epoch from now() - p.since) / 86400)::int);
      end if;
    end loop;
  end loop;
  return v_out;
end $$;

create function app.step_board(p_flow text) returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('flow', f.flow, 'title', f.title, 'stall_days', f.stall_days,
    'stages', coalesce((select jsonb_agg(jsonb_build_object('code', d.code, 'label', d.label, 'actor', d.actor, 'expected', d.expected, 'call_script', d.call_script) order by d.sort) from app.step_def d where d.flow = f.flow), '[]'),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('subject_id', p.subject_id, 'owner_id', p.owner_id, 'stage', p.stage, 'actor', p.actor, 'since', p.since,
        'days_in_stage', floor(extract(epoch from now() - p.since) / 86400)::int, 'stalled', p.stage is not null and p.since < now() - make_interval(days => f.stall_days),
        'nudges', p.nudges, 'last_nudge_at', p.last_nudge_at, 'done_at', p.done_at,
        'next_action', (select case when d.actor = 'owner' then d.owner_action else d.staff_action end from app.step_def d where d.flow = p.flow and d.code = p.stage))
        order by p.stage is null, p.since) from app.step_pipeline p where p.flow = f.flow), '[]'))
  from app.step_flow f where f.flow = p_flow
$$;

create function app.step_nudge(p_flow text, p_subject uuid, p_by uuid) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare p app.step_pipeline;
begin
  select * into p from app.step_pipeline where flow = p_flow and subject_id = p_subject for update;
  if p.flow is null or p.stage is null then raise exception 'Nothing is waiting on this one.' using errcode = 'P0001'; end if;
  if p.actor <> 'owner' then raise exception 'This step waits for us, not for the print shop.' using errcode = 'P0001'; end if;
  if p.last_nudge_at > now() - interval '20 hours' then raise exception 'A reminder went out in the last day. Wait before sending another.' using errcode = 'P0001'; end if;
  update app.step_pipeline set nudges = nudges + 1, last_nudge_at = now(), updated_at = now() where flow = p_flow and subject_id = p_subject returning * into p;
  return app.step_track(p_flow, p_subject) || jsonb_build_object('nudged_by', p_by);
end $$;

create function app.step_override_set(p_flow text, p_subject uuid, p_code text, p_status text, p_note text, p_by uuid) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if not exists (select 1 from app.step_def where flow = p_flow and code = p_code) then raise exception 'No such stage.' using errcode = 'P0001'; end if;
  if p_status is null then
    delete from app.step_override where flow = p_flow and subject_id = p_subject and code = p_code;
  else
    if p_status not in ('done', 'not_needed') then raise exception 'A stage is marked done or not needed.' using errcode = 'P0001'; end if;
    if char_length(btrim(coalesce(p_note, ''))) < 3 then raise exception 'Write why (it is kept with the stage).' using errcode = 'P0001'; end if;
    insert into app.step_override (flow, subject_id, code, status, note, by_staff) values (p_flow, p_subject, p_code, p_status, btrim(p_note), p_by)
    on conflict (flow, subject_id, code) do update set status = excluded.status, note = excluded.note, by_staff = excluded.by_staff, at = now();
  end if;
  return app.step_track(p_flow, p_subject);
end $$;

revoke all on function app.step_track(text, uuid), app.step_sweep(), app.step_board(text), app.step_nudge(text, uuid, uuid),
  app.step_override_set(text, uuid, text, text, text, uuid) from public, anon, authenticated;
grant execute on function app.step_track(text, uuid), app.step_sweep(), app.step_board(text), app.step_nudge(text, uuid, uuid),
  app.step_override_set(text, uuid, text, text, text, uuid) to service_role;
grant select, insert, update, delete on app.step_flow, app.step_def, app.step_pipeline, app.step_override to service_role;
-- ================================================================ from the kit: step-reminders.sql.tmpl
-- Guided steps without a phone call (kit steps; reference platform REQ-1374): on top of steps.sql.tmpl, also in a database that
-- has had it for a while. A stage says why it matters, and a stage that waits on the owner or supplier is reminded after a few
-- days. A person gets a To do only when the last reminder did not help.
--   app.step_def.why                   why this stage matters, in the owner's words; step_track gives it with the stage
--   app.step_reminders(flow, days)     the reminders to send now, each once: {"flow","subject","owner_id","name","stage","action","why","n","last"}
--                                      last: this was the last one, so the business opens its To do with it
-- Between 9 am and 6 pm, one reminder a day per owner (a nudge by staff counts, and a nudge waits a day after a reminder), never for a subject that left the pipeline. After
-- a pause of the site one reminder goes out, not all it missed. Placeholder: America/Toronto. Needs pg_temp.patch_fn (patch-fn.sql.tmpl).
alter table app.step_def add column why text check (char_length(why) <= 300);
alter table app.step_pipeline add column reminders int not null default 0, add column reminded_since timestamptz, add column last_reminder_at timestamptz;   -- the count holds for the wait that began at reminded_since
-- who waits already: only the days still to come count, so nobody gets an old reminder on the first day
update app.step_pipeline p set reminded_since = p.since, reminders = (select count(*) from unnest('{2,5,10}'::int[]) d where p.since <= now() - make_interval(days => d)) where p.stage is not null;
select pg_temp.patch_fn('app.step_nudge(text, uuid, uuid)'::regprocedure, 'p.last_nudge_at > now()', 'greatest(p.last_nudge_at, p.last_reminder_at) > now()');
select pg_temp.patch_fn('app.step_track(text, uuid)'::regprocedure, $o$'bring', d.bring,$o$, $n$'why', d.why, 'bring', d.bring,$n$);

create function app.step_reminders(p_flow text, p_days int[] default '{2,5,10}', p_now timestamptz default now()) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare p app.step_pipeline; d app.step_def; n int; v_out jsonb := '[]'; v_seen uuid[] := '{}';
begin
  if extract(hour from p_now at time zone 'America/Toronto') not between 9 and 17 then return v_out; end if;
  for p in select x.* from app.step_pipeline x join app.step_flow f on f.flow = x.flow and f.enabled
            where x.flow = p_flow and x.actor = 'owner' and x.stage is not null and x.owner_id is not null and x.subject_id in (select s from app.step_subjects(p_flow) s) order by x.since for update of x loop
    n := (select count(*) from unnest(p_days) u where p.since <= p_now - make_interval(days => u));
    continue when n <= case when p.reminded_since = p.since then p.reminders else 0 end or p.owner_id = any (v_seen)
      or exists (select 1 from app.step_pipeline o where o.owner_id = p.owner_id and greatest(o.last_nudge_at, o.last_reminder_at) > p_now - interval '20 hours')
      or app.step_track(p_flow, p.subject_id) ->> 'stage' is distinct from p.stage;   -- done since the last sweep
    select * into d from app.step_def where flow = p_flow and code = p.stage;
    update app.step_pipeline set reminders = n, reminded_since = since, last_reminder_at = p_now, updated_at = now() where flow = p_flow and subject_id = p.subject_id;
    v_seen := v_seen || p.owner_id;
    v_out := v_out || jsonb_build_object('flow', p_flow, 'subject', p.subject_id, 'owner_id', p.owner_id, 'name', app.step_facts(p_flow, p.subject_id) ->> 'name', 'stage', p.stage,
      'action', d.owner_action, 'why', d.why, 'n', n, 'last', n >= cardinality(p_days));
  end loop;
  return v_out;
end $$;
revoke all on function app.step_reminders(text, int[], timestamptz) from public, anon, authenticated;
grant execute on function app.step_reminders(text, int[], timestamptz) to service_role;
-- ================================================================ the steps of a print shop
insert into app.step_flow (flow, title, stall_days) values ('shop', 'Print shops joining', 3);
insert into app.step_def (flow, code, label, sort, actor, owner_action, staff_action, bring, expected, call_script, why) values
  ('shop', 'application', 'Application checked', 1, 'admin', 'We are reading your application', 'Read the application, then approve or decline it', null, 'About one business day', 'Hi {{first_name}}, thank you for applying to print for us. Do you have two minutes for a few questions?', 'You get an email as soon as we have decided.'),
  ('shop', 'profile', 'Methods, rates and address', 2, 'owner', 'Add your methods, rates and delivery address', 'Help the shop fill in its profile, or fill it in for them here', 'Your price for one piece, for each print method', '10 minutes', 'Hi {{first_name}}, your shop is approved. I can fill in your methods and rates with you now: what do you charge for one piece?', 'We match each job to a shop by method and price, and we ship the blanks to your address.'),
  ('shop', 'agreement', 'Partner agreement signed', 3, 'owner', 'Read and sign the partner agreement', 'Call the shop and answer what holds them back from signing', null, '5 minutes', 'Hi {{first_name}}, the partner agreement is in your shop portal. Shall we open it together? Tell me what is not clear.', 'It says what you are paid and when. Your shop can get jobs as soon as it is signed.'),
  ('shop', 'active', 'Shop is active', 4, 'admin', 'We are switching your shop on', 'Everything is in. Activate the shop on its page', null, 'About one business day', 'Hi {{first_name}}, everything is in. We are switching your shop on today.', 'You get an email when you are live.'),
  ('shop', 'bank', 'Bank account added', 5, 'owner', 'Add your bank account', 'Call the shop: without a bank account we cannot pay it', 'Your bank details', '3 minutes', 'Hi {{first_name}}, your shop is live. Add your bank account under Payouts, so we can pay you for finished jobs. You type it yourself: I never ask for it by phone.', 'We pay you there for every job you ship.');

create function app.step_subjects(p_flow text) returns setof uuid language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select id from zil.print_shops where p_flow = 'shop' and status in ('applied', 'approved', 'active') $$;
create function app.step_facts(p_flow text, p_subject uuid) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('owner_id', s.id, 'name', s.name, 'owner_name', coalesce(nullif(btrim(s.contact_name), ''), s.name), 'codes', jsonb_build_object(
    'application', jsonb_build_object('done', s.status <> 'applied'),
    'profile', jsonb_build_object('done', cardinality(s.capabilities) > 0 and x.rates and x.address, 'href', '/shop/profile', 'items', jsonb_build_array(
      jsonb_build_object('label', 'The print methods you offer', 'done', cardinality(s.capabilities) > 0), jsonb_build_object('label', 'Your rate for each method', 'done', x.rates),
      jsonb_build_object('label', 'The address where we send the blanks', 'done', x.address))),
    'agreement', jsonb_build_object('done', s.agreement_signed_at is not null, 'href', '/shop/agreement'),
    'active', jsonb_build_object('done', s.status in ('active', 'paused', 'ended')),
    'bank', jsonb_build_object('done', exists (select 1 from app.payout_bank b where b.party_id = s.id and b.is_current) or exists (select 1 from app.connect_account a where a.party_id = s.id and a.payouts_enabled), 'href', '/shop/payouts')))
  from zil.print_shops s cross join lateral (select exists (select 1 from zil.print_shop_rates r where r.shop_id = s.id) as rates, coalesce(s.address ->> 'line1', '') <> '' and s.province is not null as address) x
  where p_flow = 'shop' and s.id = p_subject $$;

-- the shop reads its own steps; what staff say to each other stays with staff
create function app.shop_steps(p_shop uuid) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select t || jsonb_build_object('stages', (select jsonb_agg(x || '{"staff_action": "", "call_script": "", "override": null}' order by n) from jsonb_array_elements(t -> 'stages') with ordinality e(x, n)))
    from (select app.step_track('shop', s.id) t from zil.print_shops s where s.id = p_shop and s.status in ('applied', 'approved', 'active')) y $$;
select pg_temp.patch_fn('app.shop_home(uuid)'::regprocedure, $o$'payout_account', (select$o$, $n$'steps', app.shop_steps(s.id), 'payout_account', (select$n$);

create function app.shop_step_mail(p jsonb, p_key text) returns uuid language sql security definer set search_path = pg_catalog, pg_temp as $$
  select app.email_enqueue('shop_step_reminder', s.email, jsonb_build_object('shop_name', s.name, 'first_name', split_part(coalesce(s.contact_name, ''), ' ', 1), 'action', p ->> 'action', 'why', p ->> 'why', 'time', d.expected, 'href', app.step_facts('shop', s.id) #>> array['codes', d.code, 'href']),
      'transactional', 'shop_step:' || s.id || ':' || d.code || ':' || p_key)
    from zil.print_shops s, app.step_def d where s.id = (p ->> 'subject')::uuid and d.flow = 'shop' and d.code = p ->> 'stage' $$;
-- once an hour: the steps kept current, the reminders, and the To-dos that open and close with them
create function app.shop_steps_tick(p_now timestamptz default now()) returns integer language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare n jsonb; v integer := 0;
begin
  perform app.step_sweep();
  -- read from where each shop stands, not from what the sweep says once: a reminder sent by hand sweeps too. A test shop makes no To do.
  insert into app.todo (title, priority, source, kind, role, url, object_id, detail)
    select 'Activate ' || s.name, 2, 'shop_active:' || s.id || ':active', 'print_shop', 'admin', '/staff/print-shops/' || s.id, s.id::text, 'The agreement is signed, and the methods, rates and address are in.'
      from app.step_pipeline p join zil.print_shops s on s.id = p.subject_id and s.status = 'approved' and not s.is_test
     where p.flow = 'shop' and p.stage = 'active' and not exists (select 1 from app.todo where source = 'shop_active:' || s.id || ':active' and done_at is null);
  for n in select * from jsonb_array_elements(app.step_reminders('shop', '{2,5,10}', p_now)) loop
    if app.shop_step_mail(n, 'r' || (n ->> 'n') || ':' || to_char(p_now, 'YYYYMMDD')) is not null then v := v + 1; end if;
    if (n ->> 'last')::boolean and not (select is_test from zil.print_shops where id = (n ->> 'subject')::uuid) then
      insert into app.todo (title, priority, source, kind, role, url, object_id, detail)
        select 'Call ' || (n ->> 'name') || ': ' || lower(left(d.label, 1)) || substr(d.label, 2), 2, 'shop_step:' || (n ->> 'subject') || ':' || d.code, 'print_shop', 'production', '/staff/print-shops/' || (n ->> 'subject'), n ->> 'subject', 'Three emails did not help. ' || d.staff_action || '.'
          from app.step_def d where d.flow = 'shop' and d.code = n ->> 'stage' and not exists (select 1 from app.todo where source = 'shop_step:' || (n ->> 'subject') || ':' || d.code and done_at is null);
    end if;
  end loop;
  update app.todo t set done_at = now() where t.done_at is null and t.source ~ '^shop_(step|active):' and not exists (select 1 from app.step_pipeline p join zil.print_shops s on s.id = p.subject_id and s.status in ('applied', 'approved', 'active')
    where p.flow = 'shop' and p.subject_id::text = split_part(t.source, ':', 2) and p.stage = split_part(t.source, ':', 3));
  perform app.live_bump(array['todos']);
  return v;
end $$;
insert into zil.notice_kind (template, urgent, topic, title, body, link, text_body) values
  ('shop_step_reminder', false, 'account', 'Your next step', '{action}', '/shop', null);
insert into app.todo_rule (src, role, admin_only) values ('shop_active', 'admin', 'Only an Admin makes a print shop active.');
-- staff send the reminder of now by hand, once a day
create function app.shop_step_nudge(p_id uuid, p_staff uuid) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare t jsonb; s jsonb;
begin
  if not exists (select 1 from zil.print_shops where id = p_id and status in ('applied', 'approved', 'active')) then raise exception 'That print shop is not being set up.' using errcode = '22023'; end if;
  perform app.step_sweep();
  t := app.step_nudge('shop', p_id, p_staff);
  s := (select x from jsonb_array_elements(t -> 'stages') x where x ->> 'code' = t ->> 'stage');
  perform app.shop_step_mail(jsonb_build_object('subject', p_id, 'stage', t ->> 'stage', 'action', s ->> 'owner_action', 'why', s ->> 'why'), 'n:' || to_char(now(), 'YYYYMMDDHH24MI'));
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'print_shop.nudge', p_id::text, jsonb_build_object('step', t ->> 'stage'));
  perform app.live_bump(array['fulfilment']);
  return jsonb_build_object('ok', true);
end $$;

-- ================================================================ 2. supplier prices
create function app.sourcing_may(p_role text) returns boolean language sql immutable set search_path = pg_catalog, pg_temp as $$ select p_role in ('admin', 'production', 'finance') $$;
create function app.sourcing_known() returns table (kind text, ref uuid, name text, contact_name text, contact_email text, contact_phone text) language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select 'blanks', b.id, b.name, b.contact_name, b.order_email, b.phone from zil.blank_providers b where b.active
  union all select 'printer', s.id, s.name, s.contact_name, s.email, s.phone from zil.print_shops s where s.status in ('approved', 'active', 'paused') and not s.is_test $$;
create function app.sourcing_about(p_kind text, p_ref uuid) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('label', 'Job ' || j.number, 'href', '/staff/fulfilment/' || j.id) from zil.fulfilment_jobs j where p_kind = 'job' and j.id = p_ref $$;
create function app.sourcing_said(p_what text, p_id uuid, p_staff uuid) returns void language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  perform app.activity_add('sourcing', 'supplier_quote', p_id::text, 'Supplier prices: ' || p_what, '/staff/supplier-prices', p_staff);
  perform app.live_bump(array['supplier_prices']);
end $$;
-- ================================================================ from the kit: supplier-quotes.sql.tmpl
-- Supplier quotes side by side (kit supplier-quotes; reference platform REQ-1340): every price a supplier gave us, compared by
-- what we want to buy. After platform.sql.tmpl.
--   app.sourcing_item      what we want: a product, or a piece of work (work); requested false: a supplier offered it unasked
--   app.sourcing_supplier  who sells it and how they can be paid; kind and ref point at the business's own supplier row
--   app.sourcing_quote     one price of one supplier for one item, in the currency it was quoted in (never converted)
-- A quote is unverified until a person confirms the price on the page. What is missing is "not asked" or "no answer" (asked),
-- never a guess. The best price of an item is its lowest confirmed price among quotes of the same currency and the same terms
-- whose smallest order is not above what we want: a price at the door is never set against one with delivery.
-- Nothing here orders or pays anything.
--
-- The business writes BEFORE this file, over its own tables:
--   app.sourcing_may(p_role text) returns boolean                 may this role see and change supplier quotes? The only gate.
--   app.sourcing_known() returns table (kind text, ref uuid, name text, contact_name text, contact_email text, contact_phone text)
--       the suppliers it has already: they are in the list to choose from, and get a row here with their first quote
--   app.sourcing_about(p_kind text, p_ref uuid) returns jsonb     what an item is for (an order, a job): {"label", "href"}; null: no such thing
--   app.sourcing_said(p_what text, p_id uuid, p_staff uuid) returns void     its activity list and its live pages
-- and calls app.sourcing_door(name, p, staff, role) from its own door.

create table app.sourcing_supplier (
  id             uuid primary key default gen_random_uuid(),
  kind           text not null default 'other' check (kind ~ '^[a-z][a-z_]{1,30}$'),
  ref            uuid,
  name           text not null check (length(btrim(name)) between 2 and 160),
  url            text check (length(url) <= 1000 and url ~* '^https?://'),
  contact_name   text check (length(contact_name) <= 160),
  contact_email  text check (length(contact_email) <= 320),
  contact_phone  text check (length(contact_phone) <= 60),
  card           text not null default 'not_asked' check (card in ('yes', 'no', 'no_answer', 'not_asked')),
  other_payment  text check (length(other_payment) <= 300),
  next_action    text check (length(next_action) <= 300),
  next_action_on date,
  notes          text check (length(notes) <= 2000),
  created_by     uuid references app.staff (id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create unique index sourcing_supplier_name on app.sourcing_supplier (lower(btrim(name)), kind);
create unique index sourcing_supplier_ref on app.sourcing_supplier (kind, ref) where ref is not null;
create index sourcing_supplier_by on app.sourcing_supplier (created_by);

create table app.sourcing_item (
  id          uuid primary key default gen_random_uuid(),
  title       text not null check (length(btrim(title)) between 2 and 200),
  work        boolean not null default false,
  requested   boolean not null default true,
  spec        text check (length(spec) <= 2000),
  quantity    integer check (quantity > 0),
  about_kind  text check (about_kind ~ '^[a-z][a-z_]{1,30}$'),
  about_ref   uuid,
  closed_at   timestamptz,
  created_by  uuid references app.staff (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check ((about_kind is null) = (about_ref is null))
);
create unique index sourcing_item_title on app.sourcing_item (lower(btrim(title))) where closed_at is null;
create index sourcing_item_about on app.sourcing_item (about_kind, about_ref) where about_ref is not null;
create index sourcing_item_by on app.sourcing_item (created_by);

create table app.sourcing_quote (
  id             uuid primary key default gen_random_uuid(),
  item_id        uuid not null references app.sourcing_item (id),
  supplier_id    uuid not null references app.sourcing_supplier (id),
  quoted_on      date,
  valid_until    date,
  currency       text check (currency ~ '^[A-Z]{3}$'),
  unit_price     numeric(14, 4) check (unit_price > 0),
  price_terms    text check (price_terms in ('all_in', 'exw', 'fob', 'cif', 'ddp', 'other')),
  moq            integer check (moq > 0),
  shipping       text check (length(shipping) <= 500),
  lead_time      text check (length(lead_time) <= 200),
  samples        text check (length(samples) <= 500),
  link           text check (length(link) <= 1000 and link ~* '^https?://'),
  notes          text check (length(notes) <= 2000),
  asked          text[] not null default '{}' check (asked <@ array['unit_price', 'price_terms', 'moq', 'shipping', 'lead_time', 'samples']),
  source_text    text check (length(source_text) <= 20000),
  file_key       text check (file_key ~ '^quotes/[0-9]{4}/[0-9]{2}/[0-9a-f-]{36}\.(jpg|png|pdf)$'),
  earlier        jsonb not null default '[]',   -- the files and messages this quote was read from before: nothing is lost
  verified_at    timestamptz,
  verified_by    uuid references app.staff (id) on delete set null,
  set_aside_at   timestamptz,
  set_aside_by   uuid references app.staff (id) on delete set null,
  set_aside_why  text check (length(set_aside_why) <= 300),
  created_by     uuid references app.staff (id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  check ((unit_price is null) = (currency is null)),
  check (verified_at is null or unit_price is not null)
);
create index sourcing_quote_item on app.sourcing_quote (item_id);
create index sourcing_quote_supplier on app.sourcing_quote (supplier_id);
create index sourcing_quote_by on app.sourcing_quote (created_by);
create index sourcing_quote_verified_by on app.sourcing_quote (verified_by);
create index sourcing_quote_aside_by on app.sourcing_quote (set_aside_by);
create unique index sourcing_quote_same on app.sourcing_quote (item_id, supplier_id, currency, unit_price, coalesce(moq, 0), coalesce(price_terms, '')) where set_aside_at is null and unit_price is not null;
create unique index sourcing_quote_waiting on app.sourcing_quote (item_id, supplier_id) where set_aside_at is null and unit_price is null;

alter table app.sourcing_supplier enable row level security;
alter table app.sourcing_item enable row level security;
alter table app.sourcing_quote enable row level security;
revoke all on app.sourcing_supplier, app.sourcing_item, app.sourcing_quote from public, anon, authenticated;

-- a field of a save: the value given (empty clears it), or the one on file when the key is left out
create function app.sourcing_txt(p jsonb, p_key text, p_now text, p_max integer) returns text language sql immutable set search_path = pg_catalog, pg_temp as $$
  select case when p ? p_key then nullif(left(btrim(coalesce(p ->> p_key, '')), p_max), '') else p_now end $$;
create function app.sourcing_id(p jsonb, p_key text) returns uuid language plpgsql immutable set search_path = pg_catalog, pg_temp as $$
declare v text := nullif(btrim(coalesce(p ->> p_key, '')), '');
begin
  if v is null then return null; end if;
  if v !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then raise exception 'That link is not right. Open the page again.' using errcode = 'P0001'; end if;
  return v::uuid;
end $$;
create function app.sourcing_num(p jsonb, p_key text, p_what text) returns numeric language plpgsql immutable set search_path = pg_catalog, pg_temp as $$
begin
  return nullif(btrim(coalesce(p ->> p_key, '')), '')::numeric;
exception when others then raise exception '% is a number.', p_what using errcode = 'P0001';
end $$;
create function app.sourcing_day(p jsonb, p_key text, p_what text) returns date language plpgsql stable set search_path = pg_catalog, pg_temp as $$
begin
  return nullif(btrim(coalesce(p ->> p_key, '')), '')::date;
exception when others then raise exception '% is a date.', p_what using errcode = 'P0001';
end $$;

create function app.sourcing_quote_json(q app.sourcing_quote) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('id', q.id, 'item_id', i.id, 'supplier_id', s.id, 'supplier', s.name, 'kind', s.kind, 'supplier_url', s.url, 'card', s.card, 'other_payment', s.other_payment,
    'quoted_on', q.quoted_on, 'valid_until', q.valid_until, 'ended', q.valid_until < (now() at time zone 'America/Toronto')::date, 'currency', q.currency, 'unit_price', trim_scale(q.unit_price), 'price_terms', q.price_terms, 'moq', q.moq,
    'shipping', q.shipping, 'lead_time', q.lead_time, 'samples', q.samples, 'link', q.link, 'notes', q.notes, 'asked', to_jsonb(q.asked), 'file', q.file_key is not null, 'rev', extract(epoch from q.updated_at)::text,
    'verified', q.verified_at is not null,
    'best', q.verified_at is not null and q.price_terms in ('all_in', 'exw', 'fob', 'cif', 'ddp') and (q.valid_until < (now() at time zone 'America/Toronto')::date) is not true and (q.moq <= i.quantity) is not false and not exists (
      select 1 from app.sourcing_quote x where x.item_id = q.item_id and x.currency = q.currency and x.price_terms = q.price_terms and x.verified_at is not null and x.set_aside_at is null
         and (x.valid_until < (now() at time zone 'America/Toronto')::date) is not true and x.unit_price < q.unit_price and (x.moq <= i.quantity) is not false))
  from app.sourcing_item i, app.sourcing_supplier s where i.id = q.item_id and s.id = q.supplier_id $$;

create function app.sourcing_item_save(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare i app.sourcing_item; v_id uuid := app.sourcing_id(p, 'id'); v_n numeric := app.sourcing_num(p, 'quantity', 'How many'); v_kind text := app.sourcing_txt(p, 'about_kind', null, 31); v_ref uuid := app.sourcing_id(p, 'about_ref');
begin
  if v_id is not null then
    select * into i from app.sourcing_item where id = v_id for update;
    if i.id is null then raise exception 'That was not found. Open the page again.' using errcode = 'P0001'; end if;
    if p ? 'rev' and p ->> 'rev' is distinct from extract(epoch from i.updated_at)::text then raise exception 'Somebody changed it since you opened it. Close it and look again.' using errcode = 'P0001'; end if;
    if (p ->> 'work')::boolean is distinct from i.work and p ? 'work' and exists (select 1 from app.sourcing_quote where item_id = i.id) then raise exception 'It has quotes. Add a new one for the %.', case when i.work then 'product' else 'work' end using errcode = 'P0001'; end if;   -- a price for one is not a price for the job
  else
    i.requested := true; i.work := false;
  end if;
  i.title := app.sourcing_txt(p, 'title', i.title, 200);
  if length(coalesce(i.title, '')) < 2 then raise exception 'Say what we want to buy.' using errcode = 'P0001'; end if;
  if v_n is not null and (v_n <> trunc(v_n) or v_n not between 1 and 100000000) then raise exception 'How many is a whole number above zero.' using errcode = 'P0001'; end if;
  i.requested := coalesce((p ->> 'requested')::boolean, i.requested);
  i.work := coalesce((p ->> 'work')::boolean, i.work);
  i.spec := app.sourcing_txt(p, 'spec', i.spec, 2000);
  if p ? 'quantity' then i.quantity := v_n; end if;
  if p ? 'closed' then i.closed_at := case when (p ->> 'closed')::boolean then coalesce(i.closed_at, now()) end; end if;
  if v_id is null then
    if v_ref is not null and app.sourcing_about(v_kind, v_ref) is null then raise exception 'What this is for was not found. Open the page again.' using errcode = 'P0001'; end if;
    insert into app.sourcing_item (title, work, requested, spec, quantity, about_kind, about_ref, created_by)
      values (i.title, i.work, i.requested, i.spec, i.quantity, case when v_ref is not null then v_kind end, v_ref, p_staff) returning * into i;
    perform app.sourcing_said('asked for quotes: ' || i.title, i.id, p_staff);
  else
    update app.sourcing_item set title = i.title, work = i.work, requested = i.requested, spec = i.spec, quantity = i.quantity, closed_at = i.closed_at, updated_at = now() where id = i.id;
    perform app.sourcing_said('changed ' || i.title, i.id, p_staff);
  end if;
  return jsonb_build_object('ok', true, 'id', i.id);
exception when unique_violation then raise exception 'There is an open one with that name. Use it, or give this one another name.' using errcode = 'P0001';
end $$;

create function app.sourcing_supplier_save(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.sourcing_supplier; v_id uuid := app.sourcing_id(p, 'id'); v_ref uuid := app.sourcing_id(p, 'ref'); k record;
begin
  if v_id is null and v_ref is null then   -- a name typed by hand that is one of our own
    v_ref := (select x.ref from app.sourcing_known() x where x.kind = p ->> 'kind' and lower(btrim(x.name)) = lower(btrim(p ->> 'name')) and not exists (select 1 from app.sourcing_supplier y where y.kind = x.kind and y.ref = x.ref) limit 1);
  end if;
  if v_id is not null then
    select * into s from app.sourcing_supplier where id = v_id for update;
    if s.id is null then raise exception 'That supplier was not found.' using errcode = 'P0001'; end if;
    if p ? 'rev' and p ->> 'rev' is distinct from extract(epoch from s.updated_at)::text then raise exception 'Somebody changed it since you opened it. Close it and look again.' using errcode = 'P0001'; end if;
  elsif v_ref is not null then   -- one the business has already
    select * into k from app.sourcing_known() x where x.kind = p ->> 'kind' and x.ref = v_ref;
    if k.ref is null then raise exception 'That supplier was not found.' using errcode = 'P0001'; end if;
    perform pg_advisory_xact_lock(hashtext('sourcing:' || v_ref));
    select * into s from app.sourcing_supplier where kind = k.kind and ref = v_ref for update;
    if s.id is null then   -- typed by hand earlier under the same name: that row becomes this supplier
      update app.sourcing_supplier set ref = k.ref where kind = k.kind and ref is null and lower(btrim(name)) = lower(btrim(k.name)) returning * into s;
    end if;
    if s.id is null then
      insert into app.sourcing_supplier (kind, ref, name, contact_name, contact_email, contact_phone, created_by)
        values (k.kind, k.ref, left(k.name, 160), left(k.contact_name, 160), left(k.contact_email, 320), left(k.contact_phone, 60), p_staff) returning * into s;
    end if;
  end if;
  s.kind := coalesce(app.sourcing_txt(p, 'kind', s.kind, 31), 'other');
  if s.kind !~ '^[a-z][a-z_]{1,30}$' then raise exception 'Choose what kind of supplier it is.' using errcode = 'P0001'; end if;
  s.name := app.sourcing_txt(p, 'name', s.name, 160);
  if length(coalesce(s.name, '')) < 2 then raise exception 'Give the supplier''s name.' using errcode = 'P0001'; end if;
  s.url := app.sourcing_txt(p, 'url', s.url, 1000);
  if s.url !~* '^https?://' then raise exception 'The supplier''s link starts with https://' using errcode = 'P0001'; end if;
  s.contact_name := app.sourcing_txt(p, 'contact_name', s.contact_name, 160);
  s.contact_email := lower(app.sourcing_txt(p, 'contact_email', s.contact_email, 320));
  s.contact_phone := app.sourcing_txt(p, 'contact_phone', s.contact_phone, 60);
  s.card := coalesce(app.sourcing_txt(p, 'card', s.card, 10), 'not_asked');
  if s.card not in ('yes', 'no', 'no_answer', 'not_asked') then raise exception 'Say whether they take a card.' using errcode = 'P0001'; end if;
  s.other_payment := app.sourcing_txt(p, 'other_payment', s.other_payment, 300);
  s.next_action := app.sourcing_txt(p, 'next_action', s.next_action, 300);
  if p ? 'next_action_on' then s.next_action_on := app.sourcing_day(p, 'next_action_on', 'The day of the next step'); end if;
  s.notes := app.sourcing_txt(p, 'notes', s.notes, 2000);
  if s.id is null then
    insert into app.sourcing_supplier (kind, name, url, contact_name, contact_email, contact_phone, card, other_payment, next_action, next_action_on, notes, created_by)
      values (s.kind, s.name, s.url, s.contact_name, s.contact_email, s.contact_phone, s.card, s.other_payment, s.next_action, s.next_action_on, s.notes, p_staff) returning * into s;
    perform app.sourcing_said('added the supplier ' || s.name, s.id, p_staff);
  else
    update app.sourcing_supplier set kind = s.kind, name = s.name, url = s.url, contact_name = s.contact_name, contact_email = s.contact_email, contact_phone = s.contact_phone, card = s.card,
      other_payment = s.other_payment, next_action = s.next_action, next_action_on = s.next_action_on, notes = s.notes, updated_at = now() where id = s.id;
  end if;
  return jsonb_build_object('ok', true, 'id', s.id);
exception when unique_violation then raise exception 'That supplier is already in the list.' using errcode = 'P0001';
end $$;

-- A quote added or changed. supplier_id is a supplier of the list; or ref and kind, one of the business's own; or supplier, a new
-- name (one already in the list under that name and kind is used). A changed price, currency, terms or smallest order,
-- another file or message, or a later last day takes the confirmation away. rev: the version the person opened; a newer one refuses the save. A price from a supplier we were waiting on fills the row that waits. file_key comes from the server only.
create function app.sourcing_quote_save(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare q app.sourcing_quote; o app.sourcing_quote; i app.sourcing_item; v_sup uuid := app.sourcing_id(p, 'supplier_id'); v_id uuid := app.sourcing_id(p, 'id'); v_pay jsonb; v_n numeric; v_name text;
begin
  if v_id is not null then
    select * into q from app.sourcing_quote where id = v_id for update;
    if q.id is null then raise exception 'That quote was not found.' using errcode = 'P0001'; end if;
    if q.set_aside_at is not null then raise exception 'That quote was set aside. Add a new one.' using errcode = 'P0001'; end if;
    if p ? 'rev' and p ->> 'rev' is distinct from extract(epoch from q.updated_at)::text then raise exception 'Somebody changed it since you opened it. Close it and look again.' using errcode = 'P0001'; end if;
  end if;
  select * into i from app.sourcing_item where id = coalesce(q.item_id, app.sourcing_id(p, 'item_id')) for share;
  if i.id is null then raise exception 'Choose what the quote is for.' using errcode = 'P0001'; end if;
  if q.id is null and i.closed_at is not null then raise exception '% is closed. Open it again to add a quote.', i.title using errcode = 'P0001'; end if;
  -- how they can be paid is often in the quote itself: kept on the supplier. "Not asked" never wipes an answer.
  v_pay := (select coalesce(jsonb_object_agg(k, v), '{}') from jsonb_each(p) e(k, v) where k in ('card', 'other_payment') and v not in ('"not_asked"', '""', 'null'));
  if q.id is not null then v_sup := q.supplier_id;
  elsif v_sup is null and app.sourcing_id(p, 'ref') is not null then v_sup := (app.sourcing_supplier_save(jsonb_build_object('ref', p ->> 'ref', 'kind', p ->> 'kind'), p_staff) ->> 'id')::uuid;
  elsif v_sup is null then
    v_name := app.sourcing_txt(p, 'supplier', null, 160);
    if v_name is null then raise exception 'Choose the supplier.' using errcode = 'P0001'; end if;
    select id into v_sup from app.sourcing_supplier where lower(btrim(name)) = lower(v_name) and kind = coalesce(app.sourcing_txt(p, 'kind', null, 31), 'other');
    if v_sup is null then v_sup := (app.sourcing_supplier_save(jsonb_build_object('name', v_name, 'kind', p ->> 'kind'), p_staff) ->> 'id')::uuid; end if;
  end if;
  if not exists (select 1 from app.sourcing_supplier where id = v_sup) then raise exception 'That supplier was not found.' using errcode = 'P0001'; end if;
  if v_pay <> '{}' then perform app.sourcing_supplier_save(v_pay || jsonb_build_object('id', v_sup), p_staff); end if;
  if q.id is null then select * into q from app.sourcing_quote where item_id = i.id and supplier_id = v_sup and set_aside_at is null and unit_price is null for update;
    if q.id is not null then p := (select coalesce(jsonb_object_agg(k, v), '{}') from jsonb_each(p) e(k, v) where v not in ('""', 'null')); end if;   -- what the waiting row says already stays
  end if;
  o := q;
  if p ? 'quoted_on' then q.quoted_on := app.sourcing_day(p, 'quoted_on', 'The day of the quote'); end if;
  if p ? 'valid_until' then q.valid_until := app.sourcing_day(p, 'valid_until', 'The last day of the price'); end if;
  if p ? 'unit_price' then q.unit_price := round(app.sourcing_num(p, 'unit_price', 'The price'), 4); end if;
  if p ? 'moq' then
    v_n := app.sourcing_num(p, 'moq', 'The smallest order');
    if v_n is not null and (v_n <> trunc(v_n) or v_n not between 1 and 100000000) then raise exception 'The smallest order is a whole number above zero.' using errcode = 'P0001'; end if;
    q.moq := v_n;
  end if;
  q.currency := upper(app.sourcing_txt(p, 'currency', q.currency, 3));
  q.price_terms := app.sourcing_txt(p, 'price_terms', q.price_terms, 10);
  q.shipping := app.sourcing_txt(p, 'shipping', q.shipping, 500);
  q.lead_time := app.sourcing_txt(p, 'lead_time', q.lead_time, 200);
  q.samples := app.sourcing_txt(p, 'samples', q.samples, 500);
  q.link := app.sourcing_txt(p, 'link', q.link, 1000);
  q.notes := app.sourcing_txt(p, 'notes', q.notes, 2000);
  q.source_text := app.sourcing_txt(p, 'source_text', q.source_text, 20000);
  q.file_key := app.sourcing_txt(p, 'file_key', q.file_key, 200);
  if i.work then q.price_terms := case when q.unit_price is not null then 'all_in' end; q.moq := null; q.shipping := null; q.samples := null; end if;   -- a piece of work has one price, everything in it
  if jsonb_typeof(p -> 'asked') = 'array' then q.asked := array(select distinct x from jsonb_array_elements_text(p -> 'asked') x order by x); end if;
  q.asked := coalesce(q.asked, '{}');
  if not q.asked <@ array['unit_price', 'price_terms', 'moq', 'shipping', 'lead_time', 'samples'] then raise exception 'Say which answers you wait for.' using errcode = 'P0001'; end if;
  if q.unit_price is null then
    q.currency := null;
    if not 'unit_price' = any (q.asked) then raise exception 'Give the price, or mark that you asked for it and have no answer yet.' using errcode = 'P0001'; end if;
  elsif q.unit_price <= 0 or q.unit_price > 1000000000 then raise exception 'The price is above zero.' using errcode = 'P0001';
  elsif coalesce(q.currency, '') !~ '^[A-Z]{3}$' then raise exception 'Choose the currency the supplier quoted in.' using errcode = 'P0001';
  end if;
  if q.price_terms not in ('all_in', 'exw', 'fob', 'cif', 'ddp', 'other') then raise exception 'Choose what the price includes.' using errcode = 'P0001'; end if;
  if q.link !~* '^https?://' then raise exception 'The link starts with https://' using errcode = 'P0001'; end if;
  if q.quoted_on > (now() at time zone 'America/Toronto')::date then raise exception 'The day of the quote is in the future.' using errcode = 'P0001'; end if;
  if q.valid_until < q.quoted_on then raise exception 'The price ends before the day of the quote.' using errcode = 'P0001'; end if;
  if (o.file_key, o.source_text) is distinct from (q.file_key, q.source_text) and (o.file_key is not null or o.source_text is not null) then
    q.earlier := q.earlier || jsonb_build_object('file_key', o.file_key, 'source_text', o.source_text, 'at', now()); end if;
  if (o.unit_price, o.currency, o.price_terms, o.moq, o.file_key, o.source_text) is distinct from (q.unit_price, q.currency, q.price_terms, q.moq, q.file_key, q.source_text)
    or coalesce(q.valid_until, 'infinity') > coalesce(o.valid_until, 'infinity') then q.verified_at := null; q.verified_by := null; end if;
  if q.id is null then
    insert into app.sourcing_quote (item_id, supplier_id, quoted_on, valid_until, currency, unit_price, price_terms, moq, shipping, lead_time, samples, link, notes, asked, source_text, file_key, created_by)
      values (i.id, v_sup, q.quoted_on, q.valid_until, q.currency, q.unit_price, q.price_terms, q.moq, q.shipping, q.lead_time, q.samples, q.link, q.notes, q.asked, q.source_text, q.file_key, p_staff) returning * into q;
  else
    update app.sourcing_quote set quoted_on = q.quoted_on, valid_until = q.valid_until, currency = q.currency, unit_price = q.unit_price, price_terms = q.price_terms, moq = q.moq, shipping = q.shipping, lead_time = q.lead_time,
      samples = q.samples, link = q.link, notes = q.notes, asked = q.asked, source_text = q.source_text, file_key = q.file_key, earlier = q.earlier, verified_at = q.verified_at, verified_by = q.verified_by, updated_at = now() where id = q.id;
  end if;
  perform app.sourcing_said(case when q.unit_price is null then 'waits for a quote: ' when o.id is null or o.unit_price is null then 'added a quote: ' else 'changed a quote: ' end || i.title, i.id, p_staff);
  return jsonb_build_object('ok', true, 'id', q.id);
exception when unique_violation then raise exception 'That quote is already in the list.' using errcode = 'P0001';
end $$;

create function app.sourcing_quote_confirm(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare q app.sourcing_quote;
begin
  select * into q from app.sourcing_quote where id = app.sourcing_id(p, 'id') and set_aside_at is null for update;
  if q.id is null then raise exception 'That quote was not found.' using errcode = 'P0001'; end if;
  if q.unit_price is null then raise exception 'There is no price to confirm.' using errcode = 'P0001'; end if;
  -- the price the person saw: one changed meanwhile is looked at again
  if (app.sourcing_num(p, 'unit_price', 'The price'), p ->> 'currency', p ->> 'price_terms', app.sourcing_num(p, 'moq', 'The smallest order')) is distinct from (q.unit_price, q.currency, q.price_terms, q.moq::numeric) then
    raise exception 'The quote changed. Look at it again.' using errcode = 'P0001'; end if;
  update app.sourcing_quote set verified_at = coalesce(verified_at, now()), verified_by = coalesce(verified_by, p_staff), updated_at = now() where id = q.id;
  perform app.sourcing_said('confirmed a price: ' || (select title from app.sourcing_item where id = q.item_id), q.item_id, p_staff);
  return jsonb_build_object('ok', true, 'id', q.id);
end $$;

create function app.sourcing_quote_aside(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_item uuid; v_why text := app.sourcing_txt(p, 'why', null, 300);
begin
  if v_why is null then raise exception 'Say why it is set aside.' using errcode = 'P0001'; end if;
  update app.sourcing_quote set set_aside_at = now(), set_aside_by = p_staff, set_aside_why = v_why, updated_at = now() where id = app.sourcing_id(p, 'id') and set_aside_at is null returning item_id into v_item;
  if v_item is null then raise exception 'That quote was not found.' using errcode = 'P0001'; end if;
  perform app.sourcing_said('set a quote aside: ' || (select title from app.sourcing_item where id = v_item), v_item, p_staff);
  return jsonb_build_object('ok', true);
end $$;

-- every item with its quotes side by side, the ones with no price yet first; then the suppliers, the business's own among them
create function app.sourcing_board(p jsonb) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object(
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'title', i.title, 'work', i.work, 'requested', i.requested, 'spec', i.spec, 'quantity', i.quantity, 'closed', i.closed_at is not null, 'rev', extract(epoch from i.updated_at)::text, 'needs_quote', n.needs,
        'about', case when i.about_ref is not null then app.sourcing_about(i.about_kind, i.about_ref) end,
        'quotes', coalesce((select jsonb_agg(app.sourcing_quote_json(q) order by q.unit_price is null, q.currency, q.price_terms, q.unit_price, q.created_at) from app.sourcing_quote q where q.item_id = i.id and q.set_aside_at is null), '[]'))
        order by i.closed_at is not null, n.needs desc, i.closed_at desc, lower(i.title))
      from (select * from app.sourcing_item x where x.closed_at is null union all (select * from app.sourcing_item x where x.closed_at is not null order by x.closed_at desc limit 50)) i
      cross join lateral (select i.requested and i.closed_at is null and not exists (select 1 from app.sourcing_quote q where q.item_id = i.id and q.set_aside_at is null and q.unit_price is not null) needs) n), '[]'),
    'suppliers', coalesce((select jsonb_agg(s.j order by lower(s.j ->> 'name')) from (
        select to_jsonb(x) - array['created_by', 'created_at', 'updated_at'] || jsonb_build_object('rev', extract(epoch from x.updated_at)::text, 'quotes', (select count(*) from app.sourcing_quote q where q.supplier_id = x.id and q.set_aside_at is null)) j from app.sourcing_supplier x
        union all
        select jsonb_build_object('id', null, 'kind', k.kind, 'ref', k.ref, 'name', k.name, 'url', null, 'contact_name', k.contact_name, 'contact_email', k.contact_email, 'contact_phone', k.contact_phone, 'card', 'not_asked',
          'other_payment', null, 'next_action', null, 'next_action_on', null, 'notes', null, 'quotes', 0)
          from app.sourcing_known() k where not exists (select 1 from app.sourcing_supplier x where x.kind = k.kind and x.ref = k.ref)) s), '[]')) $$;

-- The one way in, from the business's staff door.
create function app.sourcing_door(p_name text, p jsonb, p_staff uuid, p_role text) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if app.sourcing_may(coalesce(p_role, '')) is not true then raise exception 'You do not have access to supplier quotes.' using errcode = '42501'; end if;
  p := coalesce(p, '{}');
  return case p_name when 'sourcing' then app.sourcing_board(p)
    when 'sourcing_file' then (select jsonb_build_object('key', q.file_key) from app.sourcing_quote q where q.id = app.sourcing_id(p, 'id') and q.file_key is not null)
    when 'sourcing_item_save' then app.sourcing_item_save(p, p_staff) when 'sourcing_supplier_save' then app.sourcing_supplier_save(p, p_staff)
    when 'sourcing_quote_save' then app.sourcing_quote_save(p, p_staff) when 'sourcing_quote_confirm' then app.sourcing_quote_confirm(p, p_staff)
    when 'sourcing_quote_aside' then app.sourcing_quote_aside(p, p_staff) end;
end $$;

do $$ declare f regprocedure; begin
  for f in select oid::regprocedure from pg_proc where pronamespace = 'app'::regnamespace and proname like 'sourcing\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
grant select, insert, update, delete on app.sourcing_supplier, app.sourcing_item, app.sourcing_quote to service_role;

-- ================================================================ 3. the shop that gets a new job first
alter table zil.print_shops add column first_choice boolean not null default false;
create unique index print_shops_first_choice on zil.print_shops (first_choice) where first_choice;
-- it must still be active, print the method, ship to the province and have room: else the cheapest shop, as before
select pg_temp.patch_fn('app.shop_pick(uuid, uuid, uuid)'::regprocedure, 'order by app.shop_rate_cents', 'order by (s.first_choice and not s.is_test) desc, app.shop_rate_cents');
create function app.print_shop_first(p_id uuid, p_on boolean, p_staff uuid) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare s zil.print_shops;
begin
  perform pg_advisory_xact_lock(hashtext('print_shop_first'));
  select * into s from zil.print_shops where id = p_id for update;
  if s.id is null then raise exception 'That print shop does not exist.' using errcode = '22023'; end if;
  if p_on and s.is_test then raise exception 'A test shop cannot be the first choice: nobody prints its jobs.' using errcode = '22023'; end if;
  if p_on and s.status <> 'active' then raise exception 'Only an active shop can be the first choice.' using errcode = '22023'; end if;
  update zil.print_shops set first_choice = false, updated_at = now() where first_choice and (p_on or id = p_id);
  if p_on then update zil.print_shops set first_choice = true, updated_at = now() where id = p_id; end if;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'print_shop.first_choice', p_id::text, jsonb_build_object('on', p_on));
  perform app.live_bump(array['fulfilment']);
  return jsonb_build_object('ok', true);
end $$;

-- ================================================================ the door
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    when 'staff_read:print_shop' then return app.print_shop_detail((p ->> 'id')::uuid);$o$,
  $n$    when 'staff_read:print_shop' then return app.print_shop_detail((p ->> 'id')::uuid) || (select jsonb_build_object('first_choice', s.first_choice, 'steps', case when s.status in ('applied', 'approved', 'active') then app.step_track('shop', s.id) end) from zil.print_shops s where s.id = (p ->> 'id')::uuid);
    when 'admin_do:print_shop_first' then return app.print_shop_first((p ->> 'id')::uuid, coalesce((p ->> 'on')::boolean, false), p_staff);
    when 'ops_do:shop_step_nudge' then return app.shop_step_nudge((p ->> 'id')::uuid, p_staff);
    when 'staff_read:sourcing', 'staff_read:sourcing_file', 'staff_do:sourcing_item_save', 'staff_do:sourcing_supplier_save', 'staff_do:sourcing_quote_save', 'staff_do:sourcing_quote_confirm', 'staff_do:sourcing_quote_aside' then
      return app.sourcing_door(p_name, p, p_staff, case when v_owner then 'admin' else v_role end);$n$);
-- the server role comes in by the door; the tick calls one function
do $$ declare f regprocedure; t text; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'app'::regnamespace and p.proname ~ '^(sourcing_|step_|shop_step|print_shop_first)' loop execute format('revoke all on function %s from public, anon, authenticated, service_role', f); end loop;
  foreach t in array array['sourcing_supplier', 'sourcing_item', 'sourcing_quote', 'step_flow', 'step_def', 'step_pipeline', 'step_override'] loop execute format('revoke all on app.%I from public, anon, authenticated, service_role', t); end loop;
end $$;
grant execute on function app.shop_steps_tick(timestamptz) to service_role;
select app.shop_steps_tick();   -- the shops that are joining start their count now
-- a shop that works already sees the step of its bank account, but is not chased for it: it is paid by e-Transfer until then
update app.step_pipeline p set reminders = 3, reminded_since = since from zil.print_shops s where p.flow = 'shop' and s.id = p.subject_id and s.status = 'active';
update app.schema_marker set version = 168, applied_at = now();
