-- 0247 Print shops we would like to work with: a list, and one person who writes to one shop at a time.
--   * a prospect has a published business address, the page it was found on, and why our email is about the work it does (Canada's anti-spam law:
--     implied consent of an address its owner published, without a note against such email)
--   * nothing leaves by itself: a person writes it, reads the preview, and sends that text. At most one follow-up, a week later or more, never after
--     an answer, a stop or an application, and never twice
--   * each email carries who we are, our full mailing address and one link to stop. A stop also takes back what has not left yet
-- Sales and Admin. Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzb_prospects.sql
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into zil.settings (key, label, value) values ('recruit', 'Writing to print shops', jsonb_build_object('follow_days', 7, 'per_day', 20,
  'subject', 'Print jobs for {shop}',
  'body', E'Hi,\n\nI found {shop} while looking for print shops in {city}. Zillions sends paid print jobs to independent shops across Canada. We bring the customer, buy the blanks and ship them to your door. You print, pack and ship, at the rates you set.\n\nThere is no fee to join, and you choose how many pieces a day you take.\n\nWould you like to hear more? Reply to this email, or look at zillions.ink/for-print-shops.\n\n{me}\nZillions',
  'follow_subject', 'Print jobs for {shop}: one more note',
  'follow_body', E'Hi,\n\nI wrote to you about print jobs for {shop}. If it is of interest, reply to this email and I will tell you how it works. If not, there is nothing to do: this is my last note.\n\n{me}\nZillions'));

create table zil.shop_prospects (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (length(btrim(name)) between 2 and 120),
  city         text check (length(city) <= 80),
  province     text check (province in ('AB', 'BC', 'MB', 'NB', 'NL', 'NS', 'NT', 'NU', 'ON', 'PE', 'QC', 'SK', 'YT')),
  email        text not null check (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  email_source text not null check (email_source ~ '^https?://[^\s]{4,}$' and length(email_source) <= 300),
  published_ok boolean not null check (published_ok),     -- the page gives the address to the public and says nothing against such email
  relevance    text not null check (length(btrim(relevance)) between 10 and 300),
  phone        text check (length(phone) <= 40),
  methods      text[] not null default '{}' check (methods <@ array['screen_print', 'embroidery', 'dtf', 'dtg']),
  notes        text check (length(notes) <= 2000),
  status       text not null default 'new' check (status in ('new', 'written', 'followed_up', 'answered', 'applied', 'joined', 'not_a_fit', 'stopped')),
  why          text check (length(why) <= 300),
  answered_at  timestamptz,                               -- they wrote or said something back: no email of this kind goes any more, also after closing and opening
  subject      text check (length(subject) <= 150),       -- the draft of the next email
  body         text check (length(body) <= 4000),
  shop_id      uuid references zil.print_shops (id) on delete set null,
  added_by     uuid references app.staff (id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create unique index shop_prospects_email on zil.shop_prospects (email);
create index shop_prospects_list on zil.shop_prospects (status, created_at desc);
create index shop_prospects_shop on zil.shop_prospects (shop_id);
create index shop_prospects_added_by on zil.shop_prospects (added_by);
alter table zil.shop_prospects enable row level security;
revoke all on zil.shop_prospects from public, anon, authenticated;

create table zil.prospect_messages (
  id          uuid primary key default gen_random_uuid(),
  prospect_id uuid not null references zil.shop_prospects (id) on delete cascade,
  n           integer not null check (n in (1, 2)),       -- the first, and one follow-up
  subject     text not null,
  body        text not null,
  sent_by     uuid references app.staff (id) on delete set null,
  created_at  timestamptz not null default now(),
  unique (prospect_id, n)
);
create index prospect_messages_sent_by on zil.prospect_messages (sent_by, created_at desc);
alter table zil.prospect_messages enable row level security;
revoke all on zil.prospect_messages from public, anon, authenticated;

-- May an email still go to this address now? Null, or the reason in plain words. Looked at before a send and again when the email is made.
create function app.prospect_stop_reason(p_email text) returns text
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select case
    when not app.greeting_address_ok() then 'Settings, Email has no full mailing address with its postal code. The law asks for it in each of these emails.'
    when exists (select 1 from app.email_suppression s where s.address = lower(p_email)) then 'This address bounced, complained or unsubscribed. Nothing more goes to it.'
    when (select c.status from app.contact_consent c where lower(btrim(c.email)) = lower(p_email) and c.channel = 'email' and (c.basis <> 'transactional' or c.status = 'withdrawn') order by c.at desc, c.id desc limit 1) = 'withdrawn' or app.email_texted_stop(p_email) then 'They asked us to stop. Nothing more goes to this address.'
    when exists (select 1 from zil.print_shops s where s.email = lower(p_email)) then 'This shop applied already. Work with it under Print shops.' end $$;
create function app.prospect_may(p_email text) returns boolean
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select app.prospect_stop_reason(p_email) is null and exists (select 1 from zil.shop_prospects p where p.email = lower(p_email) and p.status in ('written', 'followed_up')) $$;

-- what the next email can be: 1, 2 or nothing, and why not
create function app.prospect_next(x zil.shop_prospects) returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare v_days integer := greatest(coalesce((app.setting('recruit') ->> 'follow_days')::integer, 7), 3); v_first timestamptz; v_from date; v_no text;
begin
  if x.status not in ('new', 'written') then
    return jsonb_build_object('n', null, 'why', case x.status when 'followed_up' then 'The first email and its one follow-up are sent. Nothing more goes out.' when 'answered' then 'They answered. Go on in the Inbox.' when 'stopped' then 'They asked us to stop.' when 'not_a_fit' then 'Marked as not a fit.' else 'This shop applied. Work with it under Print shops.' end);
  end if;
  v_no := app.prospect_stop_reason(x.email);
  if v_no is not null then return jsonb_build_object('n', null, 'why', v_no); end if;
  if x.status = 'new' then return jsonb_build_object('n', 1); end if;
  select created_at into v_first from zil.prospect_messages where prospect_id = x.id and n = 1;
  v_from := (v_first at time zone 'America/Toronto')::date + v_days;
  if app.today() < v_from then return jsonb_build_object('n', null, 'from', v_from, 'why', 'One follow-up is possible from ' || to_char(v_from, 'FMMonth FMDD') || ', if they do not answer.'); end if;
  return jsonb_build_object('n', 2);
end $$;

create function app.prospect_fill(p_text text, x zil.shop_prospects, p_me text) returns text
language sql immutable set search_path = pg_catalog, pg_temp as $$
  select replace(replace(replace(p_text, '{shop}', x.name), '{city}', coalesce(nullif(x.city, ''), 'Canada')), '{me}', split_part(coalesce(p_me, ''), ' ', 1)) $$;

create function app.prospect_seal(x zil.shop_prospects) returns text
language sql immutable security definer set search_path = pg_catalog, pg_temp as $$ select app.sha256_hex(jsonb_build_array(x.email, x.subject, x.body, x.status)::text) $$;

create function app.prospects_view(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare v_q text := lower(btrim(coalesce(p ->> 'q', '')));
begin
  perform app.sales_only('The list of print shops to write to is');
  return jsonb_build_object('counts', (select coalesce(jsonb_object_agg(status, n), '{}'::jsonb) from (select status, count(*) n from zil.shop_prospects group by status) c),
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'city', x.city, 'province', x.province, 'status', x.status, 'email', x.email, 'created_at', x.created_at, 'last_at', (select max(m.created_at) from zil.prospect_messages m where m.prospect_id = x.id),
        'follow', x.status = 'written' and (app.prospect_next(x) ->> 'n') = '2') order by x.created_at desc), '[]'::jsonb)
      from (select * from zil.shop_prospects y where (coalesce(p ->> 'status', '') = '' or y.status = p ->> 'status') and (v_q = '' or position(v_q in lower(y.name || ' ' || coalesce(y.city, '') || ' ' || y.email)) > 0) order by y.created_at desc limit 300) x));
end $$;

create function app.prospect_page(p_id uuid, p_staff uuid) returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare x zil.shop_prospects; v_next jsonb; v_set jsonb := app.setting('recruit'); v_me text;
begin
  perform app.sales_only('The list of print shops to write to is');
  select * into x from zil.shop_prospects where id = p_id;
  if x.id is null then return null; end if;
  v_next := app.prospect_next(x);
  select name into v_me from app.staff where id = p_staff;
  return to_jsonb(x) - 'published_ok' || jsonb_build_object('next', v_next, 'seal', case when x.subject is not null then app.prospect_seal(x) end, 'added_by', (select name from app.staff where id = x.added_by), 'mailing_address', app.setting('email') ->> 'footer_address',
    'template', case when v_next ->> 'n' is not null then jsonb_build_object('subject', app.prospect_fill(v_set ->> case when v_next ->> 'n' = '2' then 'follow_subject' else 'subject' end, x, v_me), 'body', app.prospect_fill(v_set ->> case when v_next ->> 'n' = '2' then 'follow_body' else 'body' end, x, v_me)) end,
    'messages', (select coalesce(jsonb_agg(jsonb_build_object('n', m.n, 'subject', m.subject, 'body', m.body, 'at', m.created_at, 'by', (select name from app.staff where id = m.sent_by),
        'state', coalesce((select o.status from zil.email_jobs j join app.notification_outbox o on o.id = j.outbox_id where j.dedupe_key = 'shop_recruit:' || x.id || ':' || m.n), 'queued')) order by m.n desc), '[]'::jsonb) from zil.prospect_messages m where m.prospect_id = x.id));
end $$;

-- what has not left yet does not leave. An email that waits for the morning was taken by a run already (claimed_at), so that does not count as left.
create function app.prospect_hold_back(p_email text) returns void
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  update app.notification_outbox set status = 'suppressed', last_error = 'they answered or asked us to stop' where to_address = lower(p_email) and template = 'shop_recruit' and status = 'queued';
  update zil.email_jobs set error = 'they answered or asked us to stop' where to_address = lower(p_email) and template = 'shop_recruit' and rendered_at is null and error is null;
end $$;

-- p: {do: save | draft | send | answered | close | open, id, ...}
create function app.prospect_act(p jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare x zil.shop_prospects; v_email text := lower(btrim(coalesce(p ->> 'email', ''))); v_next jsonb; v_text text; v_max integer := least(greatest(coalesce((app.setting('recruit') ->> 'per_day')::integer, 20), 1), 50); v_n integer;
begin
  perform app.sales_only('The list of print shops to write to is');
  if nullif(p ->> 'id', '') is not null then
    select * into x from zil.shop_prospects where id = (p ->> 'id')::uuid for update;
    if x.id is null then raise exception 'That print shop is not on the list.' using errcode = '22023'; end if;
  elsif p ->> 'do' is distinct from 'save' then raise exception 'That print shop is not on the list.' using errcode = '22023'; end if;

  if p ->> 'do' = 'save' then
    if length(btrim(coalesce(p ->> 'name', ''))) not between 2 and 120 then raise exception 'Give the name of the print shop.' using errcode = '22023'; end if;
    if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Give the email address the shop publishes.' using errcode = '22023'; end if;
    if coalesce(p ->> 'email_source', '') !~ '^https?://[^\s]{4,}$' or length(p ->> 'email_source') > 300 then raise exception 'Give the web page where the shop publishes this address, with https.' using errcode = '22023'; end if;
    if coalesce(p ->> 'published_ok', '') not in ('on', 'true') then raise exception 'Tick that the page gives this address to the public and says nothing against such email. Without that we may not write.' using errcode = '22023'; end if;
    if length(btrim(coalesce(p ->> 'relevance', ''))) < 10 then raise exception 'Say in a few words why our email is about the work this shop does.' using errcode = '22023'; end if;
    if coalesce(p ->> 'phone', '') <> '' and app.e164(p ->> 'phone') is null then raise exception 'That phone number is not complete.' using errcode = '22023'; end if;
    if exists (select 1 from zil.shop_prospects y where y.email = v_email and y.id is distinct from x.id) then raise exception 'This address is on the list already: %.', (select name from zil.shop_prospects where email = v_email) using errcode = '22023'; end if;
    if x.id is null and exists (select 1 from zil.print_shops s where s.email = v_email) then raise exception 'This shop applied already. Work with it under Print shops.' using errcode = '22023'; end if;
    if x.status <> 'new' and v_email <> x.email then raise exception 'We wrote to this address. Add another shop for another address.' using errcode = '22023'; end if;
    insert into zil.shop_prospects (id, name, city, province, email, email_source, published_ok, relevance, phone, methods, notes, added_by)
    values (coalesce(x.id, gen_random_uuid()), btrim(p ->> 'name'), nullif(btrim(coalesce(p ->> 'city', '')), ''), nullif(p ->> 'province', ''), v_email, p ->> 'email_source', true, btrim(p ->> 'relevance'), app.e164(p ->> 'phone'),
      array(select m from unnest(array['screen_print', 'embroidery', 'dtf', 'dtg']) m where p ->> ('m_' || m) in ('on', 'true')), nullif(btrim(coalesce(p ->> 'notes', '')), ''), p_staff)
    on conflict (id) do update set name = excluded.name, city = excluded.city, province = excluded.province, email = excluded.email, email_source = excluded.email_source, relevance = excluded.relevance, phone = excluded.phone, methods = excluded.methods, notes = excluded.notes, updated_at = now()
    returning * into x;
    perform app.live_bump(array['prospects']);
    return jsonb_build_object('ok', true, 'id', x.id, 'message', 'Saved.');
  end if;

  if p ->> 'do' in ('draft', 'send') then
    v_next := app.prospect_next(x);
    if v_next ->> 'n' is null then raise exception '%', v_next ->> 'why' using errcode = '22023'; end if;
  end if;
  if p ->> 'do' = 'draft' then
    v_text := replace(btrim(coalesce(p ->> 'body', '')), E'\r\n', E'\n');
    if length(btrim(coalesce(p ->> 'subject', ''))) not between 5 and 150 then raise exception 'Give the email a subject of 5 to 150 letters.' using errcode = '22023'; end if;
    if length(v_text) not between 40 and 4000 then raise exception 'Write 40 to 4,000 letters.' using errcode = '22023'; end if;
    if (p ->> 'subject') || v_text ~ '\{[a-z_]+\}' then raise exception 'A name in curly brackets is still in the text. Write what belongs there.' using errcode = '22023'; end if;
    if app.contact_out_error(v_text, x.email, x.phone) is not null then raise exception '%', app.contact_out_error(v_text, x.email, x.phone) using errcode = '22023'; end if;
    update zil.shop_prospects set subject = btrim(p ->> 'subject'), body = v_text, updated_at = now() where id = x.id;
    return jsonb_build_object('ok', true, 'message', 'This is how it reads. Send it when it is right.');
  elsif p ->> 'do' = 'send' then
    if x.subject is null or x.body is null then raise exception 'Write the email and look at the preview first.' using errcode = '22023'; end if;
    if p ->> 'seal' is distinct from app.prospect_seal(x) then raise exception 'The text changed after you opened this page. Read the preview again, then send.' using errcode = '22023'; end if;
    perform pg_advisory_xact_lock(hashtextextended('prospect:' || p_staff, 0));
    select count(*) into v_n from zil.prospect_messages where sent_by = p_staff and created_at > now() - interval '24 hours';
    if v_n >= v_max then raise exception 'You sent % of these in the last day. Write to the next one tomorrow.', v_n using errcode = '22023'; end if;
    insert into zil.prospect_messages (prospect_id, n, subject, body, sent_by) values (x.id, (v_next ->> 'n')::integer, x.subject, x.body, p_staff);
    update zil.shop_prospects set status = case when v_next ->> 'n' = '1' then 'written' else 'followed_up' end, subject = null, body = null, updated_at = now() where id = x.id;
    perform app.email_enqueue('shop_recruit', x.email, jsonb_build_object('subject', x.subject, 'message', x.body, 'shop_name', x.name), 'marketing', 'shop_recruit:' || x.id || ':' || (v_next ->> 'n'));
    insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'prospect.send', x.id::text, jsonb_build_object('n', v_next -> 'n', 'source', x.email_source, 'relevance', x.relevance));
    perform app.live_bump(array['prospects']);
    return jsonb_build_object('ok', true, 'message', 'On its way to ' || x.name || '. Between 21:00 and 08:00 it waits for the morning.');
  elsif p ->> 'do' = 'answered' then
    if x.status not in ('new', 'written', 'followed_up') then raise exception 'This one is not waiting for an answer.' using errcode = '22023'; end if;
    update zil.shop_prospects set status = 'answered', answered_at = now(), updated_at = now() where id = x.id;
  elsif p ->> 'do' = 'close' then
    if x.status in ('applied', 'joined', 'stopped') then raise exception 'This one is closed already.' using errcode = '22023'; end if;
    update zil.shop_prospects set status = case when coalesce(p ->> 'stop', '') in ('on', 'true') then 'stopped' else 'not_a_fit' end, why = nullif(left(btrim(coalesce(p ->> 'why', '')), 300), ''), updated_at = now() where id = x.id;
    if coalesce(p ->> 'stop', '') in ('on', 'true') then perform app.consent_set(x.email, null, false); end if;
  elsif p ->> 'do' = 'open' then
    if x.status <> 'not_a_fit' then raise exception 'Only one marked as not a fit is opened again.' using errcode = '22023'; end if;
    update zil.shop_prospects set status = case when x.answered_at is not null then 'answered' else coalesce((select case max(n) when 1 then 'written' when 2 then 'followed_up' end from zil.prospect_messages where prospect_id = x.id), 'new') end, why = null, updated_at = now() where id = x.id;
  else raise exception 'That action is not available.' using errcode = '22023'; end if;
  if p ->> 'do' in ('answered', 'close') then perform app.prospect_hold_back(x.email); end if;
  perform app.live_bump(array['prospects']);
  return jsonb_build_object('ok', true, 'message', 'Saved.');
end $$;

-- an answer by email: no follow-up goes any more. An out of office note is no answer (the inbox says so a moment later, so this looks at the end).
create function app.prospect_answered() returns trigger
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if exists (select 1 from app.inbound_mail m where m.id = new.id and not m.automated and m.status <> 'system') then
    update zil.shop_prospects set status = case status when 'not_a_fit' then status else 'answered' end, answered_at = now(), updated_at = now() where email = new.from_address and status in ('written', 'followed_up', 'not_a_fit');
    if found then perform app.prospect_hold_back(new.from_address); perform app.live_bump(array['prospects']); end if;
  end if;
  return null;
end $$;
create constraint trigger prospect_answered after insert on app.inbound_mail deferrable initially deferred for each row execute function app.prospect_answered();

create function app.prospect_stopped() returns trigger
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  update zil.shop_prospects set status = 'stopped', updated_at = now() where email = lower(btrim(new.email)) and status not in ('applied', 'joined', 'stopped');
  perform app.prospect_hold_back(new.email);
  return null;
end $$;
create trigger prospect_stopped after insert on app.contact_consent for each row when (new.status = 'withdrawn' and new.channel = 'email' and new.email is not null) execute function app.prospect_stopped();

create function app.prospect_joined() returns trigger
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  update zil.shop_prospects set status = case when new.status in ('approved', 'active', 'paused') then 'joined' else 'applied' end, shop_id = new.id, updated_at = now() where (email = new.email or shop_id = new.id) and status <> 'joined';
  if found then perform app.prospect_hold_back(new.email); end if;
  return null;
end $$;
create trigger prospect_joined after insert or update of status on zil.print_shops for each row execute function app.prospect_joined();

-- and once more right before each run of the sender: an email made earlier goes only if it still may
select pg_temp.patch_fn('app.outbox_drop_late()'::regprocedure, $o$  with late as ($o$, $n$  with no_more as (update app.notification_outbox set status = 'suppressed', last_error = 'this print shop gets no such email any more'
     where status = 'queued' and template = 'shop_recruit' and not app.prospect_may(to_address)),
  late as ($n$);

select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    when 'staff_read:whoami' then$o$, $n$    when 'staff_read:prospects' then return app.prospects_view(p);
    when 'staff_read:prospect' then return app.prospect_page((p ->> 'id')::uuid, p_staff);
    when 'staff_do:prospect_act' then return app.prospect_act(p, p_staff);
    when 'staff_read:whoami' then$n$);

do $$ declare f text; begin
  foreach f in array array['prospect_stop_reason(text)', 'prospect_may(text)', 'prospect_next(zil.shop_prospects)', 'prospect_fill(text, zil.shop_prospects, text)', 'prospect_seal(zil.shop_prospects)', 'prospects_view(jsonb)', 'prospect_page(uuid, uuid)', 'prospect_hold_back(text)',
    'prospect_act(jsonb, uuid)', 'prospect_answered()', 'prospect_stopped()', 'prospect_joined()'] loop
    execute 'revoke all on function app.' || f || ' from public, anon, authenticated, service_role';
  end loop;
end $$;
grant execute on function app.prospect_may(text) to service_role;
update app.schema_marker set version = 247, applied_at = now();
