-- 0237 Each of the team gets a short email in the morning, in the evening and on Monday for the week (REQ-157).
--   * Monday to Friday. In the morning what waits for that role and the To dos due, in the evening what still waits and what is due tomorrow
--   * the Monday morning email also has the numbers of the last seven days that belong to the role. Money only for Admin and Finance
--   * an email with nothing to say is not sent. An Admin keeps the daily summary for the mornings and gets the evening and the weekly one
--   * each person can switch it off under Notifications. The hours are in Settings, group digest. An hour of 0 switches a part off for all
-- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzz_staff_digest.sql
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into zil.settings (key, value, label) values ('digest', '{"morning_hour": 8, "evening_hour": 17, "weekly": true}',
  'The summary emails of the team, Monday to Friday, Toronto time: the hour of the morning one, the hour of the evening one (0 switches it off), and whether Monday morning has the numbers of the week');
insert into zil.notify_topic (audience, topic, label, hint, locked, channels, sort) values ('staff', 'digest', 'Morning, evening and weekly summary', 'What waits for your role, Monday to Friday, and the numbers of the week on Monday.', false, '{email}', 5);
-- it is a summary already, so it is never held back for another one
insert into app.admin_email_rule (template, mode, label) values ('staff_digest', 'now', 'The evening and weekly summary');
select pg_temp.patch_fn('app.notify_class(text)'::regprocedure, $o$      when t in ('staff_academy_reminder', 'staff_social_plan_ready') then 'team'$o$, $n$      when t in ('staff_academy_reminder', 'staff_social_plan_ready') then 'team'
      when t = 'staff_digest' then 'digest'$n$);
select pg_temp.patch_fn('app.email_enqueue(text, text, jsonb, text, text)'::regprocedure, $o$p_template not in ('customer_message_received',$o$, $n$p_template not in ('staff_digest', 'customer_message_received',$n$);

-- the numbers of the last seven days for a role, without the empty ones
create function app._digest_week(p_staff uuid, p_role text, p_now timestamptz) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  with w as (select (p_now at time zone 'America/Toronto')::date::timestamp at time zone 'America/Toronto' as b), f as (select b - interval '7 days' as a, b from w),
  n as (
    select 1 as o, 'New leads' as k, (select count(*) from app.lead l, f where l.created_at >= f.a and l.created_at < f.b and l.status <> 'spam') as v where p_role in ('admin', 'sales', 'support')
    union all select 2, 'Your open leads', (select count(*) from app.lead l where l.owner_id = p_staff and l.status in ('new', 'contacted')) where p_role = 'sales'
    union all select 3, 'Quotes sent', (select count(*) from zil.quotes q, f where q.sent_at >= f.a and q.sent_at < f.b) where p_role in ('admin', 'sales', 'support')
    union all select 4, 'Quotes accepted', (select count(*) from zil.quotes q, f where q.status = 'approved' and q.decided_at >= f.a and q.decided_at < f.b) where p_role in ('admin', 'sales', 'support')
    union all select 5, 'Orders paid', (select count(*) from zil.orders x, f where x.paid_at >= f.a and x.paid_at < f.b)
    union all select 6, 'Orders sent out', (select count(distinct e.order_id) from zil.order_events e, f where e.to_status = 'shipped' and e.at >= f.a and e.at < f.b) where p_role in ('admin', 'production', 'support')
    union all select 7, 'New problems', (select count(*) from zil.order_claims c, f where c.created_at >= f.a and c.created_at < f.b) where p_role in ('admin', 'production', 'support'))
  select coalesce((select jsonb_agg(jsonb_build_object('k', n.k, 'v', n.v::text) order by n.o) from n where n.v > 0), '[]')
    || case when p_role in ('admin', 'finance') then coalesce((select jsonb_agg(jsonb_build_object('k', m.k, 'v', app.money(m.v)) order by m.k) from (
         select case p.kind when 'refund' then 'Money sent back' else 'Money received' end as k, sum(abs(p.amount_cents))::bigint as v from zil.payments p, f where p.at >= f.a and p.at < f.b group by 1) m where m.v > 0), '[]') else '[]' end $$;

create function app.staff_digest_job(p_now timestamptz default now()) returns integer language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.staff; v_local timestamp := p_now at time zone 'America/Toronto'; v_day date := v_local::date; h integer := extract(hour from v_local); d integer := extract(isodow from v_local);
  v_set jsonb := app.setting('digest'); v_when text; v_from integer; t jsonb; v_queues jsonb; v_todos jsonb; v_week jsonb; n integer := 0;
  v_staff text := current_setting('app.staff_id', true); v_role text := current_setting('app.staff_role', true);
begin
  if d > 5 then return 0; end if;
  foreach v_when in array array['morning', 'evening'] loop
    v_from := coalesce((v_set ->> (v_when || '_hour'))::integer, 0);
    continue when v_from = 0 or h not between v_from and v_from + 2;
    for s in select x.* from app.staff x where x.active and x.suspended_at is null and x.role in ('admin', 'sales', 'support', 'production', 'finance') and not app._agent_is(x.id) loop
      v_week := case when v_when = 'morning' and d = 1 and coalesce((v_set ->> 'weekly')::boolean, true) then app._digest_week(s.id, s.role, p_now) else '[]' end;
      continue when v_when = 'morning' and s.role = 'admin' and v_week = '[]';   -- their mornings have the daily summary
      continue when exists (select 1 from zil.email_jobs j where j.dedupe_key = 'staff_digest:' || v_when || ':' || s.id || ':' || v_day);
      perform set_config('app.staff_id', s.id::text, true), set_config('app.staff_role', s.role, true);
      t := app.staff_today(s.id);
      select coalesce(jsonb_agg(jsonb_build_object('k', x ->> 'k', 'n', x ->> 'n', 'url', x ->> 'url')), '[]') into v_queues from jsonb_array_elements(t -> 'queues') x where v_when = 'morning' or (x ->> 'now')::boolean;
      select coalesce(jsonb_agg(jsonb_build_object('title', y.x ->> 'title', 'late', (y.x ->> 'due')::date < v_day) order by y.o), '[]') into v_todos from (
        select x, o from jsonb_array_elements(t -> 'todos') with ordinality e(x, o) where (x ->> 'due')::date <= v_day + (v_when = 'evening')::integer order by o limit 8) y;
      continue when v_queues = '[]' and v_todos = '[]' and v_week = '[]';
      if app.email_enqueue('staff_digest', s.email, jsonb_build_object('first_name', split_part(s.name, ' ', 1), 'when', case when v_week <> '[]' then 'week' else v_when end, 'queues', v_queues, 'todos', v_todos, 'week', v_week), 'staff', 'staff_digest:' || v_when || ':' || s.id || ':' || v_day) is not null then n := n + 1; end if;
    end loop;
  end loop;
  perform set_config('app.staff_id', coalesce(v_staff, ''), true), set_config('app.staff_role', coalesce(v_role, ''), true);
  return n;
end $$;
revoke all on function app._digest_week(uuid, text, timestamptz) from public, anon, authenticated, service_role;
revoke all on function app.staff_digest_job(timestamptz) from public, anon, authenticated;
grant execute on function app.staff_digest_job(timestamptz) to service_role;
update app.schema_marker set version = 237, applied_at = now();
