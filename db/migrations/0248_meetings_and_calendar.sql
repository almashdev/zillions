-- 0248 Calls that a person picks a time for, and a private calendar for each staff member.
--   * staff set the hours of their week. A staff member sends one lead or print shop a private link; that person picks a time that is available,
--     moves it or calls it off. Two people never get the same time
--   * the confirmation, a move, the reminder and the cancellation carry one calendar event (the same id, a higher number each time)
--   * each staff member has one private calendar address with their calls, the follow-up days of their leads and, for Admin and Production, the
--     print and ship days of the jobs. A new address makes the old one stop
-- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzc_meetings.sql
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into zil.settings (key, label, value) values ('meetings', 'Calls by appointment', '{"minutes": 30, "notice_hours": 4, "days_ahead": 21, "link_days": 14}');

create table zil.meeting_hours (
  staff_id uuid not null references app.staff (id) on delete cascade,
  dow      integer not null check (dow between 1 and 7),   -- 1 is Monday
  from_t   time not null,
  to_t     time not null,
  primary key (staff_id, dow),
  check (to_t > from_t)
);
create table zil.meeting_days_off (
  staff_id uuid not null references app.staff (id) on delete cascade,
  day      date not null,
  primary key (staff_id, day)
);
create table zil.meeting_links (
  id         uuid primary key default gen_random_uuid(),
  token      text not null unique check (token ~ '^[0-9a-f]{48}$'),
  staff_id   uuid not null references app.staff (id) on delete cascade,
  lead_id    uuid references app.lead (id) on delete cascade,
  shop_id    uuid references zil.print_shops (id) on delete cascade,
  name       text check (length(name) <= 120),
  email      text not null check (email = lower(email)),
  phone      text,
  topic      text not null check (length(btrim(topic)) between 3 and 120),
  sent_at    timestamptz not null default now(),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  check (num_nonnulls(lead_id, shop_id) = 1)
);
create index meeting_links_staff on zil.meeting_links (staff_id);
create index meeting_links_lead on zil.meeting_links (lead_id, created_at desc);
create index meeting_links_shop on zil.meeting_links (shop_id, created_at desc);
create table zil.meetings (
  id          uuid primary key default gen_random_uuid(),
  link_id     uuid not null references zil.meeting_links (id) on delete cascade,
  staff_id    uuid not null references app.staff (id) on delete cascade,
  starts_at   timestamptz not null,
  ends_at     timestamptz not null,
  status      text not null default 'booked' check (status in ('booked', 'cancelled')),
  sequence    integer not null default 0,
  phone       text not null,
  note        text check (length(note) <= 600),
  tz          text not null default 'America/Toronto' check (length(tz) <= 60),
  reminded_at timestamptz,
  cancelled_by text check (cancelled_by in ('visitor', 'staff')),
  why         text check (length(why) <= 300),
  created_at  timestamptz not null default now(),
  check (ends_at > starts_at),
  check ((status = 'cancelled') = (cancelled_by is not null))
);
-- the promise: one time of one person is given once
create unique index meetings_one_time on zil.meetings (staff_id, starts_at) where status = 'booked';
create unique index meetings_one_of_link on zil.meetings (link_id) where status = 'booked';
create index meetings_staff on zil.meetings (staff_id, starts_at);
create index meetings_link on zil.meetings (link_id);
create index meetings_next on zil.meetings (starts_at) where status = 'booked';
create table zil.calendar_feeds (
  staff_id   uuid primary key references app.staff (id) on delete cascade,
  token      text not null unique check (token ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  read_at    timestamptz
);
do $$ declare t text; begin
  foreach t in array array['meeting_hours', 'meeting_days_off', 'meeting_links', 'meetings', 'calendar_feeds'] loop
    execute format('alter table zil.%I enable row level security', t);
    execute format('revoke all on zil.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- two calls that only overlap (the length of a call changed in Settings) are refused too; one person's calls are looked at one by one
create function app.meeting_no_overlap() returns trigger
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if new.status <> 'booked' then return new; end if;
  perform pg_advisory_xact_lock(hashtextextended('zil.meetings:' || new.staff_id, 0));
  if exists (select 1 from zil.meetings m where m.staff_id = new.staff_id and m.status = 'booked' and m.id <> new.id and m.starts_at < new.ends_at and m.ends_at > new.starts_at) then
    raise exception 'Somebody just took that time. Pick another one.' using errcode = '22023'; end if;
  return new;
end $$;
create trigger meeting_no_overlap before insert or update of starts_at, ends_at, staff_id, status on zil.meetings for each row execute function app.meeting_no_overlap();

create function app.meeting_setting(p_key text, p_default integer) returns integer
language sql stable security definer set search_path = pg_catalog, pg_temp as $$ select coalesce((app.setting('meetings') ->> p_key)::integer, p_default) $$;

-- the times of one person that are available now. The hours are Toronto hours, on both sides of a clock change.
create function app.meeting_slots(p_staff uuid, p_except uuid default null) returns table (starts_at timestamptz, ends_at timestamptz)
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  with c as (select make_interval(mins => greatest(app.meeting_setting('minutes', 30), 10)) as len, now() + make_interval(hours => app.meeting_setting('notice_hours', 4)) as first, app.today() as d0, least(app.meeting_setting('days_ahead', 21), 60) as n)
  select x.s, x.s + c.len from c cross join lateral generate_series(0, c.n) i join zil.meeting_hours h on h.staff_id = p_staff and h.dow = extract(isodow from c.d0 + i)
    cross join lateral generate_series((c.d0 + i) + h.from_t, (c.d0 + i) + h.to_t - c.len, c.len) l(t) cross join lateral (select l.t at time zone 'America/Toronto' as s) x
   where x.s >= c.first and exists (select 1 from app.staff s where s.id = p_staff and s.active and s.suspended_at is null)
     and not exists (select 1 from zil.meeting_days_off o where o.staff_id = p_staff and o.day = c.d0 + i)
     and not exists (select 1 from zil.meetings m where m.staff_id = p_staff and m.status = 'booked' and m.id is distinct from p_except and m.starts_at < x.s + c.len and m.ends_at > x.s)
   order by x.s $$;

-- a moment in words, in Toronto and where the other person is
create function app.meeting_when(p_at timestamptz, p_tz text default 'America/Toronto') returns text
language plpgsql stable set search_path = pg_catalog, pg_temp as $$
declare v text := to_char(p_at at time zone 'America/Toronto', 'FMDay, FMMonth FMDD at FMHH12:MI am') || ' Toronto time'; v_there text;
begin
  if p_tz is null or p_tz = 'America/Toronto' or not exists (select 1 from pg_timezone_names where name = p_tz) then return v; end if;
  if (p_at at time zone p_tz) = (p_at at time zone 'America/Toronto') then return v; end if;
  v_there := to_char(p_at at time zone p_tz, 'FMDay, FMMonth FMDD at FMHH12:MI am');
  return v_there || ' your time (' || v || ')';
end $$;

-- every email of a call, with the calendar event it carries
-- 'taken': a colleague takes the call over, so it leaves the calendar of the person who had it (before the row changes)
create function app.meeting_mail(p_id uuid, p_what text, p_key text, p_by text default null) returns void
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare m zil.meetings; l zil.meeting_links; st app.staff; v jsonb; v_cal jsonb; v_first text;
begin
  select * into m from zil.meetings where id = p_id; select * into l from zil.meeting_links where id = m.link_id; select * into st from app.staff where id = m.staff_id;
  v_first := split_part(st.name, ' ', 1);
  v_cal := jsonb_build_object('uid', 'call-' || m.id || '@zillions.ink', 'sequence', m.sequence, 'method', case when m.status = 'cancelled' then 'CANCEL' else 'REQUEST' end, 'start', m.starts_at, 'end', m.ends_at);
  v := jsonb_build_object('first_name', split_part(coalesce(l.name, ''), ' ', 1), 'with', v_first, 'topic', l.topic, 'when', app.meeting_when(m.starts_at, m.tz), 'phone', m.phone, 'token', l.token, 'moved', m.sequence > 0, 'why', m.why, 'by', m.cancelled_by);
  if p_what in ('confirmed', 'reminder', 'cancelled') then
    perform app.email_enqueue(case p_what when 'confirmed' then 'meeting_confirmed' when 'reminder' then 'meeting_reminder' else 'meeting_cancelled' end, l.email, v || case when p_what = 'reminder' then '{}'::jsonb else jsonb_build_object('_calendar', v_cal || jsonb_build_object('title', 'Call with ' || v_first || ' at Zillions', 'about', l.topic || '. We call you at ' || m.phone || '.')) end, 'transactional', 'meeting_' || p_what || ':' || m.id || ':' || p_key);
  end if;
  if p_what in ('confirmed', 'cancelled', 'taken') then
    if p_what = 'taken' then v_cal := v_cal || jsonb_build_object('method', 'CANCEL', 'sequence', m.sequence + 1); end if;
    v := jsonb_build_object('who', coalesce(nullif(l.name, ''), l.email), 'topic', l.topic, 'when', app.meeting_when(m.starts_at), 'phone', m.phone, 'note', m.note, 'moved', m.sequence > 0, 'why', m.why, 'by', case when p_what = 'taken' then 'taken' else m.cancelled_by end, 'taker', p_by, 'meeting_id', m.id, 'url', coalesce('/staff/leads/' || l.lead_id, '/staff/print-shops/' || l.shop_id),
      '_calendar', v_cal || jsonb_build_object('title', 'Call ' || coalesce(nullif(l.name, ''), l.email), 'about', l.topic || '. Call ' || m.phone || coalesce(E'.\n' || m.note, '')));
    perform app.email_enqueue(case p_what when 'confirmed' then 'staff_meeting_booked' else 'staff_meeting_cancelled' end, st.email, v, 'staff', 'staff_meeting_' || p_what || ':' || m.id || ':' || p_key);
    if not (p_what = 'cancelled' and m.cancelled_by = 'staff') then
      insert into app.alert (staff_id, code, tier, title, body, url, grp) values (st.id, 'meeting', 'normal', case when p_what = 'taken' then p_by || ' took over your call: ' when p_what = 'cancelled' then 'A call was cancelled: ' when m.sequence > 0 then 'A call was moved: ' else 'A call was booked: ' end || (v ->> 'who'), v ->> 'when', '/staff/meetings?on=' || m.id, 'leads');
      perform app.live_bump(array['alerts']);
    end if;
  end if;
end $$;

-- ---- the person with the link ----------------------------------------------------------------------------------------------------------------
create function app.meeting_page(p_token text) returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare l zil.meeting_links; m zil.meetings; v_up boolean;
begin
  select * into l from zil.meeting_links where token = p_token;
  if l.id is null then return null; end if;
  select * into m from zil.meetings where link_id = l.id order by status = 'booked' desc, created_at desc limit 1;
  v_up := exists (select 1 from app.staff s where s.id = l.staff_id and s.active and s.suspended_at is null);
  return jsonb_build_object('with', (select split_part(name, ' ', 1) from app.staff where id = l.staff_id), 'topic', l.topic, 'name', l.name, 'phone', coalesce(m.phone, l.phone), 'minutes', app.meeting_setting('minutes', 30),
    'state', case when m.status = 'booked' then case when m.ends_at <= now() then 'past' when m.starts_at <= now() then 'now' else 'booked' end when not v_up then 'gone' when l.expires_at < now() then 'expired' else 'open' end,
    'booking', case when m.status = 'booked' then jsonb_build_object('starts_at', m.starts_at, 'ends_at', m.ends_at, 'phone', m.phone, 'note', m.note) end, 'cancelled', m.status = 'cancelled',
    'slots', case when v_up and (m.status = 'booked' and m.starts_at > now() or m.status is distinct from 'booked' and l.expires_at >= now()) then (select coalesce(jsonb_agg(s.starts_at order by s.starts_at), '[]'::jsonb) from app.meeting_slots(l.staff_id, case when m.status = 'booked' then m.id end) s) else '[]'::jsonb end);
end $$;

create function app.meeting_book(p_token text, p jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare l zil.meeting_links; m zil.meetings; v_at timestamptz; v_end timestamptz; v_phone text := app.e164(p ->> 'phone'); v_tz text := p ->> 'tz';
begin
  select * into l from zil.meeting_links where token = p_token for update;
  if l.id is null then raise exception 'This link does not work any more.' using errcode = '22023'; end if;
  if not app.rate_check('meeting:' || l.id, 12, '1 hour') then raise exception 'That is a lot of changes. Try again in an hour.' using errcode = '22023'; end if;
  begin v_at := (p ->> 'starts_at')::timestamptz; exception when others then v_at := null; end;
  if v_at is null then raise exception 'Pick a time first.' using errcode = '22023'; end if;
  if v_phone is null then raise exception 'Give the phone number we can call, with the area code.' using errcode = '22023'; end if;
  if v_tz is null or not exists (select 1 from pg_timezone_names where name = v_tz) then v_tz := 'America/Toronto'; end if;
  select * into m from zil.meetings where link_id = l.id and status = 'booked' for update;
  if m.id is null and l.expires_at < now() then raise exception 'This link has ended. Reply to our email and we send a new one.' using errcode = '22023'; end if;
  if m.id is not null and m.starts_at <= now() then raise exception 'The time of this call has come. Reply to our email to plan another one.' using errcode = '22023'; end if;
  if m.starts_at = v_at then
    if m.phone is distinct from v_phone or m.note is distinct from nullif(left(btrim(coalesce(p ->> 'note', '')), 600), '') then
      update zil.meetings set phone = v_phone, note = nullif(left(btrim(coalesce(p ->> 'note', '')), 600), ''), tz = v_tz, sequence = sequence + 1 where id = m.id returning * into m;
      perform app.meeting_mail(m.id, 'confirmed', m.sequence::text);
    end if;
    return jsonb_build_object('ok', true);   -- pressed twice
  end if;
  perform pg_advisory_xact_lock(hashtextextended('zil.meetings:' || l.staff_id, 0));
  select s.ends_at into v_end from app.meeting_slots(l.staff_id, m.id) s where s.starts_at = v_at;
  if v_end is null then raise exception 'That time is not available any more. Pick another one.' using errcode = '22023'; end if;
  if m.id is null then
    insert into zil.meetings (link_id, staff_id, starts_at, ends_at, phone, note, tz) values (l.id, l.staff_id, v_at, v_end, v_phone, nullif(left(btrim(coalesce(p ->> 'note', '')), 600), ''), v_tz) returning * into m;
  else
    update zil.meetings set starts_at = v_at, ends_at = v_end, phone = v_phone, note = nullif(left(btrim(coalesce(p ->> 'note', '')), 600), ''), tz = v_tz, sequence = sequence + 1, reminded_at = null where id = m.id returning * into m;
  end if;
  perform app.meeting_mail(m.id, 'confirmed', m.sequence::text);
  if l.lead_id is not null then perform app.activity_add('meeting.booked', 'lead', l.lead_id::text, 'They picked a call: ' || app.meeting_when(m.starts_at), '/staff/meetings?on=' || m.id, null, 'The person with the link'); end if;
  perform app.live_bump(array['meetings', 'leads']);
  return jsonb_build_object('ok', true);
exception when unique_violation then raise exception 'Somebody just took that time. Pick another one.' using errcode = '22023';
end $$;

create function app.meeting_cancel(p_token text, p_why text default null) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare m zil.meetings;
begin
  select x.* into m from zil.meetings x join zil.meeting_links l on l.id = x.link_id where l.token = p_token and x.status = 'booked' for update of x;
  if m.id is null then return jsonb_build_object('ok', true); end if;
  if m.starts_at <= now() then raise exception 'The time of this call has come. Reply to our email instead.' using errcode = '22023'; end if;
  update zil.meetings set status = 'cancelled', cancelled_by = 'visitor', why = nullif(left(btrim(coalesce(p_why, '')), 300), ''), sequence = sequence + 1 where id = m.id returning * into m;
  perform app.meeting_mail(m.id, 'cancelled', '1');
  update app.todo set done_at = now() where source = 'meeting:' || m.id and done_at is null;
  perform app.live_bump(array['meetings']);
  return jsonb_build_object('ok', true);
end $$;

-- ---- staff --------------------------------------------------------------------------------------------------------------------------------------
create function app.meetings_view(p_staff uuid) returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('minutes', app.meeting_setting('minutes', 30), 'notice_hours', app.meeting_setting('notice_hours', 4), 'days_ahead', app.meeting_setting('days_ahead', 21), 'today', app.today(),
    'hours', (select coalesce(jsonb_object_agg(dow, jsonb_build_object('from', to_char(from_t, 'HH24:MI'), 'to', to_char(to_t, 'HH24:MI'))), '{}'::jsonb) from zil.meeting_hours where staff_id = p_staff),
    'days_off', (select coalesce(jsonb_agg(day order by day), '[]'::jsonb) from zil.meeting_days_off where staff_id = p_staff and day >= app.today()),
    'available', (select count(*) from app.meeting_slots(p_staff)),
    'feed', (select token from zil.calendar_feeds where staff_id = p_staff),
    'calls', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'starts_at', m.starts_at, 'ends_at', m.ends_at, 'when', app.meeting_when(m.starts_at), 'state', case when m.status = 'cancelled' then 'cancelled' when m.ends_at <= now() then 'past' else 'booked' end, 'who', coalesce(nullif(l.name, ''), l.email), 'topic', l.topic, 'phone', case when m.staff_id = p_staff or app._phone_sees(p_staff) then m.phone else app.phone_hidden(m.phone) end, 'note', m.note, 'why', m.why,
        'by', m.cancelled_by, 'mine', m.staff_id = p_staff, 'with', s.name, 'left', not (s.active and s.suspended_at is null), 'url', coalesce('/staff/leads/' || l.lead_id, '/staff/print-shops/' || l.shop_id)) order by (m.status = 'booked' and m.ends_at > now()) desc, case when m.status = 'booked' and m.ends_at > now() then m.starts_at end, m.starts_at desc), '[]'::jsonb)
      from zil.meetings m join zil.meeting_links l on l.id = m.link_id join app.staff s on s.id = m.staff_id
     where m.starts_at > now() - interval '60 days' and (m.staff_id = p_staff or app.staff_role_in(array['admin']) or app.staff_role_in(array['sales']) and l.lead_id is not null and not (s.active and s.suspended_at is null)))) $$;

-- the call of one lead or print shop, for its page
create function app.meeting_of(p jsonb, p_staff uuid) returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('hours_set', exists (select 1 from zil.meeting_hours where staff_id = p_staff), 'link', (select jsonb_build_object('with', s.name, 'mine', l.staff_id = p_staff, 'sent_at', l.sent_at, 'ends', l.expires_at, 'open', l.expires_at > now(), 'call', (select jsonb_build_object('id', m.id, 'when', app.meeting_when(m.starts_at), 'state', case when m.status = 'cancelled' then 'cancelled' when m.ends_at <= now() then 'past' else 'booked' end) from zil.meetings m where m.link_id = l.id order by m.status = 'booked' desc, m.created_at desc limit 1))
    from zil.meeting_links l join app.staff s on s.id = l.staff_id
   where (l.lead_id = (p ->> 'lead_id')::uuid and (select app.lead_seen(x.owner_id) from app.lead x where x.id = l.lead_id) or l.shop_id = (p ->> 'shop_id')::uuid) order by l.created_at desc limit 1)) $$;

-- p: {do: hours | off | on | invite | cancel | take | feed_new | feed_off, ...}
create function app.meeting_act(p jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare d integer; f text; t text; n integer := 0; l zil.meeting_links; m zil.meetings; v_lead app.lead; s zil.print_shops; v_email text; v_name text; v_phone text; v_day date; me app.staff;
begin
  select * into me from app.staff where id = p_staff;
  if p ->> 'do' = 'hours' then
    for d in 1..7 loop
      f := btrim(coalesce(p ->> ('from_' || d), '')); t := btrim(coalesce(p ->> ('to_' || d), ''));
      if (f = '') <> (t = '') then raise exception 'Give both times of a day, or leave both empty.' using errcode = '22023'; end if;
      if f <> '' then
        if f !~ '^([01]?\d|2[0-3]):[0-5]\d$' or t !~ '^([01]?\d|2[0-3]):[0-5]\d$' then raise exception 'Give times like 09:30.' using errcode = '22023'; end if;
        if t::time - f::time < make_interval(mins => app.meeting_setting('minutes', 30)) then raise exception 'A day needs room for one call of % minutes: the end comes after the start.', app.meeting_setting('minutes', 30) using errcode = '22023'; end if;
      end if;
    end loop;
    delete from zil.meeting_hours where staff_id = p_staff;
    for d in 1..7 loop
      if btrim(coalesce(p ->> ('from_' || d), '')) <> '' then insert into zil.meeting_hours (staff_id, dow, from_t, to_t) values (p_staff, d, (p ->> ('from_' || d))::time, (p ->> ('to_' || d))::time); n := n + 1; end if;
    end loop;
    perform app.live_bump(array['meetings']);
    return jsonb_build_object('ok', true, 'message', case when n = 0 then 'Saved. Nobody can pick a time now. Calls that are booked stay.' else 'Saved. Calls that are booked stay as they are.' end);
  elsif p ->> 'do' in ('off', 'on') then
    begin v_day := (p ->> 'day')::date; exception when others then v_day := null; end;
    if v_day is null or v_day < app.today() then raise exception 'Pick a day from today on.' using errcode = '22023'; end if;
    if p ->> 'do' = 'on' then delete from zil.meeting_days_off where staff_id = p_staff and day = v_day;
      return jsonb_build_object('ok', true, 'message', 'That day is open again.'); end if;
    insert into zil.meeting_days_off (staff_id, day) values (p_staff, v_day) on conflict do nothing;
    select count(*) into n from zil.meetings x where x.staff_id = p_staff and x.status = 'booked' and (x.starts_at at time zone 'America/Toronto')::date = v_day;
    perform app.live_bump(array['meetings']);
    return jsonb_build_object('ok', true, 'message', case when n = 0 then 'Nobody can pick that day.' else 'Nobody else can pick that day. ' || n || case when n = 1 then ' call is' else ' calls are' end || ' booked on it: cancel below if you cannot make it.' end);
  elsif p ->> 'do' = 'feed_new' then
    insert into zil.calendar_feeds (staff_id, token) values (p_staff, encode(public.gen_random_bytes(32), 'hex')) on conflict (staff_id) do update set token = excluded.token, created_at = now(), read_at = null;
    insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'calendar_feed.new', p_staff::text, '{}');
    return jsonb_build_object('ok', true, 'message', 'Your calendar address is ready. An older one stopped working.');
  elsif p ->> 'do' = 'feed_off' then
    delete from zil.calendar_feeds where staff_id = p_staff;
    insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'calendar_feed.off', p_staff::text, '{}');
    return jsonb_build_object('ok', true, 'message', 'The address stopped working.');
  elsif p ->> 'do' = 'invite' then
    if nullif(p ->> 'lead_id', '') is not null then
      if not app.staff_role_in(array['admin', 'sales', 'support']) then raise exception 'Leads are for Sales, Support and Admin.' using errcode = '42501'; end if;
      select * into v_lead from app.lead where id = (p ->> 'lead_id')::uuid;
      if v_lead.id is null or not app.lead_seen(v_lead.owner_id) then raise exception 'That lead does not exist.' using errcode = '22023'; end if;
      v_email := lower(btrim(v_lead.email)); v_name := v_lead.name; v_phone := app.e164(v_lead.phone);
    else
      if not app.staff_role_in(array['admin', 'production']) then raise exception 'Print shops are for Production and Admin.' using errcode = '42501'; end if;
      select * into s from zil.print_shops where id = (p ->> 'shop_id')::uuid and status not in ('ended', 'declined');
      if s.id is null then raise exception 'That print shop does not exist.' using errcode = '22023'; end if;
      v_email := s.email; v_name := coalesce(nullif(s.contact_name, ''), s.name); v_phone := app.e164(s.phone);
    end if;
    if coalesce(v_email, '') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'There is no email address to send the link to. Add one first.' using errcode = '22023'; end if;
    if not exists (select 1 from app.meeting_slots(p_staff)) then raise exception 'You have no time available. Set your hours under Calls first.' using errcode = '22023'; end if;
    if length(btrim(coalesce(p ->> 'topic', ''))) not between 3 and 120 then raise exception 'Say in a few words what the call is about. They read it.' using errcode = '22023'; end if;
    select x.* into l from zil.meeting_links x where x.staff_id = p_staff and (x.lead_id = v_lead.id or x.shop_id = s.id) and x.expires_at > now()
      -- the link of a call that was held opens that call: another call needs a link of its own
      and not exists (select 1 from zil.meetings y where y.link_id = x.id and y.status = 'booked' and y.starts_at <= now()) order by x.created_at desc limit 1 for update;
    if exists (select 1 from zil.meetings y join zil.meeting_links z on z.id = y.link_id where (z.lead_id = v_lead.id or z.shop_id = s.id) and y.status = 'booked' and y.starts_at > now()) then raise exception 'A call with them is booked already.' using errcode = '22023'; end if;
    if l.sent_at > now() - interval '20 hours' then raise exception 'They got your link today. Give them a day.' using errcode = '22023'; end if;
    if l.id is null then
      insert into zil.meeting_links (token, staff_id, lead_id, shop_id, name, email, phone, topic, expires_at) values (encode(public.gen_random_bytes(24), 'hex'), p_staff, v_lead.id, s.id, left(v_name, 120), v_email, v_phone, btrim(p ->> 'topic'), now() + make_interval(days => app.meeting_setting('link_days', 14))) returning * into l;
    else
      update zil.meeting_links set sent_at = now(), email = v_email, topic = btrim(p ->> 'topic'), expires_at = now() + make_interval(days => app.meeting_setting('link_days', 14)) where id = l.id returning * into l;
    end if;
    perform app.email_enqueue('meeting_invite', l.email, jsonb_build_object('first_name', split_part(coalesce(l.name, ''), ' ', 1), 'with', split_part(me.name, ' ', 1), 'topic', l.topic, 'minutes', app.meeting_setting('minutes', 30), 'token', l.token, 'ends', to_char(l.expires_at at time zone 'America/Toronto', 'FMMonth FMDD')), 'transactional', 'meeting_invite:' || l.id || ':' || to_char(now(), 'YYYYMMDDHH24MI'));
    perform app.activity_add('meeting.invited', case when l.lead_id is null then 'print_shop' else 'lead' end, coalesce(l.lead_id, l.shop_id)::text, 'Sent a link to pick a call', coalesce('/staff/leads/' || l.lead_id, '/staff/print-shops/' || l.shop_id), p_staff);
    perform app.live_bump(array['meetings', 'leads', 'fulfilment']);
    return jsonb_build_object('ok', true, 'message', 'Sent. They pick a time from your hours, and you get an email.');
  end if;
  select x.* into m from zil.meetings x where x.id = (p ->> 'id')::uuid for update;
  select x.* into l from zil.meeting_links x where x.id = m.link_id;
  if m.id is null then raise exception 'That call does not exist.' using errcode = '22023'; end if;
  if m.status <> 'booked' or m.starts_at <= now() then raise exception 'That call is over or cancelled.' using errcode = '22023'; end if;
  if p ->> 'do' = 'cancel' then
    if m.staff_id <> p_staff and not app.staff_role_in(array['admin']) then raise exception 'That is the call of a colleague.' using errcode = '42501'; end if;
    if length(btrim(coalesce(p ->> 'why', ''))) < 5 then raise exception 'Say why in a few words. They read it.' using errcode = '22023'; end if;
    update zil.meetings set status = 'cancelled', cancelled_by = 'staff', why = left(btrim(p ->> 'why'), 300), sequence = sequence + 1 where id = m.id;
    perform app.meeting_mail(m.id, 'cancelled', '1');
    -- their link stays good for another time
    update zil.meeting_links set expires_at = greatest(expires_at, now() + interval '7 days') where id = l.id;
  elsif p ->> 'do' = 'take' then
    if m.staff_id = p_staff then raise exception 'It is your call already.' using errcode = '22023'; end if;
    if not (app.staff_role_in(array['admin']) or app.staff_role_in(array['sales']) and l.lead_id is not null and exists (select 1 from app.staff x where x.id = m.staff_id and not (x.active and x.suspended_at is null))) then raise exception 'That is the call of a colleague.' using errcode = '42501'; end if;
    if exists (select 1 from app.staff x where x.id = m.staff_id and x.active and x.suspended_at is null) then perform app.meeting_mail(m.id, 'taken', (m.sequence + 1)::text, split_part(me.name, ' ', 1)); end if;
    begin update zil.meetings set staff_id = p_staff, sequence = sequence + 1 where id = m.id;
    exception when unique_violation or sqlstate '22023' then raise exception 'You have a call at that time.' using errcode = '22023'; end;
    update zil.meeting_links set staff_id = p_staff where id = l.id;
    perform app.meeting_mail(m.id, 'confirmed', (m.sequence + 1)::text);
  else raise exception 'That action is not available.' using errcode = '22023'; end if;
  update app.todo set done_at = now() where source = 'meeting:' || m.id and done_at is null;
  perform app.live_bump(array['meetings', 'todos']);
  return jsonb_build_object('ok', true, 'message', case when p ->> 'do' = 'take' then 'It is your call now. They are told.' else 'Cancelled. They are told, and can pick another time.' end);
end $$;

-- each few minutes: the reminder of the day before, and a call whose person has left
create function app.meetings_tick() returns integer
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare m record; n integer := 0;
begin
  for m in select x.* from zil.meetings x where x.status = 'booked' and x.starts_at > now() and x.starts_at < now() + interval '24 hours' and x.reminded_at is null for update skip locked loop
    update zil.meetings set reminded_at = now() where id = m.id;
    -- booked for today or tomorrow a moment ago: the confirmation is the reminder
    if m.created_at < now() - interval '12 hours' and m.starts_at > now() + interval '1 hour' then perform app.meeting_mail(m.id, 'reminder', m.sequence::text); n := n + 1; end if;
  end loop;
  insert into app.todo (title, priority, source, kind, role, detail, url, object_id, due)
    select 'Take over a call: ' || coalesce(nullif(l.name, ''), l.email), 1, 'meeting:' || x.id, 'task', case when l.lead_id is null then 'production' else 'sales' end,
           app.meeting_when(x.starts_at) || '. ' || s.name || ' does not work here any more. Take the call, or ask an Admin to cancel it.', '/staff/meetings?on=' || x.id, x.id::text, (x.starts_at at time zone 'America/Toronto')::date
      from zil.meetings x join zil.meeting_links l on l.id = x.link_id join app.staff s on s.id = x.staff_id
     where x.status = 'booked' and x.starts_at > now() and not (s.active and s.suspended_at is null) and not exists (select 1 from app.todo t where t.source = 'meeting:' || x.id and (t.done_at is null or t.done_at > now() - interval '12 hours'));
  update app.todo t set done_at = now() where t.done_at is null and t.source like 'meeting:%' and not exists (select 1 from zil.meetings x join app.staff s on s.id = x.staff_id where t.source = 'meeting:' || x.id and x.status = 'booked' and x.starts_at > now() and not (s.active and s.suspended_at is null));
  return n;
end $$;

-- the first name for a calendar outside: never a number or an address that was typed as a name
create function app.calendar_name(p_name text) returns text
language sql immutable set search_path = pg_catalog, pg_temp as $$ select case when split_part(btrim(coalesce(p_name, '')), ' ', 1) ~ '^[^@0-9]+$' then split_part(btrim(p_name), ' ', 1) else 'a lead' end $$;

-- the private calendar of one staff member. First names and links only: what staff type about a person (the topic, the next step) can hold a number or an address, so it stays here.
create function app.calendar_feed(p_token text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare s app.staff;
begin
  select x.* into s from zil.calendar_feeds f join app.staff x on x.id = f.staff_id where f.token = p_token and x.active and x.suspended_at is null;
  if s.id is null then return null; end if;
  update zil.calendar_feeds set read_at = now() where staff_id = s.id and (read_at is null or read_at < now() - interval '1 hour');
  return jsonb_build_object('name', split_part(s.name, ' ', 1), 'events', coalesce((select jsonb_agg(e) from (
    select jsonb_build_object('uid', 'call-' || m.id || '@zillions.ink', 'sequence', m.sequence, 'start', m.starts_at, 'end', m.ends_at, 'title', 'Call ' || app.calendar_name(l.name), 'path', '/staff/meetings?on=' || m.id) as e
      from zil.meetings m join zil.meeting_links l on l.id = m.link_id where m.staff_id = s.id and m.status = 'booked' and m.starts_at > now() - interval '30 days'
    union all
    select jsonb_build_object('uid', 'lead-' || l.id, 'sequence', 0, 'day', l.next_on, 'title', 'Follow up: ' || app.calendar_name(l.name), 'path', '/staff/leads/' || l.id)
      from app.lead l where l.owner_id = s.id and l.status in ('new', 'contacted') and l.next_on between app.today() - 14 and app.today() + 365
    union all
    select jsonb_build_object('uid', 'job-' || d.what || '-' || j.id, 'sequence', 0, 'day', d.day, 'title', case d.what when 'print' then 'Print by: ' else 'Ship by: ' end || j.number || ', ' || j.quantity || ' pieces', 'about', coalesce((select name from zil.print_shops where id = j.shop_id), ''), 'path', '/staff/fulfilment/' || j.id)
      from zil.fulfilment_jobs j cross join lateral (values ('print', j.print_due), ('ship', j.ship_due)) d(what, day)
     where (s.owner or s.role in ('admin', 'production')) and j.status not in ('shipped', 'delivered', 'cancelled') and d.day between app.today() - 14 and app.today() + 365) x), '[]'::jsonb));
end $$;

-- ---- the event goes with its email -----------------------------------------------------------------------------------------------------------------
select pg_temp.patch_fn('app.outbox_due(integer)'::regprocedure, $o$'template', o.template, 'replyTo', o.reply_to)$o$, $n$'template', o.template, 'replyTo', o.reply_to, 'calendar', (select j.vars -> '_calendar' from zil.email_jobs j where j.outbox_id = o.id limit 1))$n$);
select pg_temp.patch_fn('app.notify_class(text)'::regprocedure, $o$or t like 'document\_%' then$o$, $n$or t like 'document\_%' or t like 'meeting\_%' then$n$);

-- a person whose account is removed: a booked call is cancelled first, by a person; then nothing of their calls stays. A new sign-in email takes them along.
select pg_temp.patch_fn('app.customer_remove_waits(uuid)'::regprocedure, $o$    union all select 4,$o$, $n$    union all select 4, 'A call is booked for ' || app.meeting_when(m.starts_at) from zil.meetings m join zil.meeting_links k on k.id = m.link_id left join app.lead l on l.id = k.lead_id
      where m.status = 'booked' and m.ends_at > now() and k.shop_id is null and (l.customer_id = p_customer or k.email in (select lower(c.email) from zil.customers c where c.id = p_customer union all select e.email from zil.customer_emails e where e.customer_id = p_customer))
    union all select 4,$n$);
select pg_temp.patch_fn('app.customer_remove(jsonb, uuid)'::regprocedure, $o$  delete from zil.lead_notes where lead_id = any (v_leads);$o$, $n$  delete from zil.meeting_links where shop_id is null and (lead_id = any (v_leads) or email = any (v_mails));
  delete from zil.lead_notes where lead_id = any (v_leads);$n$);
select pg_temp.patch_fn('app.customer_mail_move(text, text, uuid)'::regprocedure, $o$  delete from zil.sign_in_tokens where email = p_from;$o$, $n$  update zil.meeting_links set email = lower(p_to) where email = p_from and shop_id is null;
  delete from zil.sign_in_tokens where email = p_from;$n$);

select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    when 'staff_read:whoami' then$o$, $n$    when 'staff_read:meetings' then return app.meetings_view(p_staff);
    when 'staff_read:meeting_of' then return app.meeting_of(p, p_staff);
    when 'staff_do:meeting_act' then return app.meeting_act(p, p_staff);
    when 'staff_read:whoami' then$n$);

do $$ declare f text; begin
  foreach f in array array['meeting_no_overlap()', 'meeting_setting(text, integer)', 'meeting_slots(uuid, uuid)', 'meeting_when(timestamptz, text)', 'meeting_mail(uuid, text, text, text)', 'meeting_page(text)', 'meeting_book(text, jsonb)', 'meeting_cancel(text, text)',
    'meetings_view(uuid)', 'meeting_of(jsonb, uuid)', 'meeting_act(jsonb, uuid)', 'meetings_tick()', 'calendar_name(text)', 'calendar_feed(text)'] loop
    execute 'revoke all on function app.' || f || ' from public, anon, authenticated, service_role';
  end loop;
  foreach f in array array['meeting_page(text)', 'meeting_book(text, jsonb)', 'meeting_cancel(text, text)', 'meetings_tick()', 'calendar_feed(text)'] loop execute 'grant execute on function app.' || f || ' to service_role'; end loop;
end $$;
update app.schema_marker set version = 248, applied_at = now();
