-- 0123 Glance (kit 0.66.1, almash REQ-120): what the phone app shows outside the app: the Home and Lock Screen widget, and the Lock Screen and
-- Dynamic Island card of a delivery expected today (customer) or a job due to ship today (print shop). The first part is the kit's
-- sql/glance.sql.tmpl; the second is ours: the facts of a customer, a print shop and a staff member, and the triggers that make the next minute
-- tick look at their phones. The words are the server's (src/features/mobile/glance-view.ts) and never carry a name, an address or an amount.
-- Glance (kit 0.55.0, REQ-120): the phones that show the brand's widget and its Lock Screen and Dynamic Island card.
-- After platform.sql.tmpl. The tokens are device secrets: server only. No words of a card but its last one are kept.
--   app.glance_phone      one row a phone: its Firebase token, whose it is, the app's version, Apple's push-to-start token, and
--                         the running card (Apple's token for it, what it is about, what it last said)
--   app.glance_card       every card a phone was given. A card is given once: one that was swiped away stays away
--   app.glance_send       what was sent and how it went, 14 days
--   app.glance_phone_put  the app, each time it opens. Answers the cards this phone was given
--   app.glance_card_put   the app: a card runs, or the one the server knows of is gone
--   app.glance_phone_drop sign-out. With no `who`: nobody is signed in on that phone any more, and its token is the only proof it can give
--   app.glance_due        the minute tick: the iPhones to look at, claimed so two ticks never send the same card
--   app.glance_result     what happened to each send
--   app.glance_nudge      something changed for this person: look at their phones on the next tick. The business calls it from
--                         the function or trigger that writes the change
-- `who` is the business's own key for a person: 'client:<id>', 'staff:<id>'. The server checks who is signed in before it calls.
create table app.glance_phone (
  token          text primary key check (length(token) between 20 and 4096 and token !~ '\s'),
  who            text not null check (who ~ '^[a-z][a-z_]{1,19}:\S.{0,199}$'),
  platform       text not null check (platform in ('ios', 'android')),
  app            text check (length(app) <= 40),
  start_token    text check (start_token ~ '^[0-9a-f]{20,}$' and length(start_token) <= 600),
  activity       text check (length(activity) between 1 and 80),
  activity_token text check (activity_token ~ '^[0-9a-f]{20,}$' and length(activity_token) <= 600),
  activity_at    timestamptz,
  key            text check (length(key) <= 100),
  said           text check (length(said) <= 4096),
  checked_at     timestamptz,
  opened_at      timestamptz not null default now(),
  created_at     timestamptz not null default now()
);
alter table app.glance_phone add column session text;   -- the sign-in it was opened with (its hash): when that ends, so does the phone's card
create index glance_phone_who on app.glance_phone (who);
create index glance_phone_due on app.glance_phone (checked_at nulls first) where platform = 'ios';
create table app.glance_card (
  token    text not null references app.glance_phone (token) on delete cascade,
  key      text not null check (key ~ '^[a-z][a-z_]{1,23}:[A-Za-z0-9-]{1,64}$'),
  given_at timestamptz not null default now(),
  ended_at timestamptz,
  ended    text check (ended in ('done', 'swiped', 'eight_hours', 'refused')),
  primary key (token, key)
);
create table app.glance_send (
  id      bigint generated always as identity primary key,
  token   text not null references app.glance_phone (token) on delete cascade,
  event   text not null check (event in ('start', 'update', 'end')),
  key     text not null,
  outcome text not null check (outcome in ('sent', 'gone', 'refused', 'retry')),
  error   text check (length(error) <= 300),
  at      timestamptz not null default now()
);
create index glance_send_token on app.glance_send (token);
create index glance_send_at on app.glance_send (at);
alter table app.glance_phone enable row level security;
alter table app.glance_card enable row level security;
alter table app.glance_send enable row level security;
revoke all on app.glance_phone, app.glance_card, app.glance_send from public, anon, authenticated;

-- the running card of a phone is over: why goes on the card, the phone's slot is free
create function app.glance_over(p_token text, p_why text) returns void
language sql security definer set search_path = app, pg_temp as $$
  update app.glance_card c set ended_at = now(), ended = p_why from app.glance_phone g where g.token = p_token and c.token = g.token and c.key = g.key and c.ended_at is null;
  update app.glance_phone set activity = null, activity_token = null, activity_at = null, key = null, said = null where token = p_token;
$$;

-- p: who, token, platform, app, start (or null), draws (false: the phone does not keep the card's drawing code, so none is started)
create function app.glance_phone_put(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare
  v_token text := btrim(coalesce(p ->> 'token', ''));
  v_who   text := p ->> 'who';
  v_draws boolean := coalesce((p ->> 'draws')::boolean, true);
  v_start text := lower(nullif(p ->> 'start', ''));
  v_old   text;
  g       app.glance_phone;
begin
  if coalesce(p ->> 'platform', '') not in ('ios', 'android') or length(v_token) < 20 or v_token ~ '\s' or coalesce(v_who, '') !~ '^[a-z][a-z_]{1,19}:\S' then
    raise exception 'This phone could not be set up. Update the app and try again.' using errcode = '22023';
  end if;
  if v_start !~ '^[0-9a-f]{20,}$' or length(v_start) > 600 then v_start := null; end if;
  select who into v_old from app.glance_phone where token = v_token for update;
  -- another person signed in on the phone: the cards of the one before are not theirs
  if v_old is distinct from v_who then delete from app.glance_phone where token = v_token; end if;
  insert into app.glance_phone as t (token, who, platform, app, start_token) values (v_token, v_who, p ->> 'platform', left(p ->> 'app', 40), case when v_draws then v_start end)
  on conflict (token) do update set platform = excluded.platform, app = excluded.app, opened_at = now(),
    -- the app hands the start token over when Apple gives it, which is not at every open
    start_token = case when v_draws then coalesce(excluded.start_token, t.start_token) end
  returning * into g;
  if g.activity_at < now() - interval '8 hours' then perform app.glance_over(v_token, 'eight_hours'); g.key := null; end if;
  return jsonb_build_object('showing', g.key, 'seen', (select coalesce(jsonb_agg(c.key order by c.given_at), '[]'::jsonb) from app.glance_card c where c.token = v_token));
end $$;

-- p: who, token, and either {key, activity, live} (the card runs; `live` is Apple's token, which can come later) or {over: 'swiped'} (it is not on
-- the phone any more) or {over: 'done'} (the app ended it: nothing is in progress)
create function app.glance_card_put(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare
  g      app.glance_phone;
  v_key  text := p ->> 'key';
  v_id   text := left(p ->> 'activity', 80);
  v_live text := lower(nullif(p ->> 'live', ''));
begin
  select * into g from app.glance_phone where token = p ->> 'token' and who = p ->> 'who' for update;
  if g.token is null then return jsonb_build_object('ok', false); end if;
  if p ->> 'over' in ('swiped', 'done') then
    perform app.glance_over(g.token, p ->> 'over');
    return jsonb_build_object('ok', true);
  end if;
  if coalesce(v_key, '') !~ '^[a-z][a-z_]{1,23}:[A-Za-z0-9-]{1,64}$' or coalesce(v_id, '') = '' or v_live !~ '^[0-9a-f]{20,}$' or length(v_live) > 600 then
    raise exception 'This card could not be kept.' using errcode = '22023';
  end if;
  insert into app.glance_card (token, key) values (g.token, v_key) on conflict do nothing;
  update app.glance_phone set key = v_key, said = case when key = v_key and activity = v_id then said end, activity = v_id,
    activity_token = coalesce(v_live, case when activity = v_id then activity_token end),
    -- a card the server started has no token until the app has seen it: its 8 hours began when it was sent
    activity_at = case when activity = v_id or (activity is null and key = v_key) then coalesce(activity_at, now()) else now() end
  where token = g.token;
  return jsonb_build_object('ok', true);
end $$;

create function app.glance_phone_drop(p_who text, p_token text) returns void
language sql security definer set search_path = app, pg_temp as $$ delete from app.glance_phone where token = p_token and who = coalesce(p_who, who) $$;

create function app.glance_nudge(p_who text) returns void
language sql security definer set search_path = app, pg_temp as $$ update app.glance_phone set checked_at = null where who = p_who and platform = 'ios' and checked_at is not null $$;

create function app.glance_due(p_limit integer default 100) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare v jsonb;
begin
  -- signed out (here, elsewhere or without a connection) or run out: the phone gets no card, also when the app was not opened since
  delete from app.glance_phone g where opened_at < now() - interval '90 days'
    or (session is not null and not exists (select 1 from zil.customer_sessions s where s.token_hash = g.session and s.ended_at is null and s.expires_at > now()));
  delete from app.glance_send where at < now() - interval '14 days';
  perform app.glance_over(token, 'eight_hours') from app.glance_phone where activity_at < now() - interval '8 hours';
  with due as (
    select token from app.glance_phone
     where platform = 'ios' and (start_token is not null or activity_token is not null) and (checked_at is null or checked_at < now() - interval '5 minutes')
     order by checked_at nulls first limit least(greatest(coalesce(p_limit, 100), 1), 500) for update skip locked),
  u as (update app.glance_phone g set checked_at = now() from due where g.token = due.token returning g.*)
  select coalesce(jsonb_agg(jsonb_build_object('token', u.token, 'who', u.who, 'app', u.app, 'start', u.start_token, 'activity', u.activity_token, 'activity_at', u.activity_at,
           'key', u.key, 'hash', u.said, 'seen', (select coalesce(jsonb_agg(c.key), '[]'::jsonb) from app.glance_card c where c.token = u.token)) order by u.token), '[]'::jsonb)
    into v from u;
  return v;
end $$;

-- p: [{token, event, key, hash, outcome, error}] (kit glance runLive)
create function app.glance_result(p jsonb) returns integer
language plpgsql security definer set search_path = app, pg_temp as $$
declare r jsonb; n integer := 0; v_token text; v_event text; v_out text;
begin
  for r in select * from jsonb_array_elements(coalesce(p, '[]'::jsonb)) loop
    v_token := r ->> 'token'; v_event := r ->> 'event'; v_out := r ->> 'outcome';
    continue when not exists (select 1 from app.glance_phone where token = v_token);
    insert into app.glance_send (token, event, key, outcome, error) values (v_token, v_event, left(coalesce(r ->> 'key', ''), 100), v_out, left(r ->> 'error', 300));
    n := n + 1;
    continue when v_out = 'retry'; -- our side or an outage: nothing changed, the next look tries again
    if v_event = 'start' then
      -- a refused start is not repeated either; the phone's start token goes only when Apple no longer knows it
      insert into app.glance_card (token, key, ended_at, ended) values (v_token, r ->> 'key', case when v_out <> 'sent' then now() end, case when v_out <> 'sent' then 'refused' end) on conflict do nothing;
      if v_out = 'sent' then update app.glance_phone set key = r ->> 'key', said = r ->> 'hash', activity = null, activity_token = null, activity_at = now() where token = v_token;
      elsif v_out = 'gone' then update app.glance_phone set start_token = null where token = v_token; end if;
    elsif v_out <> 'sent' then
      perform app.glance_over(v_token, 'swiped'); -- Apple no longer knows the card: it was swiped away or it ended
    elsif v_event = 'end' then
      perform app.glance_over(v_token, 'done');
    else
      insert into app.glance_card (token, key) values (v_token, r ->> 'key') on conflict do nothing;
      update app.glance_phone set key = r ->> 'key', said = r ->> 'hash' where token = v_token;
    end if;
  end loop;
  return n;
end $$;
revoke all on function app.glance_over(text, text), app.glance_phone_put(jsonb), app.glance_card_put(jsonb), app.glance_phone_drop(text, text), app.glance_nudge(text), app.glance_due(integer), app.glance_result(jsonb) from public, anon, authenticated;

-- p: customer_id or staff_id (from the sign-in, never from the phone's own words), token, platform, app, start, draws. A staff phone gets no card.
create function app.glance_open(p jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  v_who text := case when nullif(p ->> 'staff_id', '') is not null then 'staff:' || (p ->> 'staff_id')::uuid when nullif(p ->> 'customer_id', '') is not null then 'customer:' || (p ->> 'customer_id')::uuid end;
  a jsonb := '{"showing": null, "seen": []}';
begin
  if v_who is null then raise exception 'Sign in to continue.' using errcode = 'P0001'; end if;
  if nullif(p ->> 'token', '') is not null then
    a := app.glance_phone_put(p || jsonb_build_object('who', v_who, 'draws', coalesce((p ->> 'draws')::boolean, true) and v_who like 'customer:%'));
    update app.glance_phone set session = nullif(p ->> 'session', '') where token = btrim(p ->> 'token');
    delete from app.glance_phone where token in (select token from app.glance_phone where who = v_who order by opened_at desc, token offset 10);
  end if;
  return a || jsonb_build_object('facts', app.glance_facts(v_who));
end $$;

-- What is next for one person, as numbers, days and states. The minute tick asks with no sign-in to stop it, so a person whose access ended gets nothing.
create function app.glance_facts(p_who text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_id uuid := split_part(p_who, ':', 2)::uuid; v_role text; v_shop uuid; v_email text; v_today date := (now() at time zone 'America/Toronto')::date; t jsonb;
begin
  if p_who like 'staff:%' then
    select role into v_role from app.staff where id = v_id and active and suspended_at is null;
    if v_role is null then return '{"kind": "none"}'; end if;
    perform set_config('app.staff_role', v_role, true), set_config('app.staff_id', v_id::text, true);
    t := app.staff_today(v_id);
    return jsonb_build_object('kind', 'staff', 'queues', t -> 'queues', 'todos', jsonb_array_length(t -> 'todos'));
  end if;
  select email into v_email from zil.customers where id = v_id and deleted_at is null;
  if v_email is null then return '{"kind": "none"}'; end if;
  v_shop := app.shop_of(v_id);
  if v_shop is not null then
    return jsonb_build_object('kind', 'shop',
      'late', (select count(*) from zil.fulfilment_jobs where shop_id = v_shop and ship_due < v_today and status not in ('shipped', 'delivered', 'cancelled')),
      'jobs', (select coalesce(jsonb_agg(jsonb_build_object('id', j.id, 'number', j.number, 'status', j.status, 'due', j.ship_due) order by j.ship_due nulls last, j.created_at), '[]'::jsonb)
        from (select * from zil.fulfilment_jobs where shop_id = v_shop and status not in ('unrouted', 'shipped', 'delivered', 'cancelled')
          -- today's jobs are always among the six: a card is made from them
          order by (ship_due is not distinct from v_today) desc, ship_due nulls last, created_at limit 6) j));
  end if;
  return jsonb_build_object('kind', 'customer',
    'orders', (select coalesce(jsonb_agg(to_jsonb(x) - 'rank' order by x.rank, x.due nulls last), '[]'::jsonb) from (
      select o.id, o.number, o.status, o.expected_to as due, f.waiting as proof, case when f.waiting then 0 when o.status = 'new' then 1 when o.status = 'shipped' then 2 else 3 end as rank
        from zil.orders o cross join lateral (select exists (select 1 from zil.order_proofs p where p.order_id = o.id and p.status = 'sent') as waiting) f
       where o.customer_id = v_id and (o.status in ('paid', 'in_production', 'shipped') or (o.status = 'new' and o.created_at > now() - interval '14 days'))
       order by rank, o.expected_to nulls last, o.created_at limit 6) x),
    'quotes', (select coalesce(jsonb_agg(jsonb_build_object('number', q.number, 'token', q.token) order by q.expires_at), '[]'::jsonb)
      from (select number, token, expires_at from zil.quotes where email = v_email and status = 'sent' and expires_at > now() order by expires_at limit 3) q));
end $$;

-- an order or a job changed: its person's phones are looked at on the next minute
create function app.glance_on_order() returns trigger
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  perform app.glance_nudge('customer:' || new.customer_id);
  return null;
end $$;
create trigger glance_on_order after update of status, expected_to on zil.orders for each row
  when (new.status is distinct from old.status or new.expected_to is distinct from old.expected_to) execute function app.glance_on_order();
create function app.glance_on_job() returns trigger
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  perform app.glance_nudge('customer:' || c.id) from zil.print_shop_members m join zil.customers c on c.email = m.email where m.shop_id in (new.shop_id, old.shop_id);
  return null;
end $$;
create trigger glance_on_job after update of status, ship_due, shop_id on zil.fulfilment_jobs for each row
  when (new.status is distinct from old.status or new.ship_due is distinct from old.ship_due or new.shop_id is distinct from old.shop_id) execute function app.glance_on_job();
revoke all on function app.glance_open(jsonb), app.glance_facts(text), app.glance_on_order(), app.glance_on_job(), app.glance_over(text, text), app.glance_nudge(text), app.glance_phone_put(jsonb) from public, anon, authenticated, service_role;
grant execute on function app.glance_open(jsonb), app.glance_facts(text), app.glance_card_put(jsonb), app.glance_phone_drop(text, text), app.glance_due(integer), app.glance_result(jsonb) to service_role;

update app.schema_marker set version = 123, applied_at = now();
