-- Customer sign-in (email link, own sessions), staff rows from the hub SSO, visitors, and the staff read models.
-- New for Zillions: the existing site used the shared Supabase project for sign-in; here a customer signs in with a
-- one-time link sent to their email, and the session is a random token whose hash is stored.

create table zil.sign_in_tokens (
  token_hash text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
  email      text not null check (email = lower(email)),
  next_path  text,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at    timestamptz
);
create index sign_in_tokens_email on zil.sign_in_tokens (email, created_at desc);
create table zil.customer_sessions (
  token_hash  text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
  customer_id uuid not null references zil.customers (id) on delete cascade,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null,
  ended_at    timestamptz
);
create index customer_sessions_customer on zil.customer_sessions (customer_id);
alter table zil.sign_in_tokens enable row level security;
alter table zil.customer_sessions enable row level security;
revoke all on zil.sign_in_tokens, zil.customer_sessions from public, anon, authenticated;

-- Always answers ok (never says whether the address is known). The server makes the token and passes its hash.
create function app.signin_request(p_email text, p_token_hash text, p_next text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_email text := lower(trim(p_email));
begin
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then return jsonb_build_object('ok', false, 'missing', jsonb_build_array('a valid email address')); end if;
  if (select count(*) from zil.sign_in_tokens where email = v_email and created_at > now() - interval '15 minutes') >= 5 then
    return jsonb_build_object('ok', true, 'sent', false);
  end if;
  insert into zil.sign_in_tokens (token_hash, email, next_path, expires_at) values (p_token_hash, v_email, case when p_next ~ '^/[a-zA-Z0-9_-][a-zA-Z0-9/_-]*$' then p_next end, now() + interval '15 minutes');
  return jsonb_build_object('ok', true, 'sent', true, 'first_name', (select split_part(name, ' ', 1) from zil.customers where email = v_email));
end $$;

create function app.signin_verify(p_token_hash text, p_session_hash text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare t zil.sign_in_tokens; v_customer uuid; v_new boolean;
begin
  update zil.sign_in_tokens set used_at = now() where token_hash = p_token_hash and used_at is null and expires_at > now() returning * into t;
  if not found then return jsonb_build_object('ok', false, 'message', 'This sign-in link has expired or was already used. Ask for a new one.'); end if;
  v_new := not exists (select 1 from zil.customers where email = t.email);
  v_customer := app.customer_upsert(t.email);
  update zil.customers set email_verified = true, updated_at = now() where id = v_customer;
  insert into zil.customer_sessions (token_hash, customer_id, expires_at) values (p_session_hash, v_customer, now() + interval '30 days');
  if v_new then perform app.email_enqueue('customer_account_created', t.email, '{}'::jsonb, 'transactional', 'welcome:' || v_customer);
  else perform app.email_enqueue('account_security_notice', t.email, jsonb_build_object('when', to_char(now() at time zone 'America/Toronto', 'FMMonth FMDD, YYYY at HH24:MI')), 'transactional', 'signin:' || p_session_hash); end if;
  return jsonb_build_object('ok', true, 'customer_id', v_customer, 'next', t.next_path);
end $$;

create function app.session_customer(p_session_hash text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', c.id, 'email', c.email, 'name', c.name)
  from zil.customer_sessions s join zil.customers c on c.id = s.customer_id
  where s.token_hash = p_session_hash and s.ended_at is null and s.expires_at > now() and c.deleted_at is null $$;

create function app.session_end(p_session_hash text) returns void
language sql security definer set search_path = '' as $$ update zil.customer_sessions set ended_at = now() where token_hash = p_session_hash and ended_at is null $$;

create function app.customer_orders(p_customer uuid, p_number text default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(app.order_json(o) order by o.created_at desc), '[]'::jsonb) from zil.orders o
  where o.customer_id = p_customer and o.status <> 'new' and (p_number is null or o.number = p_number) $$;

-- ---------------------------------------------------------------- staff (rows come from the hub SSO)
alter table app.staff add constraint staff_role_known check (role in ('admin', 'sales', 'support', 'production', 'finance'));

create function app.staff_from_sso(p_id uuid, p_email text, p_name text, p_role text, p_owner boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  insert into app.staff (id, email, name, role, owner, last_sign_in_at) values (p_id, lower(p_email), p_name, p_role, p_owner, now())
  on conflict (id) do update set email = excluded.email, name = excluded.name, role = excluded.role, owner = excluded.owner, last_sign_in_at = now();
  insert into app.audit_log (actor, action, subject) values (p_id::text, 'sign_in', 'sso');
  return (select jsonb_build_object('id', id, 'role', role, 'active', active, 'name', name) from app.staff where id = p_id);
end $$;

create function app.staff_state(p_id uuid, p_sid text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('active', coalesce((select active from app.staff where id = p_id), false), 'revoked', exists (select 1 from app.revoked_sessions where sid = p_sid),
    'role', (select role from app.staff where id = p_id), 'name', (select name from app.staff where id = p_id)) $$;

create function app.session_revoke(p_sid text, p_reason text default null) returns void
language sql security definer set search_path = '' as $$
  insert into app.revoked_sessions (sid, reason) values (p_sid, p_reason) on conflict (sid) do nothing $$;

create function app.staff_set_active(p_id uuid, p_active boolean) returns void
language sql security definer set search_path = '' as $$ update app.staff set active = p_active where id = p_id $$;

-- ---------------------------------------------------------------- visitors (first-party beacon)
create function app.track_event(p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(p ->> 'visitor', '') = '' or coalesce(p ->> 'path', '') !~ '^/[^ ]*$' then return; end if;
  insert into app.visitor_signal (visitor, kind, path, referrer, utm, detail, brand_id)
  values (left(p ->> 'visitor', 80), left(coalesce(p ->> 'kind', 'view'), 30), left(p ->> 'path', 500), left(p ->> 'referrer', 300), coalesce(p -> 'utm', '{}'::jsonb), coalesce(p -> 'detail', '{}'::jsonb), 'zillions');
  perform app.live_bump(array['visitors']);
end $$;

-- Intent score per visitor in the last 30 minutes: views 1, product 3, cart 8, checkout 15, quote form 10.
create function app.visitors_live() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('visitor', left(v.visitor, 8), 'pages', v.pages, 'last_path', v.last_path, 'last_at', v.last_at, 'score', v.score,
      'place', v.place, 'source', v.source) order by v.last_at desc), '[]'::jsonb)
  from (select s.visitor, count(*) as pages, max(s.at) as last_at, (array_agg(s.path order by s.at desc))[1] as last_path,
          (array_agg(s.detail ->> 'place' order by s.at desc) filter (where s.detail ? 'place'))[1] as place,
          (array_agg(coalesce(s.utm ->> 'source', s.referrer) order by s.at) filter (where coalesce(s.utm ->> 'source', s.referrer) is not null))[1] as source,
          sum(case when s.kind = 'checkout' then 15 when s.kind = 'quote' then 10 when s.kind = 'cart' then 8 when s.path like '/product/%' then 3 else 1 end) as score
        from app.visitor_signal s where s.at > now() - interval '30 minutes' group by s.visitor order by max(s.at) desc limit 100) v $$;

create function app.visitor_purge() returns integer
language sql security definer set search_path = '' as $$
  with d as (delete from app.visitor_signal where at < now() - interval '90 days' returning 1) select count(*)::integer from d $$;

-- ---------------------------------------------------------------- staff read models
create function app.orders_list(p jsonb default '{}'::jsonb) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('rows', coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'number', o.number, 'status', o.status, 'customer_name', o.customer_name, 'total_cents', o.total_cents,
      'paid_cents', o.paid_cents, 'created_at', o.created_at, 'paid_at', o.paid_at, 'speed_tier', o.speed_tier, 'pieces', o.pieces, 'expected_to', o.expected_to) order by o.created_at desc), '[]'::jsonb))
  from (select x.*, (select sum(quantity) from zil.order_items i where i.order_id = x.id) as pieces from zil.orders x
        where (nullif(p ->> 'status', '') is null and x.status <> 'new' or x.status = p ->> 'status')
        order by x.created_at desc limit least(coalesce((p ->> 'limit')::integer, 100), 200)) o $$;

create function app.order_detail(p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select app.order_json(o) || jsonb_build_object(
    'customer_phone', (select phone from zil.customers c where c.id = o.customer_id),
    'next', (select coalesce(jsonb_agg(t.to_status), '[]'::jsonb) from zil.status_transitions t where t.from_status = o.status and t.to_status not in ('paid', 'refunded')),
    'events', (select coalesce(jsonb_agg(jsonb_build_object('at', e.at, 'kind', e.kind, 'to', e.to_status, 'note', e.note, 'by', (select name from app.staff s where s.id = e.staff_id)) order by e.at desc, e.id desc), '[]'::jsonb)
               from zil.order_events e where e.order_id = o.id))
  from zil.orders o where o.id = p_id $$;

-- Staff move an order along the flow (never to paid or refunded: those come from Stripe). Shipped and delivered email the customer.
create function app.order_status_set(p_id uuid, p_status text, p_by uuid, p_note text default null, p_tracking text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare o zil.orders; v_from text; v_email text;
begin
  if p_status in ('paid', 'refunded', 'new') then raise exception 'Payments and refunds are recorded by the payment provider.' using errcode = '22023'; end if;
  select * into o from zil.orders where id = p_id for update;
  if not found then raise exception 'That order does not exist.' using errcode = '22023'; end if;
  v_from := o.status;
  update zil.orders set status = p_status, tracking = coalesce(nullif(trim(p_tracking), ''), tracking) where id = p_id returning * into o;
  insert into zil.order_events (order_id, kind, from_status, to_status, staff_id, note) values (p_id, 'status', v_from, p_status, p_by, nullif(trim(p_note), ''));
  perform app.activity_add('status', 'order', p_id::text, 'Order ' || o.number || ' moved to ' || replace(p_status, '_', ' '), '/staff/orders/' || p_id, p_by);
  perform app.live_bump(array['orders']);
  return jsonb_build_object('ok', true, 'status', o.status);
end $$;

create function app.order_note(p_id uuid, p_note text, p_by uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(length(trim(p_note)), 0) = 0 then raise exception 'Write the note first.' using errcode = '22023'; end if;
  if length(p_note) > 2000 then raise exception 'Keep the note under 2,000 characters.' using errcode = '22023'; end if;
  if not exists (select 1 from zil.orders where id = p_id) then raise exception 'That order does not exist.' using errcode = '22023'; end if;
  insert into zil.order_events (order_id, kind, staff_id, note) values (p_id, 'note', p_by, trim(p_note));
  perform app.live_bump(array['orders']);
  return jsonb_build_object('ok', true);
end $$;

create function app.leads_list(p jsonb default '{}'::jsonb) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('rows', coalesce(jsonb_agg(app.lead_json(l) - 'notes' order by l.created_at desc), '[]'::jsonb))
  from (select * from app.lead x where (nullif(p ->> 'status', '') is null and x.status not in ('spam') or x.status = p ->> 'status') and (nullif(p ->> 'kind', '') is null or x.kind = p ->> 'kind')
        order by x.created_at desc limit least(coalesce((p ->> 'limit')::integer, 100), 200)) l $$;

create function app.lead_detail(p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$ select app.lead_json(l) from app.lead l where l.id = p_id $$;

create function app.staff_dashboard(p_staff uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'orders_open', (select count(*) from zil.orders where status in ('paid', 'in_production')),
    'orders_today', (select count(*) from zil.orders where paid_at >= date_trunc('day', now() at time zone 'America/Toronto') at time zone 'America/Toronto'),
    'paid_today_cents', (select coalesce(sum(paid_cents), 0) from zil.orders where paid_at >= date_trunc('day', now() at time zone 'America/Toronto') at time zone 'America/Toronto'),
    'leads_new', (select count(*) from app.lead where status = 'new'),
    'leads_unassigned', (select count(*) from app.lead where status = 'new' and owner_id is null),
    'alerts', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'title', a.title, 'body', a.body, 'url', a.url, 'tier', a.tier, 'created_at', a.created_at) order by a.created_at desc), '[]'::jsonb)
               from (select * from app.alert where staff_id = p_staff and read_at is null order by created_at desc limit 50) a),
    'emails_queued', (select count(*) from app.notification_outbox where status = 'queued'),
    'emails_failed', (select count(*) from app.notification_outbox where status = 'failed' and created_at > now() - interval '7 days'),
    'live', (select coalesce(jsonb_object_agg(topic, version), '{}'::jsonb) from app.live_topic))
$$;

create function app.alert_read(p_alert uuid, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  update app.alert set read_at = now() where id = p_alert and staff_id = p_staff and read_at is null;
  perform app.live_bump(array['alerts']);
  return jsonb_build_object('ok', true);
end $$;

create function app.live_versions() returns jsonb
language sql stable security definer set search_path = '' as $$ select coalesce(jsonb_object_agg(topic, version), '{}'::jsonb) from app.live_topic $$;

create function app.settings_all() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('settings', (select jsonb_agg(jsonb_build_object('key', key, 'label', label, 'value', value, 'updated_at', updated_at) order by key) from zil.settings),
    'tax', (select jsonb_agg(to_jsonb(t) order by t.province) from zil.tax_rules t)) $$;

create function app.staff_list() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'role', role, 'active', active, 'last_sign_in_at', last_sign_in_at) order by name), '[]'::jsonb) from app.staff $$;

create function app.audit_recent(p_actor text default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('at', a.at, 'actor', coalesce((select name from app.staff s where s.id::text = a.actor), a.actor), 'action', a.action, 'subject', a.subject) order by a.at desc), '[]'::jsonb)
  from (select * from app.audit_log where p_actor is null or actor = p_actor order by at desc limit 200) a $$;

update app.schema_marker set version = 10, applied_at = now();
