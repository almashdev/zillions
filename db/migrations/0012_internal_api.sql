-- The read models behind /internal/v1 (hub spec section 7): each function returns rows in the documented shape, with
-- keyset paging (limit + 1 rows; the route turns the extra row into next_cursor). Titles and summaries carry no email
-- address or phone number. To-dos gain the fields the contract needs (the kit template has the owner's simple list).

alter table app.todo
  add column kind text not null default 'task',
  add column detail text,
  add column role text,
  add column assignee_staff_id uuid references app.staff (id) on delete set null,
  add column url text,
  add column object_id text;
create index todo_assignee on app.todo (assignee_staff_id);
create index todo_open on app.todo (created_at desc, id) where done_at is null;

create function app.internal_todos(p_status text, p_limit integer, p_before timestamptz default null, p_before_id uuid default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'kind', t.kind, 'title', t.title, 'detail', t.detail,
      'priority', case t.priority when 1 then 'high' when 3 then 'low' else 'normal' end, 'due_at', t.due::timestamptz, 'role', t.role,
      'assignee_staff_id', t.assignee_staff_id, 'status', case when t.done_at is not null then 'closed' when t.snoozed_until > now() then 'snoozed' else 'open' end,
      'url', t.url, 'opened_at', t.created_at, 'closed_at', t.done_at) order by t.created_at desc, t.id desc), '[]'::jsonb)
  from (select * from app.todo x
        where (p_status is null or (p_status = 'open' and x.done_at is null and (x.snoozed_until is null or x.snoozed_until <= now())) or (p_status = 'closed' and x.done_at is not null))
          and (p_before is null or (x.created_at, x.id) < (p_before, p_before_id))
        order by x.created_at desc, x.id desc limit p_limit) t $$;

-- Alerts for the hub: one row per alert code and page (not one per staff member), open while any copy is unread.
create function app.internal_alerts(p_open boolean, p_limit integer, p_before timestamptz default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'severity', case a.tier when 'urgent' then 'high' when 'digest' then 'low' else 'normal' end, 'title', a.title, 'detail', a.body,
      'role', null, 'url', a.url, 'raised_at', a.raised_at, 'cleared_at', a.cleared_at) order by a.raised_at desc), '[]'::jsonb)
  from (select min(x.id::text) as id, x.code, x.url, min(x.tier) as tier, min(x.title) as title, min(x.body) as body, min(x.created_at) as raised_at,
               case when bool_and(x.read_at is not null) then max(x.read_at) end as cleared_at
        from app.alert x group by x.code, x.url
        having (not p_open or bool_or(x.read_at is null)) and (p_before is null or min(x.created_at) < p_before)
        order by min(x.created_at) desc limit p_limit) a $$;

create function app.internal_activity(p_limit integer, p_before bigint default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', a.id::text, 'at', a.at, 'actor_staff_id', a.actor_staff_id, 'actor_label', a.actor_label, 'verb', coalesce(a.verb, a.kind),
      'object_kind', coalesce(a.object_kind, a.kind), 'object_id', coalesce(a.object_id, a.id::text), 'summary', a.summary, 'url', a.url) order by a.id desc), '[]'::jsonb)
  from (select * from app.activity x where p_before is null or x.id < p_before order by x.id desc limit p_limit) a $$;

create function app.internal_leads(p_limit integer, p_before timestamptz default null, p_before_id uuid default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'created_at', l.created_at, 'status', l.status, 'source', l.source, 'name', l.name, 'has_email', l.email is not null,
      'has_phone', l.phone is not null, 'assignee_staff_id', l.owner_id, 'last_contact_at', l.last_contact_at, 'next_step', l.next_step, 'value_cents', l.value_cents,
      'currency', case when l.value_cents is not null then 'CAD' end, 'customer_id', l.customer_id, 'url', '/staff/leads/' || l.id) order by l.created_at desc, l.id desc), '[]'::jsonb)
  from (select * from app.lead x where p_before is null or (x.created_at, x.id) < (p_before, p_before_id) order by x.created_at desc, x.id desc limit p_limit) l $$;

create function app.status_group(p_status text) returns text
language sql immutable set search_path = '' as $$
  select case p_status when 'new' then 'new' when 'paid' then 'waiting' when 'in_production' then 'active' when 'shipped' then 'active' when 'delivered' then 'done' else 'cancelled' end $$;

create function app.internal_orders(p_limit integer, p_before timestamptz default null, p_before_id uuid default null, p_customer uuid default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'kind', 'order', 'number', o.number, 'status', o.status, 'status_group', app.status_group(o.status), 'placed_at', o.created_at,
      'starts_at', null, 'ends_at', o.expected_to::timestamptz, 'customer_id', o.customer_id, 'customer_name', o.customer_name, 'total_cents', o.total_cents, 'paid_cents', o.paid_cents,
      'balance_cents', greatest(o.total_cents - o.paid_cents, 0), 'currency', o.currency, 'assignee_staff_id', o.assignee_staff_id, 'url', '/staff/orders/' || o.id) order by o.created_at desc, o.id desc), '[]'::jsonb)
  from (select * from zil.orders x where (p_before is null or (x.created_at, x.id) < (p_before, p_before_id)) and (p_customer is null or x.customer_id = p_customer)
        order by x.created_at desc, x.id desc limit p_limit) o $$;

create function app.internal_staff(p_limit integer, p_after uuid default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('staff_id', s.id, 'role', s.role, 'functions', jsonb_build_array(s.role), 'last_active_at', s.last_sign_in_at,
      'open_todos', (select count(*) from app.todo t where t.assignee_staff_id = s.id and t.done_at is null), 'on_shift', false) order by s.id), '[]'::jsonb)
  from (select * from app.staff x where x.active and (p_after is null or x.id > p_after) order by x.id limit p_limit) s $$;

-- Money per Toronto day. Fees and payouts are zero until supplier payouts exist (R3 and R4).
create function app.internal_money_days(p_from date, p_to date) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('day', to_char(d.day, 'YYYY-MM-DD'), 'currency', 'CAD', 'gross_cents', d.gross, 'refunds_cents', d.refunds, 'fees_cents', 0,
      'net_cents', d.gross - d.refunds, 'payouts_cents', 0, 'outstanding_cents', 0, 'orders_count', d.n, 'average_order_cents', case when d.n > 0 then d.gross / d.n else 0 end,
      'by_method', jsonb_build_object('card', d.gross)) order by d.day), '[]'::jsonb)
  from (select (p.at at time zone 'America/Toronto')::date as day, coalesce(sum(p.amount_cents) filter (where p.kind = 'payment'), 0)::bigint as gross,
               coalesce(sum(p.amount_cents) filter (where p.kind = 'refund'), 0)::bigint as refunds, count(*) filter (where p.kind = 'payment')::bigint as n
        from zil.payments p where (p.at at time zone 'America/Toronto')::date between p_from and p_to group by 1) d $$;

create function app.internal_money_summary(p_from date, p_to date) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('currency', 'CAD', 'gross_cents', s.gross, 'refunds_cents', s.refunds, 'fees_cents', 0, 'net_cents', s.gross - s.refunds, 'payouts_cents', 0,
    'outstanding_cents', 0, 'orders_count', s.n, 'average_order_cents', case when s.n > 0 then s.gross / s.n else 0 end, 'by_method', jsonb_build_object('card', s.gross))
  from (select coalesce(sum(p.amount_cents) filter (where p.kind = 'payment'), 0)::bigint as gross, coalesce(sum(p.amount_cents) filter (where p.kind = 'refund'), 0)::bigint as refunds,
               count(*) filter (where p.kind = 'payment')::bigint as n
        from zil.payments p where (p.at at time zone 'America/Toronto')::date between p_from and p_to) s $$;

create function app.internal_customer_changes(p_limit integer, p_after timestamptz default null, p_after_id uuid default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'kind', 'customer', 'name', c.name, 'email', c.email, 'email_verified', c.email_verified, 'phone', c.phone,
      'phone_verified', false, 'updated_at', c.updated_at, 'deleted', c.deleted_at is not null) order by c.updated_at, c.id), '[]'::jsonb)
  from (select * from zil.customers x where p_after is null or (x.updated_at, x.id) > (p_after, p_after_id) order by x.updated_at, x.id limit p_limit) c $$;

create function app.internal_customer_json(c zil.customers) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', c.id, 'kind', 'customer', 'name', c.name, 'since', c.created_at,
    'orders_count', (select count(*) from zil.orders o where o.customer_id = c.id and o.status <> 'new'),
    'lifetime_cents', (select coalesce(sum(o.paid_cents - o.refunded_cents), 0) from zil.orders o where o.customer_id = c.id),
    'currency', 'CAD', 'last_order_at', (select max(o.created_at) from zil.orders o where o.customer_id = c.id and o.status <> 'new'),
    'open_orders', (select count(*) from zil.orders o where o.customer_id = c.id and o.status in ('paid', 'in_production', 'shipped')),
    'consent', jsonb_build_object('email_marketing', app.may_market_email(c.email)), 'flags', '[]'::jsonb, 'url', '/staff/orders?customer=' || c.id,
    'open_items', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
        select jsonb_build_object('kind', 'order', 'id', o.id, 'label', 'Order ' || o.number || ', ' || replace(o.status, '_', ' '), 'at', o.created_at, 'url', '/staff/orders/' || o.id) as x
          from zil.orders o where o.customer_id = c.id and o.status in ('paid', 'in_production', 'shipped')
        union all
        select jsonb_build_object('kind', 'lead', 'id', l.id, 'label', initcap(l.kind) || ' lead, ' || l.status, 'at', l.created_at, 'url', '/staff/leads/' || l.id)
          from app.lead l where l.customer_id = c.id and l.status in ('new', 'contacted')) q)) $$;

-- The shared phone line asks every business: do you know this number? (hub spec 10b)
create function app.internal_customer_lookup(p_phone text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(app.internal_customer_json(c)), '[]'::jsonb) from zil.customers c where c.phone = app.e164(p_phone) and c.deleted_at is null $$;

create function app.internal_customer(p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$ select app.internal_customer_json(c) from zil.customers c where c.id = p_id $$;

create function app.internal_counts() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('leads_new', (select count(*) from app.lead where status = 'new'), 'leads_unassigned', (select count(*) from app.lead where status = 'new' and owner_id is null),
    'orders_open', (select count(*) from zil.orders where status in ('paid', 'in_production', 'shipped')), 'todos_open', (select count(*) from app.todo where done_at is null),
    'alerts_open', (select count(distinct (code, url)) from app.alert where read_at is null)) $$;

-- Staff actions the hub may ask for (spec 7.5). p: { action, target: { kind, id }, params }, p_staff from the actor token.
create function app.internal_action(p jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_action text := p ->> 'action'; v_id text := p #>> '{target,id}'; q jsonb := coalesce(p -> 'params', '{}'::jsonb);
begin
  if not exists (select 1 from app.staff where id = p_staff and active) then raise exception 'You do not have access.' using errcode = '42501'; end if;
  insert into app.audit_log (actor, action, subject) values (p_staff::text, 'hub:' || v_action, v_id);
  case v_action
    when 'todo.close' then update app.todo set done_at = now() where id::text = v_id and done_at is null;
    when 'todo.assign' then update app.todo set assignee_staff_id = (q ->> 'staff_id')::uuid where id::text = v_id;
    when 'todo.snooze' then
      if (q ->> 'until')::timestamptz > now() + interval '7 days' then raise exception 'A to-do can be snoozed for 7 days at most.' using errcode = '22023'; end if;
      update app.todo set snoozed_until = (q ->> 'until')::timestamptz where id::text = v_id;
    when 'lead.assign' then perform app.lead_assign(v_id::uuid, (q ->> 'staff_id')::uuid, p_staff);
    when 'lead.note' then perform app.lead_note(v_id::uuid, q ->> 'note', p_staff);
    when 'lead.status' then perform app.lead_status(v_id::uuid, q ->> 'status', p_staff);
    when 'order.note' then perform app.order_note(v_id::uuid, q ->> 'note', p_staff);
    else raise exception 'That action is not available.' using errcode = '22023';
  end case;
  return jsonb_build_object('ok', true, 'action', v_action);
end $$;

-- Idempotency for POST /actions: the same key within 24 hours returns the first answer.
create table zil.idempotency (
  key        text primary key,
  answer     jsonb not null,
  expires_at timestamptz not null
);
alter table zil.idempotency enable row level security;
revoke all on zil.idempotency from public, anon, authenticated;
create function app.idem_get(p_key text) returns jsonb
language sql stable security definer set search_path = '' as $$ select answer from zil.idempotency where key = p_key and expires_at > now() $$;
create function app.idem_put(p_key text, p_answer jsonb, p_ttl_s integer) returns void
language sql security definer set search_path = '' as $$
  insert into zil.idempotency (key, answer, expires_at) values (p_key, p_answer, now() + make_interval(secs => p_ttl_s))
  on conflict (key) do update set answer = excluded.answer, expires_at = excluded.expires_at where zil.idempotency.expires_at <= now() $$;

-- A checkout started and left unpaid: one reminder after an hour, with the link back to the cart (transactional: it is
-- about an order the person started; from CarmaCars renter_continue_request).
alter table zil.orders add column reminded_at timestamptz;
create index orders_unpaid on zil.orders (created_at) where status = 'new' and reminded_at is null;
create function app.orders_unpaid_remind() returns integer
language plpgsql security definer set search_path = '' as $$
declare o zil.orders; n integer := 0;
begin
  for o in select * from zil.orders where status = 'new' and reminded_at is null and created_at between now() - interval '24 hours' and now() - interval '1 hour' for update skip locked loop
    perform app.email_enqueue('customer_continue_order', (select email from zil.customers where id = o.customer_id), app.order_email_vars(o), 'transactional', 'continue:' || o.id);
    update zil.orders set reminded_at = now() where id = o.id;
    n := n + 1;
  end loop;
  return n;
end $$;

-- The site watches its own email queue and jobs. A problem raises one staff email (staff_site_alert) and one when it
-- clears (staff_site_recovered); a failed job raises staff_job_failed once a day per job.
create table zil.site_state (
  id         boolean primary key default true check (id),
  problem    text,
  since      timestamptz,
  updated_at timestamptz not null default now()
);
insert into zil.site_state (id) values (true);
create table zil.job_runs (
  id     bigint generated always as identity primary key,
  name   text not null,
  at     timestamptz not null default now(),
  ok     boolean not null,
  ms     integer not null default 0,
  error  text
);
create index job_runs_at on zil.job_runs (at desc);
alter table zil.site_state enable row level security;
alter table zil.job_runs enable row level security;
revoke all on zil.site_state, zil.job_runs from public, anon, authenticated;

create function app.site_watch() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_problem text; s zil.site_state;
begin
  select case
    when (select count(*) from app.notification_outbox where status = 'queued' and send_after < now() - interval '30 minutes') > 0 then 'Emails have been waiting to send for more than 30 minutes.'
    when (select count(*) from app.notification_outbox where status = 'failed' and created_at > now() - interval '1 hour') > 0 then 'Emails failed to send in the last hour.'
    when (select count(*) from zil.email_jobs where error is not null and created_at > now() - interval '1 hour') > 0 then 'An email could not be prepared in the last hour.'
  end into v_problem;
  select * into s from zil.site_state where id for update;
  if v_problem is not null and s.problem is null then
    update zil.site_state set problem = v_problem, since = now(), updated_at = now() where id;
    perform app.email_staff('staff_site_alert', jsonb_build_object('problem', v_problem), 'site_alert:' || to_char(now(), 'YYYYMMDDHH24MI'));
  elsif v_problem is null and s.problem is not null then
    update zil.site_state set problem = null, since = null, updated_at = now() where id;
    perform app.email_staff('staff_site_recovered', jsonb_build_object('problem', s.problem, 'since', to_char(s.since at time zone 'America/Toronto', 'FMMonth FMDD, HH24:MI')), 'site_ok:' || to_char(now(), 'YYYYMMDDHH24MI'));
  end if;
  return jsonb_build_object('problem', v_problem);
end $$;

create function app.job_ran(p_name text, p_ok boolean, p_ms integer, p_error text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_ok and p_name <> 'daily' then return; end if;
  insert into zil.job_runs (name, ok, ms, error) values (p_name, p_ok, p_ms, left(p_error, 200));
  if not p_ok then perform app.email_staff('staff_job_failed', jsonb_build_object('job', p_name, 'error', coalesce(left(p_error, 200), 'error')), 'job_failed:' || p_name || ':' || current_date); end if;
  delete from zil.job_runs where at < now() - interval '30 days';
end $$;

create function app.db_schema() returns integer
language sql stable security definer set search_path = '' as $$ select version from app.schema_marker $$;

-- The hourly exchange rate for the US dollar display (fetched on the tick, never per visitor).
create function app.currency_rate_set(p_rate numeric) returns void
language sql security definer set search_path = '' as $$
  update zil.settings set value = value || jsonb_build_object('rate', p_rate, 'rate_at', now()), updated_at = now() where key = 'currency' and p_rate between 0.3 and 1.5 $$;

-- Housekeeping the tick runs once a day.
create function app.daily_purge() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a integer; b integer;
begin
  a := app.rate_limit_purge(); b := app.visitor_purge();
  delete from zil.idempotency where expires_at < now();
  delete from zil.sign_in_tokens where expires_at < now() - interval '1 day';
  delete from zil.customer_sessions where expires_at < now() - interval '1 day';
  delete from zil.game_plays where claimed_at is null and created_at < now() - interval '7 days';
  delete from app.sso_jti where expires_at < now();
  return jsonb_build_object('rate', a, 'signals', b);
end $$;

update app.schema_marker set version = 12, applied_at = now();
