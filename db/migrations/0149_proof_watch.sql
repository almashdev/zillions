-- 0149 (almash REQ-112, reference platform REQ-1084, 1274, 1275): a proof nobody approved near the day printing must start.
-- The customer is reminded with the day, and staff get one To do and an alert that comes back until somebody takes it.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- ---------------------------------------------------------------- @almash/kit 0.80.0 sql/start-watch.sql.tmpl, the watch part
-- (the server's role gets no table here: it reaches tables only through functions)
create table app.watch_open (
  kind       text not null,
  key        text not null check (char_length(key) between 1 and 200),
  todo_id    uuid references app.todo (id) on delete set null,
  opened_at  timestamptz not null default now(),
  alerted_at timestamptz,
  alerts     integer not null default 0,
  alert_ids  uuid[] not null default '{}',
  primary key (kind, key)
);
create index watch_open_todo on app.watch_open (todo_id);
alter table app.watch_open enable row level security;
revoke all on app.watch_open from public, anon, authenticated, service_role;

-- p_rows, an array of: key (this one thing), code (its rule in app.alert_rule), title, detail, url, role (who does the To do),
-- priority (1), every (minutes between two alerts, none: said once), max (alerts in all, 12), quiet (true: no alert now, the
-- To do stands). Answers {opened: [keys], alerted: [keys], closed: n}. A To do a person closed means somebody took it: it is
-- not opened again and nothing more is said while the thing lasts.
create function app.watch_sync(p_kind text, p_rows jsonb, p_now timestamptz default now()) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare
  x jsonb; w app.watch_open; r app.alert_rule; v_todo uuid; v_n integer; v_closed integer := 0;
  v_opened jsonb := '[]'; v_alerted jsonb := '[]'; v_url text; c record;
begin
  perform pg_advisory_xact_lock(hashtext('watch:' || p_kind));
  -- gone: the To do closes by itself
  for w in delete from app.watch_open o where o.kind = p_kind
             and not exists (select 1 from jsonb_array_elements(coalesce(p_rows, '[]')) e where e ->> 'key' = o.key) returning * loop
    update app.todo set done_at = p_now where id = w.todo_id and done_at is null;
    get diagnostics v_n = row_count; v_closed := v_closed + v_n;
    update app.alert set read_at = p_now where id = any (w.alert_ids) and read_at is null;
  end loop;
  for x in select e from jsonb_array_elements(coalesce(p_rows, '[]')) e loop
    v_url := case when x ->> 'url' ~ '^/[^/\\]' then left(x ->> 'url', 300) else '/staff' end;
    select * into w from app.watch_open where kind = p_kind and key = x ->> 'key';
    if not found then
      insert into app.todo (title, priority, source, due) values (left(x ->> 'title', 300), coalesce((x ->> 'priority')::integer, 1), 'watch:' || p_kind || ':' || (x ->> 'key'), null) returning id into v_todo;
      -- a business whose To dos have an owner role, a link and words gets them filled
      for c in select attname from pg_attribute where attrelid = 'app.todo'::regclass and not attisdropped and attname in ('role', 'url', 'detail', 'kind') loop
        execute format('update app.todo set %I = coalesce($2, %1$I) where id = $1', c.attname) using v_todo,
          case c.attname when 'role' then x ->> 'role' when 'url' then v_url when 'detail' then left(x ->> 'detail', 1000) else p_kind end;
      end loop;
      insert into app.watch_open (key, kind, todo_id, opened_at) values (x ->> 'key', p_kind, v_todo, p_now) returning * into w;
      v_opened := v_opened || to_jsonb(w.key);
    elsif w.todo_id is null or exists (select 1 from app.todo t where t.id = w.todo_id and t.done_at is not null) then
      continue;   -- somebody took it
    else
      update app.todo set title = left(x ->> 'title', 300) where id = w.todo_id and title is distinct from left(x ->> 'title', 300);
      if x ->> 'detail' is not null and exists (select 1 from pg_attribute where attrelid = 'app.todo'::regclass and attname = 'detail' and not attisdropped) then
        execute 'update app.todo set detail = $2 where id = $1 and detail is distinct from $2' using w.todo_id, left(x ->> 'detail', 1000);
      end if;
    end if;
    continue when coalesce((x ->> 'quiet')::boolean, false) or w.alerts >= coalesce((x ->> 'max')::integer, 12)
      or exists (select 1 from app.todo t where t.id = w.todo_id and t.snoozed_until > p_now)
      or (w.alerted_at is not null and (x ->> 'every' is null or w.alerted_at > p_now - make_interval(mins => (x ->> 'every')::integer)));
    select * into r from app.alert_rule where rule = x ->> 'code' and enabled;
    continue when r.rule is null;
    -- the one before is read, so a person sees one line and not twelve
    update app.alert set read_at = p_now where id = any (w.alert_ids) and read_at is null;
    with a as (
      insert into app.alert (staff_id, code, tier, title, body, url, grp)
        select s.id, r.rule, r.tier, left(x ->> 'title', 200), left(x ->> 'detail', 400), v_url, r.grp
          from app.staff s where s.active and s.email not like '%@agents.invalid' and (s.role = any (r.who) or (s.owner and 'admin' = any (r.who))) returning id)
    update app.watch_open set alerted_at = p_now, alerts = alerts + 1, alert_ids = coalesce((select array_agg(id) from a), '{}') where kind = p_kind and key = w.key;
    perform app.live_bump(array['alerts', 'todos', r.topic]);
    v_alerted := v_alerted || to_jsonb(w.key);
  end loop;
  return jsonb_build_object('opened', v_opened, 'alerted', v_alerted, 'closed', v_closed);
end $$;

revoke all on function app.watch_sync(text, jsonb, timestamptz) from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------- Zillions
update zil.settings set value = value || '{"print_days": 7, "warn_days": 3}'::jsonb,
  label = 'Artwork proofs: approval needed before production, days a sign link stays open, reminder after days, days before the delivery date that printing must start, and how many days before that we start to warn' where key = 'proof';

insert into app.alert_rule (rule, label, grp, who, tier, topic, enabled, fixed, hint) values
  ('proof_waiting', 'A proof is not approved and printing must start soon', 'orders', array['admin', 'production', 'sales'], 'normal', 'orders', true, false, 'Once a day, 9 am to 8 pm, until the To do is done or the proof is approved.'),
  ('proof_late', 'A proof is not approved and printing should have started', 'orders', array['admin', 'production', 'sales'], 'urgent', 'orders', true, false, 'Every 4 hours, 9 am to 8 pm, until the To do is done or the proof is approved.');

insert into zil.notice_kind (template, urgent, topic, title, body, link, text_body) values
  ('customer_proof_due', true, 'proofs', 'Approve your proof to keep your date', 'Order {order_number}: {due_line}', '/account/orders/{order_number}', 'Order {order_number}: {due_line} The link is in our email.');

-- the last day printing can start and still make the delivery date
create function app.proof_print_by(o zil.orders) returns date
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select o.expected_to - greatest(coalesce((app.setting('proof') ->> 'print_days')::integer, 7), 0) where o.expected_to is not null $$;

-- Every 30 minutes. A paid order whose proof is not approved, from `warn_days` before the day printing must start.
create function app.proofs_watch(p_now timestamptz default now()) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  s jsonb := app.setting('proof'); x record; v_rows jsonb := '[]'; v_day date := (p_now at time zone 'America/Toronto')::date; v_hour integer := extract(hour from p_now at time zone 'America/Toronto');
  v_quiet boolean; v_late boolean; v_us boolean; v_what text; n integer := 0; v_line text; r jsonb;
begin
  if not coalesce((s ->> 'required_before_production')::boolean, true) then return app.watch_sync('proof', '[]', p_now); end if;
  v_quiet := v_hour not between 9 and 19;
  for x in select o.id, o as ord, o.number, o.customer_name, o.expected_to, b.print_by, f.id as proof_id, f.version, f.status, f.sent_at, f.reminded_at, (select email from zil.customers c where c.id = o.customer_id) as email
      from zil.orders o cross join lateral (select app.proof_print_by(o) as print_by) b
      left join lateral (select p.* from zil.order_proofs p where p.order_id = o.id and p.status <> 'replaced' order by p.version desc limit 1) f on true
      where o.status = 'paid' and b.print_by <= v_day + greatest(coalesce((s ->> 'warn_days')::integer, 3), 0) and f.status is distinct from 'approved'
        and b.print_by >= '2026-12-25'  -- an order from before this rule is not chased
        order by b.print_by limit 200 loop
    v_late := x.print_by <= v_day; v_us := x.status is distinct from 'sent';
    v_what := case when x.status = 'sent' then 'Proof ' || x.version || ' waits for the customer since ' || to_char(x.sent_at at time zone 'America/Toronto', 'FMMonth FMDD') || '. Call or text them.'
      when x.status = 'changes' then 'The customer asked for changes. Send the new proof.' else 'No proof was sent yet. Send it.' end;
    v_rows := v_rows || jsonb_build_object('key', x.id || case when v_us then ':us' else ':customer' end, 'code', case when v_late then 'proof_late' else 'proof_waiting' end,
      'title', case when v_us then 'Send the proof of ' else 'Get the proof approved: ' end || x.number || ', printing must start by ' || to_char(x.print_by, 'FMMonth FMDD'),
      'detail', v_what || ' Delivery is promised by ' || to_char(x.expected_to, 'FMMonth FMDD') || '.', 'url', '/staff/orders/' || x.id || '#proofs', 'role', case when v_us then 'production' else 'sales' end,
      'priority', 1, 'every', case when v_late then 240 else 1440 end, 'max', 20, 'quiet', v_quiet);
    -- the customer: once when the day comes near and once on the day. Never within a day of the proof or of the last reminder.
    if x.status = 'sent' and not v_quiet and x.sent_at < p_now - interval '20 hours' and coalesce(x.reminded_at, '-infinity') < p_now - interval '20 hours' then
      v_line := case when v_late then 'printing waits for you. Approve your proof today: each day without it moves your delivery.'
        else 'approve your proof by ' || to_char(x.print_by, 'FMMonth FMDD') || ' and we can still deliver by ' || to_char(x.expected_to, 'FMMonth FMDD') || '.' end;
      if app.email_enqueue('customer_proof_due', x.email, app.order_email_vars(x.ord) || jsonb_build_object('proof_version', x.version, 'late', v_late, 'print_by', to_char(x.print_by, 'FMMonth FMDD'), 'due_line', v_line),
          'transactional', 'proof_due:' || x.proof_id || case when v_late then ':late' else ':soon' end) is not null then
        update zil.order_proofs set reminded_at = p_now where id = x.proof_id; n := n + 1;
      end if;
    end if;
  end loop;
  r := app.watch_sync('proof', v_rows, p_now);
  return r || jsonb_build_object('reminded', n);
end $$;
revoke all on function app.proof_print_by(zil.orders), app.proofs_watch(timestamptz) from public, anon, authenticated, service_role;
grant execute on function app.proofs_watch(timestamptz) to service_role;

-- a To do of the watch has a link and is still closed by a person: that is how somebody says "I have it"
select pg_temp.patch_fn('app.staff_todo_act(jsonb, uuid)'::regprocedure, $$if t.url is not null or t.source like 'payout%' then$$, $$if (t.url is not null and coalesce(t.source, '') not like 'watch:%') or t.source like 'payout%' then$$);
select pg_temp.patch_fn(p.oid::regprocedure, $$'may_done', t.url is null and coalesce(t.source, '') not like 'payout%'$$, $$'may_done', (t.url is null or t.source like 'watch:%') and coalesce(t.source, '') not like 'payout%'$$)
  from pg_proc p where p.pronamespace = 'app'::regnamespace and p.proname = 'staff_todos';

-- the board, the order and the customer's own page say the day
select pg_temp.patch_fn('app.orders_board()'::regprocedure, $$x.expected_to, x.created_at$$, $$x.expected_to, app.proof_print_by(x) as print_by, x.created_at$$);
select pg_temp.patch_fn('app.orders_board()'::regprocedure, $$'expected_to', expected_to, 'pieces'$$, $$'expected_to', expected_to, 'print_by', case when step in ('proof', 'customer') then print_by end, 'print_late', step in ('proof', 'customer') and coalesce(print_by <= (now() at time zone 'America/Toronto')::date, false), 'pieces'$$);
select pg_temp.patch_fn('app.order_detail(uuid)'::regprocedure, $$'proof_required',$$, $$'print_by', case when o.status = 'paid' then app.proof_print_by(o) end, 'proof_required',$$);
select pg_temp.patch_fn('app.order_progress(text)'::regprocedure, $$'production_at',$$, $$'print_by', case when o.status = 'paid' then app.proof_print_by(o) end, 'production_at',$$);

update app.schema_marker set version = 149, applied_at = now();
