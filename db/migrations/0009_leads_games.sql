-- Leads (quote requests, contact, supplier applications, game claims), their alerts, marketing consent for Zillions only,
-- and the discount game. Leads build on the kit's app.lead. The game is from CarmaCars 0069_discount_games and
-- 0081_games_timing_booking: the prize is drawn by the database before the game starts, every play wins, the claim needs a
-- first name and an email, the marketing box starts unticked, the code is single use and one per email. Changed: prizes
-- come off the order subtotal (no rental days), settings live in zil.settings key 'game'.

alter table app.lead
  add column kind text not null default 'contact' check (kind in ('quote', 'contact', 'supplier', 'game', 'checkout')),
  add column detail jsonb not null default '{}'::jsonb,
  add column tenant_id uuid references zil.tenants (id),
  add column customer_id uuid references zil.customers (id),
  add column assigned_at timestamptz,
  add column last_contact_at timestamptz,
  add column next_step text check (next_step is null or length(next_step) <= 300),
  add column value_cents bigint check (value_cents is null or value_cents >= 0),
  add column alerted_at timestamptz,
  add column waiting_alerted_at timestamptz,
  add column updated_at timestamptz not null default now();
create index lead_owner on app.lead (owner_id);
create index lead_tenant on app.lead (tenant_id);
create index lead_customer on app.lead (customer_id);
create index lead_created on app.lead (created_at desc, id);
create index lead_unassigned on app.lead (created_at) where owner_id is null and status = 'new';

create table zil.lead_notes (
  id        bigint generated always as identity primary key,
  lead_id   uuid not null references app.lead (id) on delete cascade,
  staff_id  uuid references app.staff (id) on delete set null,
  at        timestamptz not null default now(),
  note      text not null check (length(note) between 1 and 2000)
);
create index lead_notes_lead on zil.lead_notes (lead_id, at desc);
create index lead_notes_staff on zil.lead_notes (staff_id);

-- One-click unsubscribe tokens: one per address, for Zillions marketing only.
create table zil.unsubscribe_tokens (
  token      text primary key check (length(token) >= 32),
  email      text not null unique check (email = lower(email)),
  created_at timestamptz not null default now()
);

create table zil.promo_codes (
  code         text primary key check (code ~ '^[A-Z0-9]{6,16}$'),
  percent_bps  integer check (percent_bps between 1 and 5000),
  amount_cents bigint check (amount_cents between 100 and 100000),
  max_discount_cents bigint check (max_discount_cents > 0),
  min_subtotal_cents bigint not null default 0,
  email        text check (email = lower(email)),
  expires_at   timestamptz not null,
  used_at      timestamptz,
  used_order_id uuid references zil.orders (id) on delete set null,
  source       text not null default 'game',
  created_at   timestamptz not null default now(),
  check ((percent_bps is null) <> (amount_cents is null))
);
create index promo_codes_order on zil.promo_codes (used_order_id);
create unique index promo_codes_one_game_per_email on zil.promo_codes (email) where source = 'game';

create table zil.game_plays (
  token      text primary key check (token ~ '^[0-9a-f]{64}$'),
  visitor    text not null,
  kind       text not null check (kind in ('wheel', 'scratch', 'cups')),
  prize      jsonb not null,
  path       text,
  created_at timestamptz not null default now(),
  revealed_at timestamptz,
  claimed_at timestamptz,
  lead_id    uuid references app.lead (id) on delete set null,
  code       text references zil.promo_codes (code) on delete set null
);
create index game_plays_visitor on zil.game_plays (visitor, created_at desc);
create index game_plays_lead on zil.game_plays (lead_id);
create index game_plays_code on zil.game_plays (code);

do $$
declare t text;
begin
  foreach t in array array['lead_notes', 'unsubscribe_tokens', 'promo_codes', 'game_plays'] loop
    execute format('alter table zil.%I enable row level security', t);
    execute format('revoke all on zil.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- ---------------------------------------------------------------- consent (Zillions only)
create function app.consent_set(p_email text, p_phone text, p_granted boolean, p_basis text default 'express') returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_email is not null then
    insert into app.contact_consent (email, brand_id, channel, status, basis) values (lower(p_email), 'zillions', 'email', case when p_granted then 'granted' else 'withdrawn' end, p_basis);
  end if;
  if app.e164(p_phone) is not null then
    insert into app.contact_consent (phone, brand_id, channel, status, basis) values (app.e164(p_phone), 'zillions', 'text', case when p_granted then 'granted' else 'withdrawn' end, p_basis);
  end if;
end $$;
create index contact_consent_email on app.contact_consent (email, brand_id, channel, at desc);

create function app.may_market_email(p_email text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select status = 'granted' from app.contact_consent where email = lower(p_email) and brand_id = 'zillions' and channel = 'email' order by at desc, id desc limit 1), false)
     and not exists (select 1 from app.email_suppression where address = lower(p_email)) $$;

create function app.unsubscribe_token(p_email text) returns text
language plpgsql security definer set search_path = '' as $$
declare v text;
begin
  insert into zil.unsubscribe_tokens (token, email) values (encode(public.gen_random_bytes(24), 'hex'), lower(p_email)) on conflict (email) do nothing;
  select token into v from zil.unsubscribe_tokens where email = lower(p_email);
  return v;
end $$;

-- One click: withdraws Zillions marketing consent for the address. Transactional mail about an order still goes.
create function app.unsubscribe(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v text;
begin
  select email into v from zil.unsubscribe_tokens where token = p_token;
  if v is null then return jsonb_build_object('ok', false); end if;
  perform app.consent_set(v, null, false);
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------- leads
create function app.lead_json(l app.lead) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', l.id, 'created_at', l.created_at, 'kind', l.kind, 'status', l.status, 'source', l.source, 'name', l.name, 'email', l.email, 'phone', l.phone,
    'message', l.message, 'detail', l.detail, 'path', l.path, 'owner_id', l.owner_id, 'owner_name', (select name from app.staff s where s.id = l.owner_id),
    'last_contact_at', l.last_contact_at, 'next_step', l.next_step, 'value_cents', l.value_cents, 'customer_id', l.customer_id,
    'notes', (select coalesce(jsonb_agg(jsonb_build_object('at', n.at, 'note', n.note, 'by', (select name from app.staff s where s.id = n.staff_id)) order by n.at desc), '[]'::jsonb) from zil.lead_notes n where n.lead_id = l.id))
$$;

-- Every public form lands here. p: { kind, name, email, phone, message, detail, path, visitor, source, tenant_id, marketing }.
-- The same person sending the same kind again within a day updates their open lead instead of making a second one.
create function app.lead_create(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_kind text := coalesce(p ->> 'kind', 'contact');
  v_email text := lower(nullif(trim(p ->> 'email'), ''));
  v_phone text := app.e164(p ->> 'phone');
  v_name text := nullif(trim(p ->> 'name'), '');
  v_missing text[] := '{}';
  v_lead app.lead; v_customer uuid; v_new boolean := false;
  v_vars jsonb;
begin
  if v_name is null then v_missing := array_append(v_missing, 'your name'); end if;
  if v_email is null or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then v_missing := array_append(v_missing, 'a valid email address'); end if;
  if nullif(trim(p ->> 'phone'), '') is not null and v_phone is null then v_missing := array_append(v_missing, 'a phone number with area code'); end if;
  if v_kind = 'quote' then
    if nullif(p #>> '{detail,product_type}', '') is null then v_missing := array_append(v_missing, 'the product'); end if;
    if coalesce((p #>> '{detail,quantity}')::integer, 0) < 1 then v_missing := array_append(v_missing, 'the quantity'); end if;
  elsif v_kind = 'contact' then
    if coalesce(length(trim(p ->> 'message')), 0) < 5 then v_missing := array_append(v_missing, 'your message'); end if;
  elsif v_kind = 'supplier' then
    if nullif(trim(p #>> '{detail,business_name}'), '') is null then v_missing := array_append(v_missing, 'the business name'); end if;
    if nullif(trim(p #>> '{detail,location}'), '') is null then v_missing := array_append(v_missing, 'where the shop is'); end if;
  end if;
  if cardinality(v_missing) > 0 then return jsonb_build_object('ok', false, 'missing', to_jsonb(v_missing)); end if;

  v_customer := app.customer_upsert(v_email, v_name, v_phone);
  select * into v_lead from app.lead where email = v_email and kind = v_kind and status = 'new' and created_at > now() - interval '1 day' order by created_at desc limit 1 for update;
  if found then
    update app.lead set name = v_name, phone = coalesce(v_phone, phone), message = coalesce(nullif(trim(p ->> 'message'), ''), message), detail = detail || coalesce(p -> 'detail', '{}'::jsonb),
      updated_at = now() where id = v_lead.id returning * into v_lead;
  else
    insert into app.lead (name, email, phone, message, source, path, visitor, kind, detail, tenant_id, customer_id, brand_id, value_cents)
    values (v_name, v_email, v_phone, left(nullif(trim(p ->> 'message'), ''), 4000), coalesce(nullif(p ->> 'source', ''), 'website'), left(p ->> 'path', 300), p ->> 'visitor', v_kind,
      coalesce(p -> 'detail', '{}'::jsonb), (select id from zil.tenants where id::text = p ->> 'tenant_id'), v_customer, 'zillions', (p #>> '{detail,estimate_high_cents}')::bigint)
    returning * into v_lead;
    v_new := true;
  end if;
  if (p ->> 'marketing')::boolean is true then perform app.consent_set(v_email, v_phone, true, 'express'); end if;

  if v_new then
    v_vars := jsonb_build_object('lead_id', v_lead.id, 'first_name', split_part(v_name, ' ', 1), 'kind', v_kind, 'summary',
      case v_kind when 'quote' then coalesce(p #>> '{detail,quantity}', '') || ' x ' || coalesce(p #>> '{detail,product_type}', 'product') || coalesce(', ' || replace(p #>> '{detail,method}', '_', ' '), '')
                  when 'supplier' then 'Print shop application: ' || coalesce(p #>> '{detail,business_name}', '')
                  else 'Message from the contact form' end,
      'estimate', case when p #>> '{detail,estimate_low_cents}' is not null then app.money((p #>> '{detail,estimate_low_cents}')::bigint) || ' to ' || app.money((p #>> '{detail,estimate_high_cents}')::bigint) end);
    if v_kind <> 'game' then
      perform app.email_enqueue('customer_request_received', v_email, v_vars, 'transactional', 'lead_rx:' || v_lead.id);
      perform app.email_staff('staff_quote_request_new', v_vars, 'lead_new:' || v_lead.id);
    end if;
    perform app.activity_add('created', 'lead', v_lead.id::text, 'New ' || case v_kind when 'quote' then 'quote request' when 'supplier' then 'print shop application' when 'game' then 'discount game claim' else 'contact message' end, '/staff/leads/' || v_lead.id);
    perform app.live_bump(array['leads']);
  end if;
  return jsonb_build_object('ok', true, 'id', v_lead.id, 'new', v_new);
end $$;

-- The minute tick: a new lead nobody took after the set minutes raises an alert for every active staff member and one
-- email to the team inbox; a lead still waiting after the set hours raises it once more.
create function app.leads_unassigned_alert() returns integer
language plpgsql security definer set search_path = '' as $$
declare s jsonb := app.setting('lead'); l app.lead; n integer := 0;
begin
  for l in select * from app.lead where owner_id is null and status = 'new' and alerted_at is null and created_at <= now() - make_interval(mins => (s ->> 'unassigned_minutes')::integer) for update skip locked loop
    insert into app.alert (staff_id, code, tier, title, body, url, grp)
    select st.id, 'lead_unassigned', 'urgent', 'A lead is waiting for an owner', 'Nobody has taken this ' || replace(l.kind, '_', ' ') || ' lead yet.', '/staff/leads/' || l.id, 'leads' from app.staff st where st.active;
    update app.lead set alerted_at = now() where id = l.id;
    n := n + 1;
  end loop;
  for l in select * from app.lead where owner_id is null and status = 'new' and alerted_at is not null and waiting_alerted_at is null and created_at <= now() - make_interval(hours => (s ->> 'waiting_hours')::integer) for update skip locked loop
    perform app.email_staff('staff_request_waiting', jsonb_build_object('lead_id', l.id, 'kind', l.kind, 'hours', (s ->> 'waiting_hours')::integer), 'lead_wait:' || l.id);
    update app.lead set waiting_alerted_at = now() where id = l.id;
    n := n + 1;
  end loop;
  if n > 0 then perform app.live_bump(array['alerts']); end if;
  return n;
end $$;

create function app.lead_assign(p_lead uuid, p_owner uuid, p_by uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if p_owner is not null and not exists (select 1 from app.staff where id = p_owner and active) then raise exception 'That person is not an active staff member.' using errcode = '22023'; end if;
  update app.lead set owner_id = p_owner, assigned_at = case when p_owner is null then null else now() end, updated_at = now() where id = p_lead;
  if not found then raise exception 'That lead does not exist.' using errcode = '22023'; end if;
  update app.alert set read_at = now() where code = 'lead_unassigned' and url = '/staff/leads/' || p_lead and read_at is null;
  perform app.activity_add('assigned', 'lead', p_lead::text, 'A lead was assigned', '/staff/leads/' || p_lead, p_by);
  perform app.live_bump(array['leads', 'alerts']);
  return jsonb_build_object('ok', true);
end $$;

create function app.lead_note(p_lead uuid, p_note text, p_by uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(length(trim(p_note)), 0) = 0 then raise exception 'Write the note first.' using errcode = '22023'; end if;
  if length(p_note) > 2000 then raise exception 'Keep the note under 2,000 characters.' using errcode = '22023'; end if;
  insert into zil.lead_notes (lead_id, staff_id, note) values (p_lead, p_by, trim(p_note));
  update app.lead set last_contact_at = now(), updated_at = now() where id = p_lead;
  perform app.live_bump(array['leads']);
  return jsonb_build_object('ok', true);
end $$;

create function app.lead_status(p_lead uuid, p_status text, p_by uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if p_status not in ('new', 'contacted', 'won', 'lost', 'spam') then raise exception 'Choose a status from the list.' using errcode = '22023'; end if;
  update app.lead set status = p_status, updated_at = now(), last_contact_at = case when p_status = 'contacted' then now() else last_contact_at end where id = p_lead;
  if not found then raise exception 'That lead does not exist.' using errcode = '22023'; end if;
  perform app.activity_add('status', 'lead', p_lead::text, 'A lead was marked ' || p_status, '/staff/leads/' || p_lead, p_by);
  perform app.live_bump(array['leads']);
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------- promo codes and the discount game
create function app.promo_check(p_code text, p_subtotal_cents bigint, p_email text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare c zil.promo_codes; v bigint;
begin
  select * into c from zil.promo_codes where code = upper(trim(p_code));
  if not found then return jsonb_build_object('ok', false, 'message', 'That code is not valid.'); end if;
  if c.used_at is not null then return jsonb_build_object('ok', false, 'message', 'That code was already used.'); end if;
  if c.expires_at < now() then return jsonb_build_object('ok', false, 'message', 'That code has expired.'); end if;
  if p_subtotal_cents < c.min_subtotal_cents then return jsonb_build_object('ok', false, 'message', 'That code needs an order of ' || app.money(c.min_subtotal_cents) || ' or more.'); end if;
  v := case when c.percent_bps is not null then least(round(p_subtotal_cents * c.percent_bps / 10000.0)::bigint, coalesce(c.max_discount_cents, p_subtotal_cents)) else c.amount_cents end;
  return jsonb_build_object('ok', true, 'code', c.code, 'discount_cents', least(v, p_subtotal_cents));
end $$;

create function app.promo_use(p_code text, p_order uuid) returns void
language sql security definer set search_path = '' as $$
  update zil.promo_codes set used_at = now(), used_order_id = p_order where code = upper(trim(p_code)) and used_at is null $$;

create function app.game_prize_label(p jsonb) returns text
language sql immutable set search_path = '' as $$
  select case when p ? 'percent_bps' then trim(to_char((p ->> 'percent_bps')::numeric / 100, 'FM990.##'), '.') || '% off your order'
              else app.money((p ->> 'amount_cents')::bigint) || ' off an order of ' || app.money(coalesce((p ->> 'min_subtotal_cents')::bigint, 0)) || ' or more' end $$;

-- The prize is drawn here, before the game is shown; the game only reveals it. One open play per visitor a day.
create function app.game_start(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  g jsonb := app.setting('game'); v_vis text := p ->> 'visitor'; v_play zil.game_plays; v_prize jsonb; x jsonb;
  v_total numeric := 0; v_r numeric; v_acc numeric := 0;
  v_kinds text[] := array['wheel', 'scratch', 'cups'];
begin
  if not coalesce((g ->> 'enabled')::boolean, false) or coalesce(v_vis, '') = '' then return jsonb_build_object('ok', false, 'reason', 'off'); end if;
  select * into v_play from zil.game_plays where visitor = v_vis and created_at > now() - interval '1 day' order by created_at desc limit 1;
  if found then
    if v_play.claimed_at is not null then return jsonb_build_object('ok', false, 'reason', 'claimed'); end if;
    return jsonb_build_object('ok', true, 'token', v_play.token, 'kind', v_play.kind, 'prize', v_play.prize || jsonb_build_object('label', app.game_prize_label(v_play.prize)),
      'prizes', (select jsonb_agg(app.game_prize_label(e.value)) from jsonb_array_elements(g -> 'prizes') e), 'valid_days', (g ->> 'code_valid_days')::integer);
  end if;
  select sum((e.value ->> 'weight')::numeric) into v_total from jsonb_array_elements(g -> 'prizes') e;
  v_r := random() * v_total;
  for x in select value from jsonb_array_elements(g -> 'prizes') loop
    v_acc := v_acc + (x ->> 'weight')::numeric; v_prize := x;
    exit when v_r < v_acc;
  end loop;
  insert into zil.game_plays (token, visitor, kind, prize, path)
  values (encode(public.gen_random_bytes(32), 'hex'), v_vis, v_kinds[1 + floor(random() * 3)::integer], v_prize - 'weight', left(p ->> 'path', 300)) returning * into v_play;
  return jsonb_build_object('ok', true, 'token', v_play.token, 'kind', v_play.kind, 'prize', v_play.prize || jsonb_build_object('label', app.game_prize_label(v_play.prize)),
    'prizes', (select jsonb_agg(app.game_prize_label(e.value)) from jsonb_array_elements(g -> 'prizes') e), 'valid_days', (g ->> 'code_valid_days')::integer);
end $$;

-- The claim: first name and email (phone optional), marketing only when ticked. Creates the code, the lead and the email.
create function app.game_claim(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  g jsonb := app.setting('game'); v_play zil.game_plays; v_email text := lower(nullif(trim(p ->> 'email'), '')); v_name text := nullif(trim(p ->> 'first_name'), '');
  v_code text; v_lead jsonb; v_exp timestamptz; v_missing text[] := '{}';
begin
  select * into v_play from zil.game_plays where token = p ->> 'token' for update;
  if not found or v_play.created_at < now() - interval '1 day' then return jsonb_build_object('ok', false, 'message', 'This game has ended. Reload the page.'); end if;
  if v_play.claimed_at is not null then return jsonb_build_object('ok', false, 'message', 'This prize was already claimed.'); end if;
  if v_name is null then v_missing := array_append(v_missing, 'your first name'); end if;
  if v_email is null or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then v_missing := array_append(v_missing, 'a valid email address'); end if;
  if nullif(trim(p ->> 'phone'), '') is not null and app.e164(p ->> 'phone') is null then v_missing := array_append(v_missing, 'a phone number with area code'); end if;
  if cardinality(v_missing) > 0 then return jsonb_build_object('ok', false, 'missing', to_jsonb(v_missing)); end if;
  if exists (select 1 from zil.promo_codes where email = v_email and source = 'game') then return jsonb_build_object('ok', false, 'message', 'A code was already sent to this email address. Check your inbox.'); end if;
  v_exp := now() + make_interval(days => (g ->> 'code_valid_days')::integer);
  loop
    v_code := 'Z' || upper(substr(translate(encode(public.gen_random_bytes(8), 'base64'), '+/=OIl01', ''), 1, 7));
    exit when length(v_code) = 8 and not exists (select 1 from zil.promo_codes where code = v_code);
  end loop;
  v_code := upper(v_code);
  insert into zil.promo_codes (code, percent_bps, amount_cents, max_discount_cents, min_subtotal_cents, email, expires_at)
  values (v_code, (v_play.prize ->> 'percent_bps')::integer, (v_play.prize ->> 'amount_cents')::bigint, case when v_play.prize ? 'percent_bps' then (g ->> 'max_discount_cents')::bigint end,
    coalesce((v_play.prize ->> 'min_subtotal_cents')::bigint, 0), v_email, v_exp);
  v_lead := app.lead_create(jsonb_build_object('kind', 'game', 'name', v_name, 'email', v_email, 'phone', p ->> 'phone', 'path', v_play.path, 'visitor', v_play.visitor, 'source', 'game',
    'marketing', (p ->> 'marketing')::boolean is true, 'detail', jsonb_build_object('prize', app.game_prize_label(v_play.prize), 'code', v_code)));
  update zil.game_plays set claimed_at = now(), revealed_at = coalesce(revealed_at, now()), code = v_code, lead_id = (v_lead ->> 'id')::uuid where token = v_play.token;
  perform app.email_enqueue('customer_game_code', v_email, jsonb_build_object('first_name', v_name, 'code', v_code, 'prize', app.game_prize_label(v_play.prize),
    'expires', to_char(v_exp, 'FMMonth FMDD, YYYY')), 'transactional', 'game:' || v_play.token);
  return jsonb_build_object('ok', true, 'code', v_code, 'prize', app.game_prize_label(v_play.prize), 'expires', to_char(v_exp, 'FMMonth FMDD, YYYY'));
end $$;

update app.schema_marker set version = 9, applied_at = now();
