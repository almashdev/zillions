-- 0237 Nobody who waits is left alone, and no customer stays in a mail filter (REQ-157).
--   * emails that were set aside stand on a page with the reason, and "This is a customer" passes one on as if it had just come in (kit sql/mail-aside)
--   * who left only a phone number, in a form or in the chat, is one To do "Call them" with what to say: today, and after 1, 2 and 4 days
--     when nobody picked up. Four tries in all
--   * Sales, Support and Admin see everybody who waits in one list, read the email each of them would get, and send it with one press. Each
--     person gets at most one such email in seven days, by day only, never one who said no
-- Nothing is sent by itself here.
-- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzz_nobody_waits.sql
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- ---- emails set aside ------------------------------------------------------------------------------------------------------------------------
select pg_temp.patch_fn('app._mail_row(app.inbound_mail)'::regprocedure, $o$'status', m.status,$o$, $n$'status', m.status, 'why', m.why,$n$);
select pg_temp.patch_fn('app.inbound_mail_list(text, timestamptz)'::regprocedure, $o$where status = p_status and$o$, $n$where (status = p_status or p_status = 'aside' and status in ('set aside', 'system')) and$n$);
-- "too many in a day" stops two machines that answer each other, never a person who read the email. And who was passed on once is known
select pg_temp.patch_fn('app._mail_desk(text, jsonb)'::regprocedure, 'if v_today >= 20 then', $n$if v_today >= 20 and p ->> 'by_person' is distinct from 'yes' then$n$);
select pg_temp.patch_fn('app._mail_desk(text, jsonb)'::regprocedure, $o$(not m.known or v_why in ('automatic', 'code', 'bank')) then$o$,
  $n$(v_why in ('automatic', 'code', 'bank') or not m.known and not exists (select 1 from app.inbound_mail z where z.from_address = m.from_address and z.how = 'by a person' and z.lead_id is not null)) then$n$);
create function app.inbound_mail_customer(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare m app.inbound_mail; v_lead uuid; v_words text;
begin
  if not app._inbox_sees_aside(p_staff) then raise exception 'Support and Admins look after the emails that were set aside.' using errcode = '42501'; end if;
  select * into m from app.inbound_mail where id = (p ->> 'id')::uuid for update;
  if not found then raise exception 'There is no such email.' using errcode = 'P0002'; end if;
  if m.lead_id is not null or m.status not in ('set aside', 'system') then raise exception 'That email is with the team already.' using errcode = '22023'; end if;
  if m.why in ('code', 'bank') then raise exception 'Nobody can be answered at that address.' using errcode = '22023'; end if;
  v_words := coalesce(m.words, nullif(btrim(p ->> 'words'), ''));
  -- an email from before its words were kept: the server cuts the quoted rest and asks again (kit passMailOn)
  if v_words is null and btrim(m.body) <> '' then return jsonb_build_object('ok', false, 'cut', m.body); end if;
  update app.inbound_mail set status = 'filed', why = null, automated = false, how = 'by a person', filed_by = p_staff, filed_at = now(), created_at = now(),
         person = (select case when count(distinct x.person) = 1 then min(x.person) end from app._mail_people(m.from_address) x where x.person not like 'quoted:%') where id = m.id;
  perform app._mail_desk(m.message_id, jsonb_build_object('body', m.body, 'words', v_words, 'by_person', 'yes'));
  select lead_id into v_lead from app.inbound_mail where id = m.id;
  if v_lead is null then raise exception 'That did not work. Try again.' using errcode = 'P0001'; end if;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'mail.customer', m.id::text, jsonb_build_object('lead', v_lead, 'why', m.why));
  perform app._inbox_wait_of(array['lead:' || v_lead]);
  return jsonb_build_object('ok', true, 'lead', v_lead);
end $$;
create function app.mail_aside(p jsonb, p_staff uuid) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
begin
  if not app._inbox_sees_aside(p_staff) then raise exception 'Support and Admins look after the emails that were set aside.' using errcode = '42501'; end if;
  return app.inbound_mail_list('aside', nullif(p ->> 'before', '')::timestamptz) -> 'rows';
end $$;

-- ---- only a phone number ---------------------------------------------------------------------------------------------------------------------
-- what to say, from the scripts of the call helper
create function app._call_words(p_kind text) returns text language sql stable security definer set search_path = app, pg_temp as $$
  select left('What to say: ' || (select string_agg(t.x, ' ' order by t.n) from jsonb_array_elements_text(s.body -> 'steps') with ordinality t(x, n)), 900) from app.call_script s
   where s.kind = 'situation' and (s.brand_id = 'zillions' or s.brand_id is null) and s.body -> 'for' ? p_kind order by (s.body ->> 'sort')::integer limit 1 $$;
create function app._only_phone(l app.lead) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select nullif(btrim(l.phone), '') is not null and (nullif(btrim(l.email), '') is null or not app.email_may_send(l.email, 'transactional')) $$;
-- the first day this looks at: who wrote longer ago was called already, or is past calling
do $$ begin execute format('create function app._calls_from() returns timestamptz language sql stable set search_path = pg_catalog, pg_temp as %L', format('select %L::timestamptz', now() - interval '2 days')); end $$;
-- a visitor who left a number in the chat and went away without an answer: a lead like any other
create function app._chat_phone_leads(p_now timestamptz) returns integer language plpgsql security definer set search_path = app, pg_temp as $$
declare c record; v uuid; n integer := 0;
begin
  for c in select x.id, x.number, x.name, app.e164(x.phone) as phone, x.page, m.body from app.chat_conversation x
      cross join lateral (select y.body, y.at from app.chat_message y where y.conversation_id = x.id and y.sender = 'visitor' order by y.id desc limit 1) m
     where x.email is null and x.customer_id is null and x.lead_ref is null and app.e164(x.phone) is not null and x.created_at > greatest(p_now - interval '7 days', app._calls_from()) and coalesce(x.visitor_seen_at, x.last_message_at) < p_now - interval '30 minutes'
       and x.closed_reason is distinct from 'staff' and not exists (select 1 from app.chat_message y where y.conversation_id = x.id and y.sender = 'staff' and y.at >= m.at) for update of x skip locked loop
    select l.id into v from app.lead l where l.phone = c.phone and l.status in ('new', 'contacted') and l.created_at > p_now - interval '30 days' order by l.created_at desc limit 1;
    if v is null then
      insert into app.lead (name, phone, message, source, kind, brand_id, path) values (c.name, c.phone, left(c.body, 4000), 'chat', 'contact', 'zillions', left(c.page, 300)) returning id into v;
      perform app.lead_say(v, null, 'They left this number in the chat LC-' || c.number || ' and no email address.');
      perform app.activity_add('created', 'lead', v::text, 'A number left in the chat', '/staff/leads/' || v);
      n := n + 1;
    else
      -- we know this number: the question goes to that lead, and lead_follow makes the To do for it
      perform app.lead_say(v, null, 'They wrote in the chat LC-' || c.number || ' and left no email address: ' || c.body);
      update app.lead set follow_up_at = p_now, updated_at = now() where id = v;
    end if;
    update app.chat_conversation set lead_ref = v::text where id = c.id;
  end loop;
  return n;
end $$;
-- the tries so far: each saved call that reached nobody, and each of these To dos, also one that was pressed Done without a saved call. Then again
-- after about 1, 2 and 4 days, or on the day the team chose with the last call
create function app.lead_call_steps(p_now timestamptz default now()) returns integer language plpgsql security definer set search_path = app, pg_temp as $$
declare l record; n integer := 0;
begin
  n := app._chat_phone_leads(p_now);
  if extract(hour from p_now at time zone 'America/Toronto') not between 9 and 19 then return n; end if;
  for l in select x.id, x.name, x.phone, x.kind, x.owner_id, t.tries from app.lead x
      cross join lateral (select count(*)::integer as calls, max(c.at) as at, bool_or(c.note ~ '^Call: (spoke with them|wrong number)') as over from zil.lead_notes c where c.lead_id = x.id and c.note like 'Call: %' and c.at >= x.created_at) c
      cross join lateral (select coalesce(max(coalesce(substring(d.title from ', try ([2-4]) of 4$')::integer, 1)), 0) as n, max(greatest(d.created_at, d.done_at)) as at, max(d.created_at) as made_at from app.todo d where d.source = 'lead:' || x.id and d.title like 'Call them: %') d
      cross join lateral (select greatest(c.calls, d.n) as tries, d.made_at > coalesce(c.at, '-infinity') as unsaved, case when d.made_at > coalesce(c.at, '-infinity') then d.at else c.at end as last_at) t
     where x.status in ('new', 'contacted') and x.kind in ('quote', 'contact', 'partner') and x.created_at > greatest(p_now - interval '30 days', app._calls_from()) and x.no_answer_at is null and app._only_phone(x) and c.over is not true and t.tries < 4
       -- contact without a saved call was a text: they were answered
       and (c.calls > 0 or x.status = 'new')
       -- the first To do of an unfinished form has its own time
       and not (t.tries = 0 and x.follow_up_at is not null)
       and coalesce(case when t.unsaved is not true then (x.next_on + time '09:00') at time zone 'America/Toronto' end, case t.tries when 0 then x.created_at + interval '10 minutes' when 1 then t.last_at + interval '20 hours' when 2 then t.last_at + interval '44 hours' else t.last_at + interval '92 hours' end) <= p_now
       and not exists (select 1 from app.todo o where o.source = 'lead:' || x.id and o.done_at is null) order by x.created_at limit 50 loop
    insert into app.todo (title, detail, kind, role, assignee_staff_id, url, source, object_id, priority, due, created_at)
    values (left('Call them: ' || coalesce(l.name, 'no name') || case when l.tries > 0 then ', try ' || l.tries + 1 || ' of 4' else '' end, 160), 'Nobody can email them: they left only a phone number. ' || coalesce(app._call_words(l.kind), '') || ' Then save how the call went.', 'lead', 'sales',
      (select s.id from app.staff s where s.id = l.owner_id and s.active and s.suspended_at is null), '/staff/leads/' || l.id, 'lead:' || l.id, l.id::text, 1, (p_now at time zone 'America/Toronto')::date, p_now);
    n := n + 1;
  end loop;
  if n > 0 then perform app.live_bump(array['todos', 'leads']); end if;
  return n;
end $$;
revoke all on function app.lead_call_steps(timestamptz) from public, anon, authenticated;
grant execute on function app.lead_call_steps(timestamptz) to service_role;

-- ---- everybody who waits, one press ------------------------------------------------------------------------------------------------------------
create table app.follow_up_sent (
  id         bigint generated always as identity primary key,
  email      text not null,
  kind       text not null check (kind in ('waiting', 'quote_over', 'quote_open', 'not_reached')),
  ref        text not null,
  staff_id   uuid references app.staff (id) on delete set null,
  sent_at    timestamptz not null default now()
);
create index follow_up_sent_email on app.follow_up_sent (email, sent_at desc);
create index follow_up_sent_staff on app.follow_up_sent (staff_id);
alter table app.follow_up_sent enable row level security;
revoke all on app.follow_up_sent from public, anon, authenticated, service_role;

-- every conversation that belongs to one of these: the walk of _inbox_thread, for one or for many
create function app._inbox_around(p_convs text[]) returns text[] language plpgsql stable set search_path = app, pg_temp set jit = off as $$
declare v_all text[] := p_convs; v_new text[] := p_convs;
begin
  for i in 1..8 loop
    select array_agg(distinct n) into v_new from app._inbox_near(v_new) n where n <> all (v_all);
    exit when v_new is null;
    v_all := v_all || v_new;
  end loop;
  return v_all;
end $$;
select pg_temp.patch_fn('app._inbox_thread(text)'::regprocedure, $o$declare v_all text[] := array[p_conv]; v_new text[] := v_all;
begin
  for i in 1..8 loop
    select array_agg(distinct n) into v_new from app._inbox_near(v_new) n where n <> all (v_all);
    exit when v_new is null;
    v_all := v_all || v_new;
  end loop;$o$, $n$declare v_all text[] := app._inbox_around(array[p_conv]);
begin$n$);
-- one row a person, in the group that fits best. skip: why no email goes to them, in words. The newest 200, who had a follow-up this week last, and
-- who was chosen (p_refs); others: how many more there are. Who waits is read from inbox_wait first, so that the other conversations stay unread
create function app._follow_up_rows(p_staff uuid, p_refs text[] default '{}') returns table (kind text, ref text, lead_id uuid, email text, phone text, name text, since timestamptz, about text, number text, token text, url text, skip text, others integer)
language plpgsql stable security definer set search_path = app, pg_temp set jit = off as $$
declare v_all app.inbox_at[]; v_keys text[]; v_more integer;
begin
  with k as (select i.key, max(i.in_at) as at from app.inbox_wait i where app._inbox_sees(p_staff, case when app._inbox_is_person(i.key) then i.key end, nullif(i.lead, ''))
      group by i.key having max(i.in_at) > coalesce(max(i.out_at), '-infinity') and max(i.in_at) < now() - interval '1 hour'),
    o as (select k.key, row_number() over (order by k.key in (select s.ref from app.follow_up_sent s where s.kind = 'waiting' and s.sent_at > now() - interval '7 days'), k.at desc) as pos from k)
  select array_agg(o.key) filter (where o.pos <= 200 or o.key = any (p_refs)), count(*) filter (where o.pos > 200 and o.key <> all (p_refs)) into v_keys, v_more from o;
  if v_keys is not null then select array_agg(a) into v_all from app._inbox_all(app._inbox_around(v_keys)) a where a.key = any (v_keys); end if;
  return query
  with w as (
    select 1 as n, 'waiting' as kind, t.key as ref, case when t.lead ~ '^[0-9a-f-]{36}$' then t.lead::uuid end as lead_id, lower(coalesce(app._inbox_card(t.key) ->> 'email', t.email)) as email, coalesce(app._inbox_card(t.key) ->> 'phone', t.phone) as phone,
        coalesce(app._inbox_card(t.key) ->> 'label', t.name) as name, t.since, left(regexp_replace(t.words, '\s+', ' ', 'g'), 160) as about, null::text as number, null::text as token, '/staff/inbox?c=' || t.key as url
      from app._inbox_threads(p_staff, v_all) t where t.waits and not t.aside and t.since < now() - interval '1 hour'
    union all
    select case q.status when 'expired' then 2 else 3 end, case q.status when 'expired' then 'quote_over' else 'quote_open' end, q.id::text, q.lead_id, lower(q.email), q.phone, q.customer_name, case q.status when 'expired' then q.decided_at else q.sent_at end,
        (select string_agg((x ->> 'quantity') || ' x ' || (x ->> 'description'), ', ') from jsonb_array_elements(q.lines) x), q.number, q.token, '/staff/quotes/' || q.id
      from zil.quotes q left join app.lead l on l.id = q.lead_id
     where (q.status = 'expired' and q.decided_at between now() - interval '30 days' and now() - interval '2 days' or q.status = 'sent' and q.sent_at < now() - interval '2 days' and q.expires_at > now() and q.untold_from_cents is null and coalesce(q.reminded_at, '-infinity') < now() - interval '2 days')
       and q.order_id is null and (l.id is null or l.status in ('new', 'contacted') and app.lead_seen(l.owner_id)) and not exists (select 1 from zil.quotes y where lower(y.email) = lower(q.email) and y.created_at > q.created_at)
    union all
    select 4, 'not_reached', l.id::text, l.id, lower(l.email), l.phone, l.name, c.at, coalesce(nullif(left(regexp_replace(l.message, '\s+', ' ', 'g'), 160), ''), 'Their request'), null, null, '/staff/leads/' || l.id
      from app.lead l cross join lateral (select y.at, y.note from zil.lead_notes y where y.lead_id = l.id and y.note like 'Call: %' order by y.at desc limit 1) c
     where l.status in ('new', 'contacted') and l.kind in ('quote', 'contact', 'partner') and l.source <> 'unfinished_form' and l.last_contact_at > now() - interval '30 days' and c.note ~ '^Call: (left a voicemail|no answer)' and c.at between now() - interval '30 days' and now() - interval '1 day' and app.lead_seen(l.owner_id)
       and not exists (select 1 from app.lead_email_sent e where e.lead_id = l.id::text and e.sent_at > c.at) and not exists (select 1 from zil.quotes q where q.lead_id = l.id and q.sent_at > c.at)),
  one as (select distinct on (coalesce(w.email, w.phone, w.ref)) w.* from w order by coalesce(w.email, w.phone, w.ref), w.n, w.since desc),
  page as (select x.* from (select one.*, f.at as had_at, row_number() over (order by f.at is not null, one.since desc) as pos, v_more + greatest(count(*) over () - 200, 0)::integer as others
      from one left join (select s.email, max(s.sent_at) as at from app.follow_up_sent s where s.sent_at > now() - interval '7 days' group by 1) f on f.email = one.email) x where x.pos <= 200 or x.ref = any (p_refs))
  select o.kind, o.ref, o.lead_id, o.email, o.phone, o.name, o.since, o.about, o.number, o.token, o.url,
      case when o.email is null then 'They left no email address. Call them.'
           when not app.email_may_send(o.email, 'transactional') then 'Email to this address does not arrive. Call them.'
           when app.person_only(o.email) then 'Only a person writes to this customer. Write them yourself.'
           when app._agent_opted_out(o.email) then 'They asked for no more emails.'
           when not app.notify_allows('customer_follow_up', o.email, 'email') then 'They switched these emails off.'
           when o.had_at is not null then 'Got a follow-up on ' || to_char(o.had_at at time zone 'America/Toronto', 'FMMonth FMDD') || '.'
           when e.at is not null then 'Somebody of us wrote to them on ' || to_char(e.at at time zone 'America/Toronto', 'FMMonth FMDD') || '.'
           when h.who is not null then 'Held for ' || h.who || ' until ' || app._clock(h.until)
           when a.who is not null then a.who || ' is answering them now.' end, o.others
    from page o
    left join lateral (select split_part(s.name, ' ', 1) as who, y.offered_until as until from app.lead y join app.staff s on s.id = y.offered_to
      where y.id = o.lead_id and y.owner_id is null and y.offered_until > now() and y.offered_to <> p_staff and current_setting('app.staff_role', true) = 'sales') h on true
    left join lateral (select max(x.sent_at) as at from app.lead_email_sent x join app.lead y on y.id::text = x.lead_id where lower(y.email) = o.email and x.sent_at > now() - interval '2 days' and o.kind <> 'waiting') e on true
    left join lateral (select split_part(s.name, ' ', 1) as who from app.lead y join app.staff s on s.id = y.answering_by where y.id = o.lead_id and y.answering_by <> p_staff and y.answering_at > now() - make_interval(mins => app.lead_opt('answering_minutes'))) a on true
   order by o.n, o.since desc;
end $$;
create function app._follow_up_vars(p_kind text, p_name text, p_number text, p_token text, p_about text, p_staff uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_strip_nulls(jsonb_build_object('kind', p_kind, 'first_name', nullif(split_part(coalesce(case when p_name not like '%@%' then p_name end, ''), ' ', 1), ''), 'quote_number', p_number, 'quote_token', p_token, 'about', case when p_kind like 'quote%' then p_about end,
    'signer', (select split_part(s.name, ' ', 1) from app.staff s where s.id = p_staff))) $$;
-- these emails go out by day, as people write them
create function app._follow_up_day(p_now timestamptz) returns boolean language sql stable set search_path = pg_catalog, pg_temp as $$ select extract(hour from p_now at time zone 'America/Toronto') between 8 and 19 $$;
create function app.follow_ups(p jsonb, p_staff uuid) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
begin
  if current_setting('app.staff_role', true) not in ('admin', 'sales', 'support') or app._agent_is(p_staff) then raise exception 'Follow-ups are for Sales, Support and Admins.' using errcode = '42501'; end if;
  return (with r as materialized (select * from app._follow_up_rows(p_staff))
    select jsonb_build_object('day', app._follow_up_day(now()), 'more', coalesce(max(r.others), 0), 'rows', coalesce(jsonb_agg(jsonb_build_object('kind', r.kind, 'ref', r.ref, 'name', coalesce(nullif(btrim(r.name), ''), r.email, 'No name'), 'email', r.email, 'since', r.since, 'about', r.about,
      'number', r.number, 'url', r.url, 'skip', r.skip, 'vars', app._follow_up_vars(r.kind, r.name, r.number, r.token, r.about, p_staff)) order by r.skip is not null, r.since desc), '[]')) from r);
end $$;
-- p: kind, refs (who stood in the preview, at most 50). Who got an answer since is left out, and so is who got a follow-up by another press
create function app.follow_ups_send(p jsonb, p_staff uuid, p_now timestamptz default now()) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare r record; v_refs text[] := array(select distinct btrim(x) from unnest(string_to_array(coalesce(p ->> 'refs', ''), ' ')) x where btrim(x) <> ''); n integer := 0;
begin
  if current_setting('app.staff_role', true) not in ('admin', 'sales', 'support') or app._agent_is(p_staff) then raise exception 'Follow-ups are for Sales, Support and Admins.' using errcode = '42501'; end if;
  if cardinality(v_refs) = 0 then raise exception 'Choose who gets the email first.' using errcode = '22023'; end if;
  if cardinality(v_refs) > 50 then raise exception 'At most 50 people at a time.' using errcode = '22023'; end if;
  if not app._follow_up_day(p_now) then raise exception 'These emails go out between 8 in the morning and 8 in the evening, Toronto time.' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended('app.follow_ups', 0));
  for r in select * from app._follow_up_rows(p_staff, v_refs) x where x.kind = p ->> 'kind' and x.ref = any (v_refs) and x.skip is null loop
    continue when app.email_enqueue('customer_follow_up', r.email, app._follow_up_vars(r.kind, r.name, r.number, r.token, r.about, p_staff), 'transactional', 'follow_up:' || md5(r.email) || ':' || (now() at time zone 'America/Toronto')::date) is null;
    insert into app.follow_up_sent (email, kind, ref, staff_id) values (r.email, r.kind, r.ref, p_staff);
    -- this is the reminder of that quote: quotes_tick sends no second one
    if r.kind = 'quote_open' then update zil.quotes set reminded_at = now() where id = r.ref::uuid; end if;
    if r.lead_id is not null then
      perform app.lead_say(r.lead_id, p_staff, case r.kind when 'waiting' then 'Follow-up by email: we have your message and a person answers.' when 'quote_over' then 'Follow-up by email: the quote is over, do you still want it?' when 'quote_open' then 'Follow-up by email: is there a question about the quote?' else 'Follow-up by email: we tried to call.' end);
    end if;
    n := n + 1;
  end loop;
  if n = 0 then raise exception 'Nobody of them waits any more, or they had a follow-up already. Nothing was sent.' using errcode = '22023'; end if;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'follow_ups.sent', p ->> 'kind', jsonb_build_object('sent', n, 'asked', cardinality(v_refs)));
  perform app.activity_add('emailed', 'lead', null, n || case when n = 1 then ' follow-up was sent' else ' follow-ups were sent' end, '/staff/follow-ups', p_staff);
  perform app.live_bump(array['leads', 'activity', 'messages']);
  return jsonb_build_object('ok', true, 'sent', n, 'message', 'Sent to ' || n || case when n = 1 then ' person.' else ' people.' end || case when n < cardinality(v_refs) then ' ' || cardinality(v_refs) - n || ' left out: answered or written to since.' else '' end);
end $$;
select pg_temp.patch_fn('app.notify_class(text)'::regprocedure, $o$when t like 'customer_quote\_%' then 'quotes'$o$, $n$when t like 'customer_quote\_%' or t = 'customer_follow_up' then 'quotes'$n$);
-- the agent that follows up counts this one too, so four messages stay four
select pg_temp.patch_fn('app._agent_follow_site(text, timestamptz)'::regprocedure, $o$o.template = 'customer_quote_reminder'$o$, $n$o.template in ('customer_quote_reminder', 'customer_follow_up')$n$);

select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    when 'staff_read:lead_dashboard' then$o$, $n$    when 'staff_read:mail_aside' then return app.mail_aside(p, p_staff);
    when 'staff_do:mail_customer' then return app.inbound_mail_customer(p, p_staff);
    when 'staff_read:follow_ups' then return app.follow_ups(p, p_staff);
    when 'staff_do:follow_ups_send' then return app.follow_ups_send(p, p_staff);
    when 'staff_read:lead_dashboard' then$n$);

do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'app'::regnamespace and p.proname in ('inbound_mail_customer', 'mail_aside', '_call_words', '_only_phone', '_chat_phone_leads', '_calls_from', '_inbox_around', '_follow_up_rows', '_follow_up_vars', '_follow_up_day', 'follow_ups', 'follow_ups_send') loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;
update app.schema_marker set version = 237, applied_at = now();
