-- 0179 Refunds of problem reports never pass what was paid, a timed job that stopped is started again and reported, and a chat that waits
-- for a person never stays silent (REQ-035, platform REQ-135). docs/changes/2026-12-26-0179_nothing_silent.md
-- Tests: db/tests/21_qc_claims.sql, db/tests/99_zzzzzzzzzzzz_nothing_silent.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- 1. what may still be promised on a problem report: refunds approved for the order's other reports and not sent yet are taken
create function app.claim_left(o zil.orders) returns bigint
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select greatest(o.paid_cents - o.refunded_cents - app.order_credit(o) - coalesce((select sum(c.refund_cents) from zil.order_claims c where c.order_id = o.id and c.status = 'refund_pending'), 0), 0)::bigint $$;
revoke execute on function app.claim_left(zil.orders) from public, anon, authenticated, service_role;
-- the order first, so two people who approve at the same moment wait for each other
select pg_temp.patch_fn('app.claim_act(jsonb, uuid)'::regprocedure, $o$  select * into c from zil.order_claims where id = (p ->> 'id')::uuid for update;$o$,
  $n$  perform 1 from zil.orders x where x.id = (select k.order_id from zil.order_claims k where k.id = (p ->> 'id')::uuid) for update;
  select * into c from zil.order_claims where id = (p ->> 'id')::uuid for update;$n$);
select pg_temp.patch_fn('app.claim_act(jsonb, uuid)'::regprocedure, 'v_amount > o.paid_cents - o.refunded_cents - app.order_credit(o) then', 'v_amount > app.claim_left(o) then');
select pg_temp.patch_fn('app.claim_act(jsonb, uuid)'::regprocedure, 'app.money(o.paid_cents - o.refunded_cents - app.order_credit(o))', 'app.money(app.claim_left(o))');
select pg_temp.patch_fn('app.claim_json(zil.order_claims)'::regprocedure, 'o.paid_cents - o.refunded_cents,', 'app.claim_left(o),');

-- one refund closes the reports it pays for: the one of exactly that amount first, then the oldest that still fit in it
create or replace function app.claim_refund_follow() returns trigger
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_left bigint := (new.refunded_cents - new.credited_cents) - (coalesce(old.refunded_cents, 0) - coalesce(old.credited_cents, 0)); v_all bigint := v_left; c record;
begin
  if v_left > 0 then
    for c in select k.id, k.refund_cents from zil.order_claims k where k.order_id = new.id and k.status = 'refund_pending' order by k.refund_cents = v_all desc, k.decided_at, k.id loop
      continue when c.refund_cents > v_left;
      v_left := v_left - c.refund_cents;
      update zil.order_claims set status = 'resolved', updated_at = now() where id = c.id;
      update app.todo set done_at = now() where source = 'claim_refund:' || c.id and done_at is null;
    end loop;
  end if;
  return new;
end $$;

-- 2. every timed job is watched: one that has not run in its time is started again, and one that stays away is reported to staff
/** p: [{name, minutes}], minutes being the longest a job may stay away. Every run is in app.heal_tick_run, good or bad; a failed run is reported by job_ran.
 *  After the whole server was away every job is late at once: the first look only starts them, and what the next look still misses goes out in one email. */
create function app.jobs_watch(p jsonb, p_now timestamptz default now()) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare j record; v_again text[] := '{}'; v_told text[] := '{}'; v_text text := '';
  v_looked boolean := exists (select 1 from app.heal_tick_run r where r.job = 'jobs_watch' and r.at > p_now - interval '1 hour');
begin
  for j in select x.name, x.minutes, coalesce(r.at, (select applied_at from app.schema_marker)) as at from jsonb_to_recordset(p) x(name text, minutes integer) left join app.heal_tick_run r on r.job = x.name
           where x.name is not null and x.minutes > 0 loop
    continue when j.at > p_now - make_interval(mins => j.minutes);
    insert into app.heal_rerun (job) values (j.name) on conflict (job) do nothing;
    v_again := v_again || j.name;
    if v_looked and j.at < p_now - make_interval(mins => 2 * j.minutes) then
      v_told := v_told || j.name;
      v_text := v_text || case when v_text = '' then 'Not run since: ' else '; ' end || j.name || ' ' || to_char(j.at at time zone 'America/Toronto', 'FMMon FMDD HH24:MI');
    end if;
  end loop;
  if v_text <> '' and not exists (select 1 from zil.job_runs x where x.name = 'jobs_stopped' and x.error = left(v_text, 200)) then perform app.job_ran('jobs_stopped', false, 0, v_text); end if;
  return jsonb_build_object('again', to_jsonb(v_again), 'told', to_jsonb(v_told));
end $$;
revoke execute on function app.jobs_watch(jsonb, timestamptz) from public, anon, authenticated;
grant execute on function app.jobs_watch(jsonb, timestamptz) to service_role;

-- 3. a chat that waits for a person: after two hours one honest line to the visitor, in the chat and by email when they left one, and an urgent To do with an alert for every Admin
alter table app.reply_event add column held_at timestamptz;
-- locks-ok: reply_event holds one row for each chat or inbox thread (a few hundred), and only the unanswered ones are written
update app.reply_event set held_at = now() where replied_at is null;   -- nobody who wrote before this gets a late line
select pg_temp.patch_fn('app.reply_in(jsonb)'::regprocedure, 'alerted = false', 'alerted = false, held_at = null');
-- an answer from a person ends the To do that asked for it
select pg_temp.patch_fn('app.reply_out(jsonb)'::regprocedure, $o$and replied_at is null;$o$, $n$and replied_at is null;
  if p ->> 'by' = 'person' then update app.todo set done_at = now() where source = 'reply_unanswered:' || (p ->> 'channel') || ':' || left(p ->> 'ref', 120) and done_at is null; end if;$n$);
update zil.settings set value = value || '{"hold_minutes": 120}'::jsonb where key = 'notify' and not value ? 'hold_minutes';
create function app.chat_hold(p_now timestamptz default now()) returns integer
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare r record; n integer := 0; v_hour integer := extract(hour from p_now at time zone 'America/Toronto');
  v_say constant text := 'We still have your question, and a person on our team will answer it. You do not need to ask again.';
begin
  if v_hour not between 8 and 20 then return 0; end if;   -- nobody is written to at night
  for r in select e.id as event, e.received_at, c.* from app.reply_event e join app.chat_conversation c on c.id::text = e.ref
            where e.channel = 'chat' and e.replied_at is null and e.held_at is null and not (c.status = 'closed' and c.closed_reason is not distinct from 'staff')
              -- "Perfect, thank you" after an answer is no question: only a chat that asked for a person, one nobody answered yet, or a question
              and (c.status = 'waiting' or not exists (select 1 from app.chat_message m where m.conversation_id = c.id and m.sender = 'staff')
                or (select m.body from app.chat_message m where m.conversation_id = c.id and m.sender = 'visitor' order by m.id desc limit 1) ~* '\?|^\s*(can|could|do|does|did|is|are|when|how|what|where|which|who|why|will|would|please|i need)\M')
              and e.received_at < p_now - make_interval(mins => coalesce((app.setting('notify') ->> 'hold_minutes')::integer, 120)) order by e.received_at limit 50 loop
    update app.reply_event set held_at = p_now where id = r.event;
    insert into app.chat_message (conversation_id, sender, body, meta) values (r.id, 'ai', v_say, '{"waiting": true}');
    if r.email is not null and coalesce(r.visitor_seen_at, r.created_at) < p_now - interval '2 minutes' then
      perform app.email_enqueue('customer_chat_waiting', r.email, jsonb_build_object('first_name', coalesce(split_part(r.name, ' ', 1), '')), 'transactional', 'chat_hold:' || r.event || ':' || extract(epoch from r.received_at)::bigint);
    end if;
    update app.todo set priority = 1, title = 'LC-' || r.number || ' has waited over two hours for a person. Answer it now', url = '/staff/chat?c=' || r.id
      where source = 'reply_unanswered:chat:' || r.id and done_at is null;
    if not found then
      insert into app.todo (title, priority, source, url) values ('LC-' || r.number || ' has waited over two hours for a person. Answer it now', 1, 'reply_unanswered:chat:' || r.id, '/staff/chat?c=' || r.id);
    end if;
    insert into app.alert (staff_id, code, tier, title, body, url, grp)
    select s.id, 'chat_waiting', 'urgent', 'A visitor has waited over two hours', 'LC-' || r.number || ' has no answer from a person yet.', '/staff/chat?c=' || r.id, 'chat' from app.staff s where s.active and s.role = 'admin';
    n := n + 1;
  end loop;
  if n > 0 then perform app.live_bump(array['messages', 'todos', 'alerts']); end if;
  return n;
end $$;
revoke execute on function app.chat_hold(timestamptz) from public, anon, authenticated;
grant execute on function app.chat_hold(timestamptz) to service_role;

-- 4. an email about a moment is not sent once the moment is over (a sign-in link, a chat answer, an alarm of the site)
create function app.outbox_drop_late() returns integer
language sql security definer set search_path = pg_catalog, pg_temp as $$
  with late as (update app.notification_outbox o set status = 'suppressed', last_error = left('too late to send. ' || coalesce(o.last_error, ''), 500)
     from (values ('account_sign_in_link', 1), ('customer_chat_waiting', 6), ('customer_chat_reply', 48), ('holiday_greeting', 20), ('staff_site_alert', 12), ('staff_site_recovered', 12),
                  ('notify_digest', 24), ('admin_digest', 20), ('customer_etransfer_reminder', 48), ('customer_proof_reminder', 48), ('customer_quote_reminder', 48)) a(template, hours)
    where o.status = 'queued' and o.template = a.template and o.created_at < now() - make_interval(hours => a.hours) and o.send_after < now() - interval '5 minutes' * (o.attempts = 0)::integer
    returning 1) select count(*)::integer from late $$;
revoke execute on function app.outbox_drop_late() from public, anon, authenticated;
grant execute on function app.outbox_drop_late() to service_role;
-- the alarm about emails says what the mail service answered, without addresses
select pg_temp.patch_fn('app.site_watch()'::regprocedure, $o$then 'Emails failed to send in the last hour.'$o$, $n$then 'Emails failed to send in the last hour.' || coalesce(' The mail service said: '
      || left(regexp_replace((select x.last_error from app.notification_outbox x where x.status = 'failed' and x.created_at > now() - interval '1 hour' and x.last_error is not null order by x.created_at desc limit 1), '[^\s<>"]+@[^\s<>"]+', '(address)', 'g'), 160), '')$n$);

-- 5. a customer only a person writes to: no news, reminders or greetings by email, text or alert, and no agent, also not for their own questions. What they must know about an order, a quote or a payment still goes.
alter table zil.customers add column person_only boolean not null default false;
create function app.person_only(p_email text) returns boolean
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select exists (select 1 from zil.customers c where c.email = lower(btrim(p_email)) and c.person_only and c.deleted_at is null) $$;
revoke execute on function app.person_only(text) from public, anon, authenticated, service_role;
select pg_temp.patch_fn('app.notify_allows(text, text, text)'::regprocedure, $o$  if c.topic is null$o$, $n$  if p_template in ('customer_continue_order', 'customer_proof_reminder', 'customer_quote_reminder', 'customer_quote_expired', 'customer_etransfer_reminder', 'customer_rewards_birthday',
    'customer_rewards_earned', 'customer_rewards_expiring', 'customer_rewards_referral', 'customer_rewards_tier_up', 'holiday_greeting') and app.person_only(p_to) then return false; end if;
  if c.topic is null$n$);
-- payment emails are never filtered, so the reminder itself asks (the Finance To do about the order stays)
select pg_temp.patch_fn('app.orders_unpaid_remind()'::regprocedure, 'if o.untold_from_cents is null and not app.order_replaced(o) then', 'if o.untold_from_cents is null and not app.order_replaced(o) and not app.person_only(v_email) then');
select pg_temp.patch_fn('app.email_may_send(text, text)'::regprocedure, $o$not (p_category = 'marketing' and app.email_texted_stop(p_address))$o$, $n$not (p_category = 'marketing' and (app.email_texted_stop(p_address) or app.person_only(p_address)))$n$);
select pg_temp.patch_fn('app._agent_opted_out(text)'::regprocedure, $o$  select exists$o$, $n$  select app.person_only(p_email) or exists$n$);
select pg_temp.patch_fn('app._agent_may_write(text)'::regprocedure, $o$begin
$o$, $n$begin
  if app.person_only(p_email) then raise exception 'Only a person on the team writes to this customer. Hand back.' using errcode = '22023'; end if;
$n$);
select pg_temp.patch_fn('app._agent_work(text)'::regprocedure, 'app.test_route(c.email) is null', 'app.test_route(c.email) is null and not app.person_only(c.email)');
select pg_temp.patch_fn('app._agent_work(text)'::regprocedure, 'app.test_route(l.email) is null', 'app.test_route(l.email) is null and not app.person_only(l.email)');
select pg_temp.patch_fn('app.customer_page(uuid)'::regprocedure, $o$'notes', c.notes,$o$, $n$'notes', c.notes, 'person_only', c.person_only,$n$);
select pg_temp.patch_fn('app.customer_note_set(jsonb)'::regprocedure, $o$notes = nullif(btrim(p ->> 'notes'), ''),$o$, $n$notes = nullif(btrim(p ->> 'notes'), ''), person_only = coalesce((nullif(p ->> 'person_only', ''))::boolean, person_only),$n$);

-- 6. a text an agent writes at night waits for the morning (a person who writes one decides that themselves)
select pg_temp.patch_fn('app.text_enqueue(jsonb, uuid)'::regprocedure, $o$insert into zil.text_outbox (to_phone, body, signer, about_kind, about_id, staff_id) values (v_phone, v_body, coalesce(nullif(v_name, ''), 'The team'), v_kind, v_id, p_staff)$o$,
  $n$insert into zil.text_outbox (to_phone, body, signer, about_kind, about_id, staff_id, not_before) values (v_phone, v_body, coalesce(nullif(v_name, ''), 'The team'), v_kind, v_id, p_staff,
      case when exists (select 1 from app.staff s where s.id = p_staff and s.email like '%@agents.invalid') then app.morning_after(now()) end)$n$);
/** 08:00 Toronto when it is between 22:00 and 08:00, else null. */
create function app.morning_after(p timestamptz) returns timestamptz
language sql immutable set search_path = pg_catalog, pg_temp as $$
  select case when l::time < '08:00' then (l::date + time '08:00') at time zone 'America/Toronto' when l::time >= '22:00' then (l::date + 1 + time '08:00') at time zone 'America/Toronto' end
    from (select p at time zone 'America/Toronto' as l) x $$;
revoke execute on function app.morning_after(timestamptz) from public, anon, authenticated;

-- 7. a topic the blog could not write is left alone for 30 days, so the same one is not tried every hour
create table zil.note_topic_fail (topic_id text primary key check (length(topic_id) between 1 and 120), at timestamptz not null default now());
alter table zil.note_topic_fail enable row level security;
create function app.note_topic_failed(p_topic text default null) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if p_topic is not null then insert into zil.note_topic_fail (topic_id) values (left(p_topic, 120)) on conflict (topic_id) do update set at = now(); end if;
  delete from zil.note_topic_fail where at < now() - interval '30 days';
  return (select coalesce(jsonb_agg(topic_id), '[]'::jsonb) from zil.note_topic_fail);
end $$;
revoke execute on function app.note_topic_failed(text) from public, anon, authenticated;
grant execute on function app.note_topic_failed(text) to service_role;

update app.schema_marker set version = 179, applied_at = now();
