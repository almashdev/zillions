-- R3: quality checks with photos on every print shop job, customer problem reports (claims) with reprints, the print
-- shop's "ask for more" on an application, the shop's "job delivered" note, and print shop updates in the account.
-- See docs/changes/2026-11-15-0034_qc_claims.md.

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- ---------------------------------------------------------------- settings
insert into zil.settings (key, value, label) values
  ('qc', jsonb_build_object(
     'enabled', true,
     'shots', jsonb_build_array(
        jsonb_build_object('code', 'full_piece', 'label', 'a photo of one whole piece, laid flat', 'before', 'printed'),
        jsonb_build_object('code', 'print_closeup', 'label', 'a close-up of the print', 'before', 'printed'),
        jsonb_build_object('code', 'packed', 'label', 'a photo of the order packed, with the shipping label on', 'before', 'shipped')),
     'checks', jsonb_build_array(
        jsonb_build_object('code', 'matches_proof', 'label', 'the print matches the approved proof'),
        jsonb_build_object('code', 'placement', 'label', 'placement and size match the proof'),
        jsonb_build_object('code', 'colours', 'label', 'the ink or thread colours match'),
        jsonb_build_object('code', 'count', 'label', 'the count by size matches the job'))),
   'Quality check on print shop jobs: the photos a shop adds before a step (printed, shipped) and the checks it ticks when a job is printed'),
  ('claims', jsonb_build_object('days_after_delivery', 30, 'photo_required', jsonb_build_array('misprint', 'damaged', 'wrong_item')),
   'Customer problem reports: days after delivery a customer can report a problem, and the kinds that need a photo');

-- ---------------------------------------------------------------- quality check photos
create table zil.job_qc_photos (
  id           uuid primary key default gen_random_uuid(),
  job_id       uuid not null references zil.fulfilment_jobs (id) on delete cascade,
  shot         text not null check (shot ~ '^[a-z][a-z0-9_]{1,39}$'),
  storage_key  text not null check (storage_key ~ '^qc/\d{4}/\d{2}/[0-9a-f-]{36}\.(png|jpg)$'),
  content_type text not null check (content_type in ('image/png', 'image/jpeg')),
  actor        text not null check (actor in ('shop', 'staff')),
  staff_id     uuid references app.staff (id) on delete set null,
  created_at   timestamptz not null default now(),
  unique (job_id, shot)
);
create index job_qc_photos_staff on zil.job_qc_photos (staff_id);

alter table zil.fulfilment_jobs add column qc_checked_at timestamptz;
alter table zil.fulfilment_jobs add column qc_checks jsonb not null default '[]'::jsonb check (jsonb_typeof(qc_checks) = 'array');

-- ---------------------------------------------------------------- claims (a customer reports a problem with a delivered order)
create sequence zil.claim_number_seq start 1001;
create table zil.order_claims (
  id                uuid primary key default gen_random_uuid(),
  number            text not null unique,
  order_id          uuid not null references zil.orders (id) on delete cascade,
  customer_id       uuid references zil.customers (id) on delete set null,
  job_id            uuid references zil.fulfilment_jobs (id) on delete set null,
  kind              text not null check (kind in ('misprint', 'damaged', 'wrong_item', 'missing', 'sizing', 'other')),
  note              text not null check (length(note) between 10 and 2000),
  sizes             jsonb not null default '{}'::jsonb check (jsonb_typeof(sizes) = 'object'),
  pieces            integer not null default 0 check (pieces >= 0),
  status            text not null default 'open' check (status in ('open', 'reprinting', 'reprint_shipped', 'refund_pending', 'resolved', 'declined')),
  fault             text check (fault is null or fault in ('shop', 'provider', 'carrier', 'zillions', 'customer')),
  resolution        text check (resolution is null or length(resolution) <= 2000),
  refund_cents      bigint not null default 0 check (refund_cents >= 0),
  shop_charge_cents bigint not null default 0 check (shop_charge_cents >= 0),
  reprint_job_id    uuid references zil.fulfilment_jobs (id) on delete set null,
  decided_by        uuid references app.staff (id) on delete set null,
  decided_at        timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index order_claims_order on zil.order_claims (order_id, created_at desc);
create index order_claims_customer on zil.order_claims (customer_id);
create index order_claims_job on zil.order_claims (job_id);
create index order_claims_reprint on zil.order_claims (reprint_job_id);
create index order_claims_decided_by on zil.order_claims (decided_by);
create index order_claims_status on zil.order_claims (status, created_at desc);
create unique index order_claims_one_open on zil.order_claims (order_id) where status = 'open';

create table zil.claim_photos (
  id           uuid primary key default gen_random_uuid(),
  claim_id     uuid not null references zil.order_claims (id) on delete cascade,
  storage_key  text not null check (storage_key ~ '^claims/\d{4}/\d{2}/[0-9a-f-]{36}\.(png|jpg)$'),
  content_type text not null check (content_type in ('image/png', 'image/jpeg')),
  created_at   timestamptz not null default now()
);
create index claim_photos_claim on zil.claim_photos (claim_id);

-- a reprint is a second job on the same order line; only the first job of a line is unique
alter table zil.fulfilment_jobs add column reprint_of uuid references zil.fulfilment_jobs (id) on delete set null;
alter table zil.fulfilment_jobs add column claim_id uuid references zil.order_claims (id) on delete set null;
alter table zil.fulfilment_jobs add column reprint_sizes jsonb check (reprint_sizes is null or jsonb_typeof(reprint_sizes) = 'object');
alter table zil.fulfilment_jobs drop constraint fulfilment_jobs_order_item_id_key;
create unique index fulfilment_jobs_first_of_line on zil.fulfilment_jobs (order_item_id) where reprint_of is null;
create index fulfilment_jobs_item on zil.fulfilment_jobs (order_item_id);
create index fulfilment_jobs_reprint_of on zil.fulfilment_jobs (reprint_of);
create index fulfilment_jobs_claim on zil.fulfilment_jobs (claim_id);

do $$
declare t text;
begin
  foreach t in array array['job_qc_photos', 'order_claims', 'claim_photos'] loop
    execute format('alter table zil.%I enable row level security', t);
    execute format('revoke all on zil.%I from public, anon, authenticated, service_role', t);
  end loop;
end $$;
revoke all on sequence zil.claim_number_seq from public, anon, authenticated;

-- ---------------------------------------------------------------- quality check
create function app.qc_steps() returns text[] language sql immutable as $$
  select array['routed', 'blanks_ordered', 'blanks_shipped', 'blanks_received', 'printing', 'printed', 'shipped', 'delivered'] $$;

-- What a job still needs for its quality check: the photos (with the step they come before) and whether the checks are ticked.
create function app.job_qc_json(p_job uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'shots', (select coalesce(jsonb_agg(jsonb_build_object('code', x ->> 'code', 'label', x ->> 'label', 'before', x ->> 'before',
                 'photo_id', f.id, 'at', f.created_at) order by o), '[]'::jsonb)
                from jsonb_array_elements(coalesce(app.setting('qc') -> 'shots', '[]'::jsonb)) with ordinality t(x, o)
                left join zil.job_qc_photos f on f.job_id = p_job and f.shot = x ->> 'code'),
    'checks', coalesce(app.setting('qc') -> 'checks', '[]'::jsonb),
    'checked_at', (select qc_checked_at from zil.fulfilment_jobs where id = p_job),
    'enabled', coalesce((app.setting('qc') ->> 'enabled')::boolean, true)) $$;

-- The gate on a step: every photo due before the steps this move crosses must be in, and the checks must be ticked when the
-- move crosses "printed". Staff may move a job on without them only with a written reason, which goes in the history.
create function app.qc_gate(j zil.fulfilment_jobs, p_to text, p_actor text, p jsonb, p_staff uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare q jsonb := coalesce(app.setting('qc'), '{}'::jsonb); v text[] := app.qc_steps(); v_from integer := array_position(app.qc_steps(), j.status);
  v_to integer := array_position(app.qc_steps(), p_to); v_missing text; v_unticked text; v_waive text := btrim(coalesce(p ->> 'waive', ''));
  v_checks jsonb := case when jsonb_typeof(p -> 'checks') = 'array' then p -> 'checks' else '[]'::jsonb end;
begin
  if not coalesce((q ->> 'enabled')::boolean, true) or v_to is null or v_from is null then return; end if;
  select string_agg(x ->> 'label', ', ' order by o) into v_missing
    from jsonb_array_elements(coalesce(q -> 'shots', '[]'::jsonb)) with ordinality t(x, o)
   where array_position(v, x ->> 'before') > v_from and array_position(v, x ->> 'before') <= v_to
     and not exists (select 1 from zil.job_qc_photos f where f.job_id = j.id and f.shot = x ->> 'code');
  if j.qc_checked_at is null and v_from < array_position(v, 'printed') and v_to >= array_position(v, 'printed') then
    select string_agg(x ->> 'label', ', ' order by o) into v_unticked
      from jsonb_array_elements(coalesce(q -> 'checks', '[]'::jsonb)) with ordinality t(x, o) where not v_checks ? (x ->> 'code');
  end if;
  if (v_missing is not null or v_unticked is not null) then
    if p_actor = 'staff' and length(v_waive) >= 5 then
      perform app.job_event(j.id, 'qc_waived', 'staff', concat_ws(' ', 'Missing: ' || concat_ws('; ', v_missing, v_unticked) || '.', 'Reason: ' || v_waive), p_staff);
    elsif v_missing is not null then
      raise exception 'Add the quality check photo first: %.', v_missing using errcode = '22023';
    else
      raise exception 'Tick every quality check first: %.', v_unticked using errcode = '22023';
    end if;
  end if;
  if j.qc_checked_at is null and v_from < array_position(v, 'printed') and v_to >= array_position(v, 'printed') then
    update zil.fulfilment_jobs set qc_checked_at = now(), qc_checks = v_checks where id = j.id;
    if v_unticked is null then perform app.job_event(j.id, 'qc_passed', p_actor, null, p_staff); end if;
  end if;
end $$;

-- A shop member adds (or replaces) one quality check photo of a job. The server saved the file and built the key.
create function app.shop_qc_add(p_customer uuid, p_job uuid, p_shot text, p_key text, p_type text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare j zil.fulfilment_jobs; v_shop uuid := app.shop_of(p_customer);
begin
  select * into j from zil.fulfilment_jobs where id = p_job and shop_id = v_shop;
  if v_shop is null or not found then raise exception 'That job is not in your list.' using errcode = '42501'; end if;
  return app.qc_add(j, p_shot, p_key, p_type, 'shop', null);
end $$;

create function app.qc_add(j zil.fulfilment_jobs, p_shot text, p_key text, p_type text, p_actor text, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_label text;
begin
  if j.status in ('delivered', 'cancelled') then raise exception 'This job is closed; its photos are kept as they are.' using errcode = '22023'; end if;
  select x ->> 'label' into v_label from jsonb_array_elements(coalesce(app.setting('qc') -> 'shots', '[]'::jsonb)) x where x ->> 'code' = p_shot;
  if v_label is null then raise exception 'That photo is not on the quality check list.' using errcode = '22023'; end if;
  insert into zil.job_qc_photos (job_id, shot, storage_key, content_type, actor, staff_id) values (j.id, p_shot, p_key, p_type, p_actor, p_staff)
  on conflict (job_id, shot) do update set storage_key = excluded.storage_key, content_type = excluded.content_type, actor = excluded.actor, staff_id = excluded.staff_id, created_at = now();
  perform app.job_event(j.id, 'qc_photo', p_actor, 'Added ' || v_label, p_staff);
  perform app.live_bump(array['fulfilment']);
  return jsonb_build_object('ok', true);
end $$;

-- A quality check photo for the job's shop or for staff.
create function app.qc_photo_file(p_photo uuid, p_customer uuid default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('storage_key', f.storage_key, 'content_type', f.content_type, 'filename', j.number || '-' || f.shot || case when f.content_type = 'image/png' then '.png' else '.jpg' end)
    from zil.job_qc_photos f join zil.fulfilment_jobs j on j.id = f.job_id
   where f.id = p_photo and (p_customer is null or j.shop_id = app.shop_of(p_customer)) $$;

-- The gate runs inside every step; a reprint may be printed on an order that was already delivered.
select pg_temp.patch_fn('app.job_step(uuid, text, text, jsonb, uuid)'::regprocedure,
  $o$  if p_to in ('printing', 'printed', 'shipped') and o.status not in ('in_production', 'shipped') then$o$,
  $n$  if p_to in ('printing', 'printed', 'shipped') and o.status not in ('in_production', 'shipped') and j.reprint_of is null then$n$);
select pg_temp.patch_fn('app.job_step(uuid, text, text, jsonb, uuid)'::regprocedure,
  $o$  update zil.fulfilment_jobs set status = p_to, updated_at = now(),$o$,
  $n$  perform app.qc_gate(j, p_to, p_actor, p, p_staff);
  update zil.fulfilment_jobs set status = p_to, updated_at = now(),$n$);
select pg_temp.patch_fn('app.job_step(uuid, text, text, jsonb, uuid)'::regprocedure,
  $o$  if p_to in ('shipped', 'delivered') then perform app.order_follow_jobs(j.order_id); end if;$o$,
  $n$  if p_to in ('shipped', 'delivered') then perform app.order_follow_jobs(j.order_id); end if;
  if j.reprint_of is not null and p_to in ('shipped', 'delivered') then perform app.reprint_follow(j, p_to); end if;
  if p_to = 'delivered' and s.id is not null then
    perform app.email_enqueue('shop_job_delivered', s.email, jsonb_build_object('shop_name', s.name, 'job_number', j.number, 'job_id', j.id,
      'payout', case when j.payout_cents > 0 then app.money(j.payout_cents) end), 'transactional', 'shop_job_delivered:' || j.id);
  end if;$n$);

-- The first job of a line is the one routing works on; a reprint never takes its place.
select pg_temp.patch_fn('app.job_route(uuid, uuid, text, uuid, uuid)'::regprocedure,
  $o$where order_item_id = i.id for update;$o$, $n$where order_item_id = i.id and reprint_of is null for update;$n$);

-- What a shop sees of a job: the quality check, whether it is a reprint, and where to ship a reprint.
select pg_temp.patch_fn('app.shop_job_json(zil.fulfilment_jobs, boolean)'::regprocedure,
  $o$'ready_to_print', o.status in ('in_production', 'shipped', 'delivered'), 'order_number', o.number)$o$,
  $n$'ready_to_print', o.status in ('in_production', 'shipped', 'delivered'), 'order_number', o.number, 'reprint', j.reprint_of is not null, 'qc', app.job_qc_json(j.id))$n$);
select pg_temp.patch_fn('app.shop_job_json(zil.fulfilment_jobs, boolean)'::regprocedure,
  $o$'ship_to', case when o.status in ('in_production', 'shipped') and$o$, $n$'ship_to', case when (o.status in ('in_production', 'shipped') or j.reprint_of is not null) and$n$);

-- Staff see the quality check, the claims of the order and what a reprint is for.
select pg_temp.patch_fn('app.fulfilment_job(uuid)'::regprocedure,
  $o$    'payout', (select jsonb_build_object('status', p.status$o$,
  $n$    'qc', app.job_qc_json(j.id), 'reprint_of_number', (select r.number from zil.fulfilment_jobs r where r.id = j.reprint_of),
    'claims', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'number', c.number, 'kind', c.kind, 'status', c.status) order by c.created_at desc), '[]'::jsonb)
                 from zil.order_claims c where c.order_id = j.order_id),
    'payout', (select jsonb_build_object('status', p.status$n$);

-- ---------------------------------------------------------------- claims
create function app.claim_setting(p_key text) returns jsonb
language sql stable security definer set search_path = '' as $$ select app.setting('claims') -> p_key $$;

create function app.claim_kind_text(p_kind text) returns text language sql immutable as $$
  select case p_kind when 'misprint' then 'Print problem' when 'damaged' then 'Arrived damaged' when 'wrong_item' then 'Wrong item, colour or design'
    when 'missing' then 'Pieces missing' when 'sizing' then 'Wrong sizes' else 'Something else' end $$;

create function app.claim_vars(c zil.order_claims) returns jsonb
language sql stable security definer set search_path = '' as $$
  select app.order_email_vars(o) || jsonb_build_object('claim_number', c.number, 'claim_kind', app.claim_kind_text(c.kind), 'pieces', c.pieces, 'resolution', c.resolution,
           'refund', case when c.refund_cents > 0 then app.money(c.refund_cents) end)
    from zil.orders o where o.id = c.order_id $$;

-- A customer reports a problem with an order that has shipped. p: kind, note, sizes ({"M": 2}), photos ([{key, content_type}]).
create function app.customer_claim_submit(p_customer uuid, p_order text, p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare o zil.orders; c zil.order_claims; v_kind text := p ->> 'kind'; v_note text := btrim(coalesce(p ->> 'note', '')); v_sizes jsonb := '{}'::jsonb;
  v_pieces integer := 0; v_days integer := coalesce((app.claim_setting('days_after_delivery'))::integer, 30); v_photos jsonb := coalesce(p -> 'photos', '[]'::jsonb);
  k text; x text; v_job uuid; v_shipped timestamptz; v_email text;
begin
  select * into o from zil.orders where number = p_order and customer_id = p_customer;
  if not found then raise exception 'That order is not in your account.' using errcode = '42501'; end if;
  if o.status not in ('shipped', 'delivered') then raise exception 'A problem can be reported once the order has shipped. Until then, reply to any order email and we will help.' using errcode = '22023'; end if;
  select max(coalesce(delivered_at, shipped_at)) into v_shipped from zil.fulfilment_jobs where order_id = o.id and reprint_of is null;
  if coalesce(v_shipped, o.updated_at) < now() - make_interval(days => v_days) then
    raise exception 'Problems are reported within % days of delivery. Reply to any order email and we will look at it with you.', v_days using errcode = '22023';
  end if;
  if exists (select 1 from zil.order_claims where order_id = o.id and status = 'open') then raise exception 'This order already has an open report. We will reply to it soon.' using errcode = '22023'; end if;
  if v_kind is null or v_kind not in ('misprint', 'damaged', 'wrong_item', 'missing', 'sizing', 'other') then raise exception 'Choose what went wrong.' using errcode = '22023'; end if;
  if length(v_note) < 10 then raise exception 'Tell us what happened in a sentence or two.' using errcode = '22023'; end if;
  if jsonb_typeof(v_photos) <> 'array' or jsonb_array_length(v_photos) > 6 then raise exception 'Add up to 6 photos.' using errcode = '22023'; end if;
  if coalesce(app.claim_setting('photo_required'), '[]'::jsonb) ? v_kind and jsonb_array_length(v_photos) = 0 then
    raise exception 'Add a photo of the problem so we can fix it fast.' using errcode = '22023';
  end if;
  if jsonb_typeof(p -> 'sizes') = 'object' then
    for k, x in select key, value from jsonb_each_text(p -> 'sizes') loop
      if x ~ '^[0-9]{1,5}$' and x::integer > 0 then v_sizes := v_sizes || jsonb_build_object(upper(left(k, 8)), x::integer); v_pieces := v_pieces + x::integer; end if;
    end loop;
  end if;
  if v_pieces > (select coalesce(sum(quantity), 0) from zil.order_items where order_id = o.id) then raise exception 'That is more pieces than the order has.' using errcode = '22023'; end if;
  select id into v_job from zil.fulfilment_jobs where order_id = o.id and reprint_of is null and status <> 'cancelled' order by created_at limit 1;
  insert into zil.order_claims (number, order_id, customer_id, job_id, kind, note, sizes, pieces)
  values ('C-' || nextval('zil.claim_number_seq'), o.id, p_customer, v_job, v_kind, left(v_note, 2000), v_sizes, v_pieces) returning * into c;
  insert into zil.claim_photos (claim_id, storage_key, content_type)
  select c.id, e ->> 'key', e ->> 'content_type' from jsonb_array_elements(v_photos) e;
  select email into v_email from zil.customers where id = p_customer;
  perform app.email_enqueue('customer_claim_received', v_email, app.claim_vars(c), 'transactional', 'claim_rx:' || c.id);
  perform app.email_staff('staff_claim_new', jsonb_build_object('claim_number', c.number, 'claim_id', c.id, 'order_number', o.number, 'kind', app.claim_kind_text(c.kind),
    'note', c.note, 'pieces', c.pieces), 'claim_new:' || c.id);
  insert into app.todo (title, priority, source, kind, role, detail, url, object_id, due)
  values (app.claim_kind_text(c.kind) || ': order ' || o.number || ' (' || c.number || ')', 1, 'claim:' || c.id, 'claim', 'support', left(c.note, 500), '/staff/claims/' || c.id, c.id::text, current_date + 1);
  insert into app.alert (staff_id, code, tier, title, body, url, grp)
  select s.id, 'claim_new', 'urgent', 'Problem reported on order ' || o.number, left(c.note, 300), '/staff/claims/' || c.id, 'fulfilment'
    from app.staff s where s.active and (s.owner or s.role in ('admin', 'support', 'production'));
  perform app.activity_add('created', 'claim', c.id::text, 'Problem reported on order ' || o.number, '/staff/claims/' || c.id);
  perform app.live_bump(array['claims', 'alerts']);
  return jsonb_build_object('ok', true, 'number', c.number);
end $$;

-- The customer's reports on one order, for the order page.
create function app.customer_claims(p_customer uuid, p_order text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('number', c.number, 'kind', c.kind, 'status', c.status, 'pieces', c.pieces, 'resolution', c.resolution, 'created_at', c.created_at,
      'tracking', (select coalesce(r.carrier || ' ', '') || r.tracking from zil.fulfilment_jobs r where r.id = c.reprint_job_id)) order by c.created_at desc), '[]'::jsonb)
    from zil.order_claims c join zil.orders o on o.id = c.order_id where o.number = p_order and o.customer_id = p_customer $$;

-- Make the reprint job of a claim: the same line, the pieces reported (or the whole line), at the original shop unless it
-- cannot take it. A shop at fault reprints at no charge and pays the blanks at cost (taken from its statement); otherwise
-- the shop is paid its rate for the pieces.
create function app.reprint_create(c zil.order_claims, p_shop uuid, p_staff uuid) returns zil.fulfilment_jobs
language plpgsql security definer set search_path = '' as $$
declare j0 zil.fulfilment_jobs; i zil.order_items; s zil.print_shops; j zil.fulfilment_jobs; v_sizes jsonb; v_qty integer; v_blanks jsonb; v_print bigint; v_pay bigint;
  v_lead integer; v_turn integer; v_po uuid;
begin
  select * into j0 from zil.fulfilment_jobs where id = c.job_id;
  if j0.id is null then raise exception 'This order has no print shop job to reprint.' using errcode = '22023'; end if;
  select * into i from zil.order_items where id = j0.order_item_id;
  v_sizes := case when c.pieces > 0 then c.sizes else null end;
  v_qty := case when c.pieces > 0 then c.pieces else i.quantity end;
  select * into s from zil.print_shops where id = coalesce(p_shop, j0.shop_id) and status = 'active';
  if s.id is null then select * into s from zil.print_shops where id = app.shop_pick(i.id, null, null); end if;
  if s.id is null then raise exception 'No active print shop can take this reprint. Choose a shop or activate one first.' using errcode = '22023'; end if;
  v_blanks := app.blanks_pick_sizes(i.id, v_sizes);
  v_print := coalesce(app.shop_rate_cents(s.id, i.print_method, v_qty, cardinality(i.locations)), 0);
  v_pay := case when c.fault = 'shop' and s.id = j0.shop_id then 0 else v_print end;
  v_lead := coalesce((v_blanks ->> 'lead_days')::integer, 3);
  v_turn := coalesce(s.turnaround_days, (app.fulfil_setting('default_turnaround_days'))::integer, 5);
  insert into zil.fulfilment_jobs (number, order_id, order_item_id, shop_id, provider_id, status, quantity, revenue_cents, shipping_cents, blanks_cost_cents, print_cost_cents,
      platform_fee_cents, payout_cents, margin_cents, white_label, print_due, ship_due, reprint_of, claim_id, reprint_sizes)
  values ('J-' || nextval('zil.job_number_seq'), j0.order_id, i.id, s.id, (v_blanks ->> 'provider_id')::uuid, 'routed', v_qty, 0, 0, coalesce((v_blanks ->> 'total_cents')::bigint, 0),
      v_print, 0, v_pay, - coalesce((v_blanks ->> 'total_cents')::bigint, 0) - v_pay, j0.white_label, current_date + v_lead + v_turn, current_date + v_lead + v_turn + 1, j0.id, c.id, v_sizes)
  returning * into j;
  perform app.job_event(j.id, 'created', 'staff', 'Reprint of job ' || j0.number || ' for ' || c.number || ': ' || v_qty || ' pieces', p_staff);
  if v_blanks is null then
    perform app.job_flag(j.id, case when app.blanks_known(i.id) then 'out_of_stock' else 'no_blanks_source' end, 'Blanks for the reprint of ' || c.number || ' need sourcing.', 'staff', p_staff);
  else
    insert into zil.blank_purchase_orders (number, job_id, provider_id, ship_to, lines, total_cents)
    values ('PO-' || nextval('zil.po_number_seq'), j.id, j.provider_id, jsonb_build_object('name', s.name, 'contact', s.contact_name, 'phone', s.phone) || s.address, v_blanks -> 'lines', (v_blanks ->> 'total_cents')::bigint)
    returning id into v_po;
    perform app.po_send(v_po, 'staff', p_staff);
  end if;
  perform app.email_enqueue('shop_reprint_new', s.email, jsonb_build_object('shop_name', s.name, 'job_number', j.number, 'job_id', j.id, 'item', app.job_item_text(i), 'pieces', v_qty,
    'first_job', j0.number, 'at_cost', v_pay = 0, 'payout', app.money(v_pay), 'ship_due', to_char(j.ship_due, 'FMMonth FMDD'), 'reason', app.claim_kind_text(c.kind)),
    'transactional', 'shop_reprint_new:' || j.id);
  return j;
end $$;

-- blanks_pick for a given size breakdown (a reprint of some pieces); null sizes means the whole line.
create function app.blanks_pick_sizes(p_item uuid, p_sizes jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare i zil.order_items;
begin
  if p_sizes is null then return app.blanks_pick(p_item); end if;
  select * into i from zil.order_items where id = p_item;
  i.sizes := p_sizes; i.quantity := (select coalesce(sum(v::integer), 0) from jsonb_each_text(p_sizes) e(k, v));
  -- the same choice as blanks_pick, on the reported sizes
  return (with need as (select size, qty from app.item_sizes(i)),
    offers as (
      select s.provider_id, n.size, n.qty, s.id as sku_id, s.provider_sku, s.style, s.color, s.cost_cents, coalesce(s.lead_days, pr.lead_days) as lead_days,
             row_number() over (partition by s.provider_id, n.size order by s.cost_cents, s.id) as rk
        from need n
        join zil.blank_skus s on s.active and upper(s.size) = n.size and lower(s.color) = lower(i.color)
             and (s.product_id = i.product_id or lower(s.style) = lower((select coalesce(nullif(p.sanmar_style, ''), p.slug) from zil.products p where p.id = i.product_id)))
             and (s.stock is null or s.stock >= n.qty)
        join zil.blank_providers pr on pr.id = s.provider_id and pr.active),
    full_cover as (
      select provider_id, sum(cost_cents * qty) as total, max(lead_days) as lead_days,
             jsonb_agg(jsonb_build_object('sku_id', sku_id, 'provider_sku', provider_sku, 'style', style, 'color', color, 'size', size, 'qty', qty, 'cost_cents', cost_cents) order by size) as lines
        from offers where rk = 1 group by provider_id having count(*) = (select count(*) from need))
    select jsonb_build_object('provider_id', provider_id, 'total_cents', total, 'lead_days', lead_days, 'lines', lines) from full_cover order by total, lead_days, provider_id limit 1);
end $$;

-- A reprint that ships or arrives moves its claim on and tells the customer.
create function app.reprint_follow(j zil.fulfilment_jobs, p_to text) returns void
language plpgsql security definer set search_path = '' as $$
declare c zil.order_claims; v_email text;
begin
  select * into c from zil.order_claims where id = j.claim_id;
  if c.id is null then return; end if;
  select coalesce(cu.email, (select x.email from zil.customers x where x.id = o.customer_id)) into v_email from zil.orders o left join zil.customers cu on cu.id = c.customer_id where o.id = c.order_id;
  if p_to = 'shipped' then
    update zil.order_claims set status = 'reprint_shipped', updated_at = now() where id = c.id and status = 'reprinting' returning * into c;
    perform app.email_enqueue('customer_claim_reprint_shipped', v_email, app.claim_vars(c) || jsonb_build_object('tracking', coalesce(j.carrier || ' ', '') || j.tracking), 'transactional', 'claim_reprint_shipped:' || c.id);
  elsif p_to = 'delivered' then
    update zil.order_claims set status = 'resolved', resolution = coalesce(resolution, 'Reprint delivered.'), updated_at = now() where id = c.id and status in ('reprinting', 'reprint_shipped');
  end if;
  perform app.live_bump(array['claims']);
end $$;

-- Staff decide a claim. p: id, do ('reprint' with fault, optional shop_id; 'refund' with amount_cents and fault; 'decline' with
-- reason; 'resolve' with note; 'note'). Support, Production and Admin decide; every staff role reads.
create function app.claim_act(p jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare c zil.order_claims; o zil.orders; v_do text := p ->> 'do'; v_fault text := nullif(p ->> 'fault', ''); j zil.fulfilment_jobs; v_amount bigint; v_email text;
  v_note text := btrim(coalesce(p ->> 'note', ''));
begin
  if current_setting('app.staff_role', true) not in ('admin', 'support', 'production') and not exists (select 1 from app.staff where id = p_staff and owner) then
    raise exception 'This is for Support, Production and Admin.' using errcode = '42501';
  end if;
  select * into c from zil.order_claims where id = (p ->> 'id')::uuid for update;
  if not found then raise exception 'That report does not exist.' using errcode = '22023'; end if;
  select * into o from zil.orders where id = c.order_id;
  select coalesce((select email from zil.customers where id = c.customer_id), (select email from zil.customers where id = o.customer_id)) into v_email;
  if v_do = 'note' then
    if length(v_note) < 3 then raise exception 'Write the note.' using errcode = '22023'; end if;
    insert into zil.order_events (order_id, kind, to_status, note) values (o.id, 'claim', o.status, c.number || ': ' || left(v_note, 1000));
    return jsonb_build_object('ok', true);
  end if;
  if c.status <> 'open' and v_do <> 'resolve' then raise exception 'This report is already decided.' using errcode = '22023'; end if;
  if v_fault is not null and v_fault not in ('shop', 'provider', 'carrier', 'zillions', 'customer') then raise exception 'Choose whose fault it was.' using errcode = '22023'; end if;
  if v_do = 'reprint' then
    if v_fault is null then raise exception 'Choose whose fault it was: it decides who pays for the reprint.' using errcode = '22023'; end if;
    update zil.order_claims set fault = v_fault where id = c.id returning * into c;
    j := app.reprint_create(c, nullif(p ->> 'shop_id', '')::uuid, p_staff);
    update zil.order_claims set status = 'reprinting', reprint_job_id = j.id, decided_by = p_staff, decided_at = now(), updated_at = now(),
        resolution = coalesce(nullif(v_note, ''), 'We are reprinting ' || j.quantity || ' pieces at no cost to you.'),
        shop_charge_cents = case when v_fault = 'shop' and j.payout_cents = 0 then j.blanks_cost_cents else 0 end
      where id = c.id returning * into c;
    perform app.email_enqueue('customer_claim_reprint', v_email, app.claim_vars(c) || jsonb_build_object('ship_by', to_char(j.ship_due, 'FMMonth FMDD')), 'transactional', 'claim_reprint:' || c.id);
  elsif v_do = 'refund' then
    v_amount := (p ->> 'amount_cents')::bigint;
    if v_amount is null or v_amount <= 0 or v_amount > o.paid_cents - o.refunded_cents then raise exception 'Enter a refund between $0.01 and what is left to refund (%).', app.money(o.paid_cents - o.refunded_cents) using errcode = '22023'; end if;
    if v_fault is null then raise exception 'Choose whose fault it was.' using errcode = '22023'; end if;
    update zil.order_claims set status = 'refund_pending', fault = v_fault, refund_cents = v_amount, decided_by = p_staff, decided_at = now(), updated_at = now(),
        resolution = coalesce(nullif(v_note, ''), 'We are refunding ' || app.money(v_amount) || ' to your card.')
      where id = c.id returning * into c;
    -- money out is prepared, never sent from here: Finance refunds in the payment account and the refund event closes the claim
    insert into app.todo (title, priority, source, kind, role, detail, url, object_id, due)
    values ('Refund ' || app.money(v_amount) || ' on order ' || o.number || ' (' || c.number || ')', 1, 'claim_refund:' || c.id, 'claim', 'finance',
            'Approved by staff for a reported problem. Refund it in the payment account; the order shows it when the refund is recorded.', '/staff/claims/' || c.id, c.id::text, current_date + 1);
    perform app.email_enqueue('customer_claim_refund', v_email, app.claim_vars(c), 'transactional', 'claim_refund:' || c.id);
  elsif v_do = 'decline' then
    if length(v_note) < 10 then raise exception 'Write the reason in a sentence: the customer reads it.' using errcode = '22023'; end if;
    update zil.order_claims set status = 'declined', fault = coalesce(v_fault, fault), resolution = left(v_note, 2000), decided_by = p_staff, decided_at = now(), updated_at = now()
      where id = c.id returning * into c;
    perform app.email_enqueue('customer_claim_declined', v_email, app.claim_vars(c), 'transactional', 'claim_declined:' || c.id);
  elsif v_do = 'resolve' then
    if c.status in ('resolved', 'declined') then raise exception 'This report is already closed.' using errcode = '22023'; end if;
    update zil.order_claims set status = 'resolved', resolution = coalesce(nullif(v_note, ''), resolution, 'Resolved.'), decided_by = coalesce(decided_by, p_staff), decided_at = coalesce(decided_at, now()), updated_at = now()
      where id = c.id returning * into c;
    update app.todo set done_at = now() where source = 'claim_refund:' || c.id and done_at is null;
  else raise exception 'That action is not available.' using errcode = '22023';
  end if;
  update app.todo set done_at = now() where source = 'claim:' || c.id and done_at is null;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'claim.' || v_do, c.id::text, jsonb_build_object('status', c.status, 'fault', c.fault, 'refund_cents', c.refund_cents));
  insert into zil.order_events (order_id, kind, to_status, note) values (o.id, 'claim', o.status, c.number || ': ' || c.status || coalesce('. ' || c.resolution, ''));
  perform app.live_bump(array['claims', 'fulfilment']);
  return jsonb_build_object('ok', true, 'status', c.status, 'reprint_job_id', c.reprint_job_id);
end $$;

-- A refund recorded on the order closes the claim waiting for it.
create function app.claim_refund_follow() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.refunded_cents > coalesce(old.refunded_cents, 0) then
    update zil.order_claims set status = 'resolved', updated_at = now() where order_id = new.id and status = 'refund_pending' and refund_cents <= new.refunded_cents;
    update app.todo t set done_at = now() from zil.order_claims c where c.order_id = new.id and c.status = 'resolved' and t.source = 'claim_refund:' || c.id and t.done_at is null;
  end if;
  return new;
end $$;
create trigger claim_refund_follow after update of refunded_cents on zil.orders for each row execute function app.claim_refund_follow();

create function app.claim_json(c zil.order_claims) returns jsonb
language sql stable security definer set search_path = '' as $$
  select to_jsonb(c) || jsonb_build_object('order_number', o.number, 'order_status', o.status, 'customer_name', o.customer_name, 'kind_text', app.claim_kind_text(c.kind),
    'left_to_refund_cents', o.paid_cents - o.refunded_cents, 'job_number', (select number from zil.fulfilment_jobs where id = c.job_id),
    'shop_id', (select shop_id from zil.fulfilment_jobs where id = c.job_id), 'shop_name', (select s.name from zil.fulfilment_jobs f join zil.print_shops s on s.id = f.shop_id where f.id = c.job_id),
    'reprint_number', (select number from zil.fulfilment_jobs where id = c.reprint_job_id), 'decided_by_name', (select name from app.staff where id = c.decided_by))
  from zil.orders o where o.id = c.order_id $$;

create function app.claims_list(p jsonb default '{}'::jsonb) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('rows', coalesce(jsonb_agg(app.claim_json(c) order by c.created_at desc), '[]'::jsonb),
    'counts', (select jsonb_build_object('open', count(*) filter (where status = 'open'), 'working', count(*) filter (where status in ('reprinting', 'reprint_shipped', 'refund_pending'))) from zil.order_claims))
  from (select * from zil.order_claims x
         where (coalesce(p ->> 'filter', '') = '' and x.status in ('open', 'reprinting', 'reprint_shipped', 'refund_pending')) or x.status = p ->> 'filter' or p ->> 'filter' = 'all'
         order by x.created_at desc limit 200) c $$;

create function app.claim_detail(p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select app.claim_json(c) || jsonb_build_object(
    'photos', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'content_type', f.content_type) order by f.created_at), '[]'::jsonb) from zil.claim_photos f where f.claim_id = c.id),
    'shops', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name) order by s.name), '[]'::jsonb) from zil.print_shops s where s.status = 'active'),
    'sizes_ordered', (select coalesce(jsonb_object_agg(z.size, z.qty), '{}'::jsonb) from zil.fulfilment_jobs f join zil.order_items i on i.id = f.order_item_id, app.item_sizes(i) z where f.id = c.job_id))
  from zil.order_claims c where c.id = p_id $$;

create function app.claim_photo_file(p_photo uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('storage_key', f.storage_key, 'content_type', f.content_type, 'filename', c.number || '-photo' || case when f.content_type = 'image/png' then '.png' else '.jpg' end)
    from zil.claim_photos f join zil.order_claims c on c.id = f.claim_id where f.id = p_photo $$;

-- ---------------------------------------------------------------- print shop applications: ask for more
create function app.print_shop_ask(p_id uuid, p_note text, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s zil.print_shops;
begin
  select * into s from zil.print_shops where id = p_id;
  if not found then raise exception 'That print shop does not exist.' using errcode = '22023'; end if;
  if s.status not in ('applied', 'approved') then raise exception 'Only an application or a shop being set up is asked for more.' using errcode = '22023'; end if;
  if length(btrim(coalesce(p_note, ''))) < 10 then raise exception 'Write what you need from them in a sentence.' using errcode = '22023'; end if;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'print_shop.ask', s.id::text, jsonb_build_object('note', left(p_note, 1000)));
  perform app.email_enqueue('shop_info_requested', s.email, jsonb_build_object('shop_name', s.name, 'first_name', split_part(coalesce(s.contact_name, ''), ' ', 1), 'note', left(btrim(p_note), 1000)),
    'transactional', 'shop_info_requested:' || s.id || ':' || to_char(now(), 'YYYYMMDDHH24MI'));
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------- updates in the account for customers and print shops
insert into zil.notice_kind (template, urgent, topic, title, body, link, text_body) values
  ('customer_claim_received', false, 'orders', 'We got your report {claim_number}', 'We are looking at the problem with order {order_number} and reply within one business day.', '/account/orders/{order_number}', null),
  ('customer_claim_reprint', false, 'orders', 'We are reprinting your order', 'Report {claim_number}: the reprint ships by {ship_by}, at no cost to you.', '/account/orders/{order_number}', null),
  ('customer_claim_reprint_shipped', false, 'orders', 'Your reprint has shipped', 'Report {claim_number}: tracking {tracking}.', '/account/orders/{order_number}', null),
  ('customer_claim_refund', false, 'orders', 'Your refund is on its way', 'Report {claim_number}: {refund} back to your card.', '/account/orders/{order_number}', null),
  ('customer_claim_declined', false, 'orders', 'An answer on report {claim_number}', '{resolution}', '/account/orders/{order_number}', null),
  ('shop_approved', false, 'account', 'Your print shop is approved', 'Add your rates and address and sign the partner agreement to go live.', '/shop', null),
  ('shop_activated', false, 'account', 'Your print shop is live', 'Jobs now come to you in your portal and by email.', '/shop', null),
  ('shop_info_requested', false, 'account', 'A question on your application', '{note}', '/shop', null),
  ('shop_job_new', false, 'orders', 'New job {job_number}', '{item}. Ship by {ship_due}. You are paid {payout}.', '/shop/jobs/{job_id}', null),
  ('shop_reprint_new', false, 'orders', 'Reprint job {job_number}', '{pieces} pieces of {item}, a reprint of job {first_job}. Ship by {ship_due}.', '/shop/jobs/{job_id}', null),
  ('shop_blanks_shipped', false, 'orders', 'Blanks shipped for job {job_number}', 'Purchase order {po_number} is on its way to you.', '/shop/jobs/{job_id}', null),
  ('shop_job_ready', false, 'orders', 'Job {job_number} is ready to print', 'The customer approved the artwork. Print once the blanks are in.', '/shop/jobs/{job_id}', null),
  ('shop_job_late', false, 'orders', 'Job {job_number} is past its ship-by date', 'Add the tracking number, or report the delay with a new date.', '/shop/jobs/{job_id}', null),
  ('shop_job_delivered', false, 'orders', 'Job {job_number} was delivered', 'Thank you. The customer has it.', '/shop/jobs/{job_id}', null),
  ('shop_payout_queued', false, 'account', 'Payment for job {job_number} scheduled', '{amount} on {when}.', '/shop/payouts', null),
  ('shop_payout_sent', false, 'account', 'Payment sent: {amount}', 'For {reference}.', '/shop/payouts', null);

-- ---------------------------------------------------------------- the door
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    else raise exception 'That action is not available.'$o$,
  $n$    when 'staff_read:claims' then return app.claims_list(p);
    when 'staff_read:claim' then return app.claim_detail((p ->> 'id')::uuid);
    when 'staff_read:claim_photo' then return app.claim_photo_file((p ->> 'id')::uuid);
    when 'staff_read:qc_photo' then return app.qc_photo_file((p ->> 'id')::uuid);
    when 'staff_do:claim_act' then return app.claim_act(p, p_staff);
    when 'ops_do:qc_add' then
      if v_role not in ('admin', 'production') and not v_owner then raise exception 'This is for production staff.' using errcode = '42501'; end if;
      return app.qc_add((select x from zil.fulfilment_jobs x where x.id = (p ->> 'job_id')::uuid), p ->> 'shot', p ->> 'key', p ->> 'content_type', 'staff', p_staff);
    when 'admin_do:print_shop_ask' then return app.print_shop_ask((p ->> 'id')::uuid, p ->> 'note', p_staff);
    else raise exception 'That action is not available.'$n$);

do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'app' and p.prokind = 'f' and p.prorettype <> 'trigger'::regtype and p.proname = any (array['qc_steps', 'job_qc_json', 'qc_gate', 'shop_qc_add', 'qc_add',
              'qc_photo_file', 'claim_setting', 'claim_kind_text', 'claim_vars', 'customer_claim_submit', 'customer_claims', 'reprint_create', 'blanks_pick_sizes', 'reprint_follow',
              'claim_act', 'claim_json', 'claims_list', 'claim_detail', 'claim_photo_file', 'print_shop_ask']) loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;
revoke all on function app.claim_refund_follow() from public, anon, authenticated;

update app.schema_marker set version = 34, applied_at = now();
