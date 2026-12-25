-- 0127 Unfinished forms become leads (REQ-045): a contact left in a quote, contact, partner, print shop or checkout form that was never
-- sent is a lead with a To do. Tables and rules from the kit (@almash/kit 0.68.1, sql/leads.sql.tmpl); left out of it: the phone box and its
-- counts, and taking, giving back and outcomes of a lead, which this portal has its own way for (0010, 0094).
-- Changed in it: an order wins only a lead made of an unfinished form, never an application; a form sent in one browser leaves a lead that
-- another browser also left unfinished; and a person who wrote another way later has one lead (step 4).
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

alter table app.lead add column claim_until timestamptz, add column follow_up_at timestamptz;
create index lead_follow_up on app.lead (follow_up_at) where follow_up_at is not null;
create index lead_claim_until on app.lead (claim_until) where claim_until is not null;

create table app.lead_capture (
  id         uuid primary key default gen_random_uuid(),
  browser    uuid not null,
  form       text not null check (form ~ '^[a-z][a-z0-9_]{1,39}$'),
  about      text check (length(about) <= 200),
  name       text check (length(name) <= 80),
  email      text check (email ~ '^[^@[:space:]]+@[^@[:space:]]+$' and length(email) <= 254),
  phone      text check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  visitor    text,
  account_id uuid,
  finish     boolean not null default true,
  lead_id    uuid references app.lead (id) on delete set null,
  created_at timestamptz not null default now(),
  typed_at   timestamptz not null default now(),
  sent_at    timestamptz,
  asked_at   timestamptz,
  check (email is not null or phone is not null)
);
create unique index lead_capture_open on app.lead_capture (browser, form) where sent_at is null;
create index lead_capture_waiting on app.lead_capture (typed_at) where sent_at is null;
create index lead_capture_lead on app.lead_capture (lead_id);
create index lead_capture_email on app.lead_capture (email);
create index lead_capture_account on app.lead_capture (account_id);
alter table app.lead_capture enable row level security;
revoke all on app.lead_capture from public, anon, authenticated;

-- ---------------------------------------------------------------- what the kit asks of this business
update zil.settings set value = value || '{"capture_on": 1, "capture_minutes": 10, "follow_minutes": 30, "keep_days": 90}'::jsonb,
  label = 'When a lead nobody took raises an alert; and forms left unfinished: 1 keeps them as leads (0 does not), after how many minutes, when the To do opens, and how many days they are kept' where key = 'lead';
create type app.lead_who as (name text, email text, phone text, account_id uuid, form text, since timestamptz);
-- no email goes to a person who did not press Send, and a taken lead stays with its owner
create function app.lead_opt(p_key text) returns integer language sql stable security definer set search_path = app, pg_temp as $$
  select case when p_key in ('finish_on', 'finish_minutes', 'claim_minutes') then 0
    else coalesce((app.setting('lead') ->> p_key)::integer, case p_key when 'capture_on' then 1 when 'capture_minutes' then 10 when 'follow_minutes' then 30 when 'keep_days' then 90 end) end $$;
create function app.lead_account(p_account uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('name', name, 'email', email, 'phone', phone) from zil.customers where id = p_account $$;
create function app.lead_sent_since(p app.lead_who) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select exists (select 1 from app.lead l where l.source <> 'unfinished_form' and l.kind <> 'game' and l.updated_at >= p.since and (lower(l.email) = p.email or l.phone = p.phone))
      or p.form not in ('partner', 'print_shop') and exists (select 1 from zil.orders o join zil.customers c on c.id = o.customer_id where o.created_at >= p.since and (lower(c.email) = p.email or c.phone = p.phone)) $$;
create function app.lead_quiet(p app.lead_who) returns boolean language sql immutable set search_path = app, pg_temp as $$ select true $$;
create function app.lead_say(p_lead uuid, p_staff uuid, p_text text) returns void language plpgsql security definer set search_path = app, pg_temp as $$
begin
  insert into zil.lead_notes (lead_id, staff_id, note) values (p_lead, p_staff, left(p_text, 2000));
  perform app.live_bump(array['leads']);
end $$;
create function app.lead_todo(p_lead uuid, p_title text) returns void language plpgsql security definer set search_path = app, pg_temp as $$
begin
  update app.todo set done_at = now() where source = 'lead:' || p_lead and done_at is null;
  -- the title may name the person: it goes with the lead
  if not exists (select 1 from app.lead where id = p_lead) then delete from app.todo where source = 'lead:' || p_lead; return; end if;
  if p_title is not null then
    insert into app.todo (title, detail, kind, role, url, source, object_id, priority)
    select p_title, 'They began the ' || app.lead_form_name(l.detail ->> 'form') || ' and did not send it.', 'lead', 'sales', '/staff/leads/' || p_lead, 'lead:' || p_lead, p_lead::text, 2 from app.lead l where l.id = p_lead;
  end if;
end $$;
create function app.lead_form_name(p_form text) returns text language sql immutable set search_path = app, pg_temp as $$
  select case p_form when 'quote' then 'quote request' when 'contact' then 'contact form' when 'checkout' then 'checkout' when 'partner' then 'partner application' when 'print_shop' then 'print shop application' else 'form' end $$;
create function app.lead_open(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v uuid; v_form text := p ->> 'form'; v_email text := p ->> 'email'; v_phone text := p ->> 'phone';
begin
  select id into v from app.lead where status in ('new', 'contacted') and kind <> 'game' and (lower(email) = v_email or phone = v_phone) order by created_at desc limit 1;
  if v is not null then
    perform app.lead_say(v, null, 'Began the ' || app.lead_form_name(v_form) || ' on the site and did not send it.');
    return jsonb_build_object('id', v, 'new', false);
  end if;
  -- the alert "nobody took this lead" is for people who asked: this one gets a To do. A print shop is made only from a sent application.
  insert into app.lead (name, email, phone, source, path, visitor, kind, detail, brand_id, customer_id, alerted_at, waiting_alerted_at)
  values (p ->> 'name', v_email, v_phone, 'unfinished_form', p ->> 'about', p ->> 'visitor', case v_form when 'print_shop' then 'contact' else v_form end, jsonb_build_object('form', v_form), 'zillions',
          coalesce((p ->> 'account_id')::uuid, (select c.id from zil.customers c where lower(c.email) = v_email limit 1)), now(), now()) returning id into v;
  perform app.live_bump(array['leads']);
  return jsonb_build_object('id', v, 'new', true);
end $$;
-- they sent it after all, or (no form) wrote another way. lead_create turned the lead into the request itself; an order, or a request under
-- another address or in another form, ends the unfinished one.
create function app.lead_form_sent(p_lead uuid, p_form text) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare l app.lead; v_into uuid;
begin
  select * into l from app.lead where id = p_lead for update;
  if l.source is distinct from 'unfinished_form' then return; end if;
  perform app.lead_say(p_lead, null, coalesce('They sent the ' || app.lead_form_name(p_form) || ' after all.', 'They wrote to us another way: see the newer lead.'));
  if l.status <> 'new' or l.last_contact_at is not null then return; end if;
  select x.id into v_into from app.lead x where x.id <> p_lead and x.source <> 'unfinished_form' and x.status in ('new', 'contacted') and (lower(x.email) = lower(l.email) or x.phone = l.phone) order by x.updated_at desc limit 1;
  update app.lead set repeat_of = null where id = v_into and repeat_of = p_lead;   -- the newer one was marked as a repeat of this one
  update app.lead set status = 'merged', repeat_of = v_into, updated_at = now() where id = p_lead;
end $$;

-- ---------------------------------------------------------------- the kit's rules
-- what a person left in a form, as soon as they leave the field. One open row for each browser and form.
create function app.lead_typed(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare
  v_browser uuid := (p ->> 'browser')::uuid; v_account uuid := nullif(p ->> 'account_id', '')::uuid; v jsonb := '{}'; c app.lead_capture; o app.lead_capture; v_other boolean := false; v_over boolean := false;
  v_name text := nullif(p ->> 'name', ''); v_email text := lower(nullif(p ->> 'email', '')); v_phone text := nullif(p ->> 'phone', '');
begin
  if app.lead_opt('capture_on') is distinct from 1 then return jsonb_build_object('ok', false); end if;
  if v_account is not null then v := coalesce(app.lead_account(v_account), '{}'); end if;
  if v_email !~ '^[ -~]+$' then v_email := null; end if;   -- an address no mail server of ours can use
  v_name := coalesce(v_name, v ->> 'name'); v_email := coalesce(v_email, v ->> 'email'); v_phone := coalesce(v_phone, v ->> 'phone');
  if v_email is null and v_phone is null then
    -- a form with no contact fields: the number or address this browser left before
    select x.name, x.email, x.phone into v_name, v_email, v_phone from app.lead_capture x where x.browser = v_browser and x.typed_at > now() - interval '90 days' order by x.typed_at desc limit 1;
    if v_email is null and v_phone is null then return jsonb_build_object('ok', false); end if;
  end if;
  -- another email, or another phone with no email that matches: another person, whose contact never mixes with the one before.
  -- A lead that is over is not opened again: the row starts anew.
  select * into o from app.lead_capture where browser = v_browser and form = p ->> 'form' and sent_at is null for update;
  if o.id is not null then
    v_other := case when v_email is not null and o.email is not null then v_email <> o.email else coalesce(v_phone <> o.phone, false) end;
    v_over := exists (select 1 from app.lead l where l.id = o.lead_id and l.status in ('won', 'lost', 'spam', 'merged'));
  end if;
  insert into app.lead_capture as t (browser, form, about, name, email, phone, visitor, account_id, finish)
  values (v_browser, p ->> 'form', left(p ->> 'about', 200), left(v_name, 80), v_email, v_phone, p ->> 'visitor', v_account, coalesce((p ->> 'finish')::boolean, true))
  on conflict (browser, form) where sent_at is null do update set about = coalesce(excluded.about, t.about),
    name = case when v_other then excluded.name else coalesce(excluded.name, t.name) end, email = case when v_other then excluded.email else coalesce(excluded.email, t.email) end,
    phone = case when v_other then excluded.phone else coalesce(excluded.phone, t.phone) end, account_id = case when v_other then excluded.account_id else coalesce(excluded.account_id, t.account_id) end,
    lead_id = case when v_other or v_over then null else t.lead_id end, asked_at = case when v_other then null else t.asked_at end, created_at = case when v_other or v_over then now() else t.created_at end,
    visitor = excluded.visitor, typed_at = now()
  returning * into c;
  -- already a lead: a corrected or added contact goes on it while nobody has used the old one, and only when this browser alone
  -- made it. From another browser it is a note: anyone can type the number or address of somebody else.
  if c.lead_id is not null and exists (select 1 from app.lead_capture x where x.lead_id = c.lead_id and x.browser <> v_browser) then
    if (c.email, c.phone) is distinct from (o.email, o.phone) then perform app.lead_say(c.lead_id, null, 'From another device: ' || concat_ws(', ', c.name, c.email, c.phone) || '.'); end if;
  elsif c.lead_id is not null then
    update app.lead set name = coalesce(c.name, name), email = coalesce(c.email, email), phone = coalesce(c.phone, phone) where id = c.lead_id and source = 'unfinished_form' and status = 'new' and last_contact_at is null;
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- the form went through: nobody follows up on it any more
create function app.lead_form_done(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare c app.lead_capture; v_lead uuid;
begin
  update app.lead_capture set sent_at = now() where browser = (p ->> 'browser')::uuid and form = p ->> 'form' and sent_at is null returning * into c;
  -- what another browser left on the same lead stands: anyone can type the address of somebody else and send
  if c.lead_id is not null and not exists (select 1 from app.lead_capture y where y.lead_id = c.lead_id and y.browser <> c.browser and y.sent_at is null) then
    perform app.lead_form_sent(c.lead_id, c.form);
    update app.lead set follow_up_at = null where id = c.lead_id and last_contact_at is null;
    perform app.lead_todo(c.lead_id, null);
  end if;
  -- the number they left in the phone box before is the same person: it folds into the form, when the brand finds the form by it
  for v_lead in select distinct x.lead_id from app.lead_capture x join app.lead l on l.id = x.lead_id
                 where x.browser = (p ->> 'browser')::uuid and x.form in ('photo_box', 'dates_box') and l.source = 'phone_box' and l.status = 'new' and l.last_contact_at is null loop
    perform app.lead_form_sent(v_lead, p ->> 'form');
    if not exists (select 1 from app.lead where id = v_lead and status = 'new') then
      update app.lead set follow_up_at = null where id = v_lead; perform app.lead_todo(v_lead, null);
    end if;
  end loop;
  return jsonb_build_object('ok', c.id is not null);
end $$;

-- the visitor chose the least: what this browser typed and did not send is deleted, and the lead made of it alone that nobody contacted
create function app.lead_forget(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_browser uuid := (p ->> 'browser')::uuid; v_leads uuid[]; v_lead uuid;
begin
  with gone as (delete from app.lead_capture where browser = v_browser and sent_at is null returning lead_id) select array_agg(distinct lead_id) into v_leads from gone where lead_id is not null;
  for v_lead in delete from app.lead x where x.id = any(v_leads) and x.source = 'unfinished_form' and x.status = 'new' and x.last_contact_at is null
                 and not exists (select 1 from app.lead_capture y where y.lead_id = x.id) returning x.id loop
    perform app.lead_todo(v_lead, null);
  end loop;
  return jsonb_build_object('ok', true);
end $$;

-- The job, every few minutes. Returns the new leads (for the alert to the team) and the "finish your request" emails to send.
create function app.lead_follow(p_now timestamptz default now()) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare c app.lead_capture; l app.lead; v jsonb; w app.lead_who; v_new jsonb := '[]'; v_mail jsonb := '[]'; v_todos integer := 0; v_back integer := 0; v_won integer := 0;
begin
  perform pg_advisory_xact_lock(hashtextextended('app.lead_follow', 0));
  -- 1. typed, left alone and not sent: a lead, unless the person did it another way (up to ten minutes before: a late save after "sent")
  for c in select * from app.lead_capture where sent_at is null and lead_id is null and typed_at < p_now - make_interval(mins => app.lead_opt('capture_minutes')) order by typed_at limit 200 loop
    -- one row the brand's own rules refuse never stops the others
    begin
      w := row(c.name, c.email, c.phone, c.account_id, c.form, c.created_at - interval '10 minutes')::app.lead_who;
      if app.lead_sent_since(w) then update app.lead_capture set sent_at = p_now where id = c.id; continue; end if;
      v := app.lead_open(jsonb_build_object('name', c.name, 'email', c.email, 'phone', c.phone, 'source', 'unfinished_form', 'form', c.form, 'about', c.about, 'visitor', c.visitor, 'account_id', c.account_id, 'offers', false));
      update app.lead_capture set lead_id = (v ->> 'id')::uuid where id = c.id;
      if (v ->> 'new')::boolean then
        update app.lead set follow_up_at = p_now + make_interval(mins => app.lead_opt('follow_minutes')) where id = (v ->> 'id')::uuid;
        v_new := v_new || jsonb_build_object('id', v ->> 'id', 'form', c.form);
      end if;
    exception when others then
      raise warning 'lead_follow: a typed form was left out (%)', sqlstate;
      update app.lead_capture set sent_at = p_now where id = c.id;
    end;
  end loop;
  -- 2. one email in all to a person about an unfinished form, within two days, and at most 100 an hour from the whole site. Not
  -- to someone quiet, and not while a person on the team is already talking to them. It carries no name: anyone can type one.
  if app.lead_opt('finish_on') = 1 then
    for c in select * from app.lead_capture x where x.sent_at is null and x.finish and x.lead_id is not null and x.email is not null and x.asked_at is null
               and x.typed_at between p_now - interval '2 days' and p_now - make_interval(mins => app.lead_opt('finish_minutes'))
               and not exists (select 1 from app.lead_capture y where y.email = x.email and y.asked_at is not null)
               and exists (select 1 from app.lead y where y.id = x.lead_id and y.last_contact_at is null and y.status = 'new')
               and app.email_may_send(x.email, 'marketing') and not app.lead_quiet(row(x.name, x.email, x.phone, x.account_id, x.form, x.created_at)::app.lead_who) order by x.typed_at limit 50 loop
      w := row(c.name, c.email, c.phone, c.account_id, c.form, c.created_at - interval '10 minutes')::app.lead_who;
      -- two forms of one person in this run
      continue when exists (select 1 from app.lead_capture x where x.email = c.email and x.asked_at is not null);
      if app.lead_sent_since(w) then update app.lead_capture set sent_at = p_now where id = c.id; continue; end if;
      exit when not app.rate_check('lead-finish', 100, '1 hour');
      update app.lead_capture set asked_at = p_now where id = c.id;
      perform app.lead_say(c.lead_id, null, 'We sent one email with a link to finish the form.');
      v_mail := v_mail || jsonb_build_object('to', c.email, 'form', c.form, 'about', c.about);
    end loop;
  end if;
  -- 3. a claim that led to no contact ends, and its To do is for the team again
  for l in update app.lead set owner_id = null, claim_until = null, follow_up_at = p_now where claim_until < p_now and last_contact_at is null returning * loop
    perform app.lead_say(l.id, null, 'Nobody made contact in time, so this lead is free again.'); v_back := v_back + 1;
  end loop;
  -- 4. an unfinished form of a person who wrote another way since goes into the newer lead; else the follow-up is due: one open To do
  for l in select x.* from app.lead x where x.source = 'unfinished_form' and x.status = 'new' and x.last_contact_at is null
            and exists (select 1 from app.lead y where y.source <> 'unfinished_form' and y.kind <> 'game' and y.created_at > x.created_at and y.status in ('new', 'contacted') and (lower(y.email) = lower(x.email) or y.phone = x.phone)) loop
    perform app.lead_form_sent(l.id, null); perform app.lead_todo(l.id, null);
  end loop;
  for l in update app.lead set follow_up_at = null where follow_up_at <= p_now and status in ('new', 'contacted', 'qualified', 'quoted') returning * loop
    perform app.lead_todo(l.id, left(case when l.last_contact_at is null then 'Contact a new lead: ' else 'Contact this lead again: ' end || coalesce(l.name, l.phone, l.email, 'no name'), 160)); v_todos := v_todos + 1;
  end loop;
  -- 5. the person paid an order: the unfinished form is won, for whoever holds it
  for l in update app.lead x set status = 'won', claim_until = null, follow_up_at = null from (select s.lead_id, lower(s.email) as email, right(regexp_replace(coalesce(s.phone, ''), '\D', '', 'g'), 10) as phone, s.at from app.dash_wins(p_now - interval '60 days') s where s.booked) s
            where x.status in ('new', 'contacted', 'qualified', 'quoted') and x.source = 'unfinished_form' and x.detail ->> 'form' not in ('partner', 'print_shop') and s.at >= x.created_at and (s.lead_id = x.id::text or s.email = lower(x.email) or (s.phone <> '' and s.phone = right(regexp_replace(coalesce(x.phone, ''), '\D', '', 'g'), 10))) returning x.* loop
    perform app.lead_say(l.id, null, 'Won: they paid an order.'); perform app.lead_todo(l.id, null); v_won := v_won + 1;
  end loop;
  -- 6. nothing typed is kept longer than it is needed
  delete from app.lead_capture where typed_at < p_now - make_interval(days => app.lead_opt('keep_days'));
  -- and a lead made of it that nobody contacted goes with it, with its To do
  for l in delete from app.lead x where x.source = 'unfinished_form' and x.created_at < p_now - make_interval(days => app.lead_opt('keep_days')) and x.last_contact_at is null
            and x.status in ('new', 'lost', 'spam', 'merged') and not exists (select 1 from app.lead_capture y where y.lead_id = x.id) returning x.* loop
    perform app.lead_todo(l.id, null);
  end loop;
  return jsonb_build_object('new', v_new, 'finish', v_mail, 'todos', v_todos, 'freed', v_back, 'won', v_won);
end $$;

-- what a person typed into forms, for the lead's page
create function app.lead_typed_of(p_lead uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('form', form, 'about', about, 'at', typed_at, 'sent', sent_at is not null and form not in ('photo_box', 'dates_box'), 'asked_at', asked_at) order by typed_at desc), '[]'::jsonb) from app.lead_capture where lead_id = p_lead $$;

do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'app'::regnamespace and p.proname in ('lead_typed', 'lead_form_done', 'lead_forget', 'lead_follow', 'lead_typed_of',
    'lead_opt', 'lead_account', 'lead_sent_since', 'lead_quiet', 'lead_open', 'lead_say', 'lead_todo', 'lead_form_name', 'lead_form_sent') loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
  grant execute on function app.lead_typed(jsonb), app.lead_form_done(jsonb), app.lead_forget(jsonb), app.lead_follow(timestamptz) to service_role;
end $$;

-- ---------------------------------------------------------------- the rest of the desk
-- the To do is done when somebody made contact, or the lead is over
create function app.lead_todo_over() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  new.follow_up_at := null;
  update app.todo set done_at = now() where source = 'lead:' || new.id and done_at is null;
  return new;
end $$;
revoke all on function app.lead_todo_over() from public, anon, authenticated;
create trigger lead_todo_over before update of last_contact_at, status on app.lead for each row
  when (new.last_contact_at is distinct from old.last_contact_at or new.status is distinct from old.status) execute function app.lead_todo_over();

-- a sent form takes over the unfinished lead of the same person: from here it is a new request, with its emails, its alert and its clock
select pg_temp.patch_fn('app.lead_create(jsonb)'::regprocedure, $o$and status = 'new' and created_at > now() - interval '1 day' order by created_at desc limit 1 for update;
  if found then$o$, $n$and status = 'new' and (created_at > now() - interval '1 day' or source = 'unfinished_form')
    and (source <> 'unfinished_form' or p ->> 'tenant_id' is null or exists (select 1 from zil.tenants t where t.id::text = p ->> 'tenant_id' and t.is_zillions)) order by (source = 'unfinished_form'), created_at desc limit 1 for update;
  if found then
    v_new := v_lead.source = 'unfinished_form';
    if v_new then
      update app.lead set source = coalesce(nullif(p ->> 'source', ''), 'website'), detail = detail - 'form', created_at = now(), alerted_at = null, waiting_alerted_at = null, follow_up_at = null, phone = v_phone,
        customer_id = v_customer, tenant_id = (select id from zil.tenants where id::text = p ->> 'tenant_id'), value_cents = (p #>> '{detail,estimate_high_cents}')::bigint where id = v_lead.id;
      perform app.lead_todo(v_lead.id, null);
    end if;$n$);
-- the lead says that it is an unfinished form, and which
select pg_temp.patch_fn('app.lead_json(app.lead)'::regprocedure, $o$'source_label', l.source_label,$o$, $n$'unfinished', case when l.source = 'unfinished_form' then app.lead_form_name(l.detail ->> 'form') end, 'typed', app.lead_typed_of(l.id), 'source_label', l.source_label,$n$);
select pg_temp.patch_fn('app.lead_heat(app.lead)'::regprocedure, $o$'t', 'Just asked');$o$, $n$'t', case when l.source = 'unfinished_form' then 'Just left a form unfinished' else 'Just asked' end);$n$);
select pg_temp.patch_fn('app.lead_heat(app.lead)'::regprocedure, $o$'t', 'Asked today, no answer yet');$o$, $n$'t', case when l.source = 'unfinished_form' then 'Left a form unfinished today' else 'Asked today, no answer yet' end);$n$);
select pg_temp.patch_fn('app.dash_leads(timestamptz)'::regprocedure, $o$case d.kind when 'quote'$o$, $n$case case when d.source = 'unfinished_form' then 'unfinished' else d.kind end when 'unfinished' then 'Unfinished forms' when 'quote'$n$);

-- the AI agents answer people who pressed Send; these are for a person
select pg_temp.patch_fn('app._agent_work(text)'::regprocedure, $o$and l.status = 'new' and l.owner_id is null$o$, $n$and l.source <> 'unfinished_form' and l.status = 'new' and l.owner_id is null$n$);

-- ten phones a person, the ones opened last (kit 0.68.0): nobody can fill the minute tick with phones
select pg_temp.patch_fn('app.glance_phone_put(jsonb)'::regprocedure, $o$  returning * into g;$o$, $n$  returning * into g;
  delete from app.glance_phone where v_who not like 'none:%' and token in (select token from app.glance_phone where who = v_who and token <> v_token order by opened_at desc, token offset 9);$n$);

update app.schema_marker set version = 127, applied_at = now();
