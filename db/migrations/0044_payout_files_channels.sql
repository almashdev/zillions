-- R4: the card provider's payout files in the reconciliation (Finance imports the itemized payout report; each charge
-- and refund is tied to its payment, the fees become money out, what does not tie is listed), and the channel for
-- resellers: a partner's product feed and widget that send buyers through the partner's link, and a keyed channel API
-- that reads the catalogue and prices. From the reference platform's reconciliation (its money steps), partner widget
-- and feed (its partner-feed) and channel API (its 2304), adapted to Zillions.

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- ---------------------------------------------------------------- payout files
create table zil.payout_files (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (length(name) between 1 and 200),
  line_count  integer not null default 0,
  uploaded_by uuid references app.staff (id) on delete set null,
  uploaded_at timestamptz not null default now()
);
create index payout_files_by on zil.payout_files (uploaded_by);
create table zil.payout_lines (
  balance_txn  text primary key check (balance_txn ~ '^[A-Za-z0-9_]{3,80}$'),
  file_id      uuid not null references zil.payout_files (id) on delete cascade,
  payout_ref   text check (payout_ref is null or length(payout_ref) <= 80),
  paid_out_on  date not null,
  category     text not null check (length(category) between 2 and 60),
  gross_cents  bigint not null,
  fee_cents    bigint not null default 0,
  net_cents    bigint not null,
  intent_ref   text check (intent_ref is null or length(intent_ref) <= 80),
  charge_ref   text check (charge_ref is null or length(charge_ref) <= 80),
  payment_id   uuid references zil.payments (id) on delete set null
);
create index payout_lines_file on zil.payout_lines (file_id);
create index payout_lines_payment on zil.payout_lines (payment_id);
create index payout_lines_on on zil.payout_lines (paid_out_on);
alter table zil.payout_files enable row level security;
alter table zil.payout_lines enable row level security;
revoke all on zil.payout_files, zil.payout_lines from public, anon, authenticated, service_role;

-- The payment a provider line is for: a charge by its payment intent (on the payment or its order) and amount; a
-- refund by the order of that intent and amount. Other lines (payouts, fees, adjustments) have none.
create function app.payout_line_match(l zil.payout_lines) returns uuid
language sql stable security definer set search_path = '' as $$
  select y.id from zil.payments y join zil.orders o on o.id = y.order_id
  where l.intent_ref is not null and (y.stripe_ref = l.intent_ref or o.stripe_payment_intent = l.intent_ref)
    and ((l.category in ('charge', 'payment') and y.kind = 'payment' and y.amount_cents = l.gross_cents)
      or (l.category in ('refund', 'payment_refund') and y.kind = 'refund' and y.amount_cents = -l.gross_cents))
    and not exists (select 1 from zil.payout_lines x where x.payment_id = y.id and x.balance_txn <> l.balance_txn)
  order by y.at limit 1 $$;

create function app.payout_file_import(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_file uuid; r jsonb; n integer := 0; v_skip integer := 0; v_new integer := 0; l zil.payout_lines;
begin
  if not app.money_role_ok() then raise exception 'This is for Finance and Admin.' using errcode = '42501'; end if;
  if jsonb_typeof(p -> 'rows') <> 'array' or jsonb_array_length(p -> 'rows') = 0 then raise exception 'The file has no lines.' using errcode = '22023'; end if;
  if jsonb_array_length(p -> 'rows') > 20000 then raise exception 'Import at most 20,000 lines at a time.' using errcode = '22023'; end if;
  insert into zil.payout_files (name, uploaded_by) values (left(coalesce(nullif(btrim(p ->> 'name'), ''), 'payout file'), 200), nullif(current_setting('app.staff_id', true), '')::uuid) returning id into v_file;
  for r in select x from jsonb_array_elements(p -> 'rows') x loop
    n := n + 1;
    if coalesce(r ->> 'balance_txn', '') !~ '^[A-Za-z0-9_]{3,80}$' or coalesce(r ->> 'paid_out_on', '') !~ '^\d{4}-\d{2}-\d{2}' or coalesce(r ->> 'gross_cents', '') !~ '^-?\d{1,12}$'
       or coalesce(r ->> 'net_cents', '') !~ '^-?\d{1,12}$' or coalesce(nullif(r ->> 'fee_cents', ''), '0') !~ '^-?\d{1,12}$' or length(coalesce(r ->> 'category', '')) < 2 then
      v_skip := v_skip + 1; continue;
    end if;
    insert into zil.payout_lines (balance_txn, file_id, payout_ref, paid_out_on, category, gross_cents, fee_cents, net_cents, intent_ref, charge_ref)
    values (r ->> 'balance_txn', v_file, left(nullif(r ->> 'payout_ref', ''), 80), left(r ->> 'paid_out_on', 10)::date, left(lower(r ->> 'category'), 60), (r ->> 'gross_cents')::bigint,
      coalesce(nullif(r ->> 'fee_cents', ''), '0')::bigint, (r ->> 'net_cents')::bigint, left(nullif(r ->> 'intent_ref', ''), 80), left(nullif(r ->> 'charge_ref', ''), 80))
    on conflict (balance_txn) do nothing returning * into l;
    if l.balance_txn is not null then
      v_new := v_new + 1;
      update zil.payout_lines set payment_id = app.payout_line_match(l) where balance_txn = l.balance_txn;
      l := null;
    end if;
  end loop;
  update zil.payout_files set line_count = v_new where id = v_file;
  insert into app.audit_log (actor, action, subject, detail) values (current_setting('app.staff_id', true), 'payout_file.import', v_file::text, jsonb_build_object('lines', v_new, 'skipped', v_skip));
  return jsonb_build_object('ok', true, 'saved', v_new, 'already_in', n - v_new - v_skip, 'skipped', v_skip);
end $$;

-- the checks of the month gain the payout files: lines that do not tie to a payment, and paid orders the files have not shown yet
select pg_temp.patch_fn('app.reconcile(date)'::regprocedure,
  $o$    'failed_payouts', (select count(*) from app.payout where status = 'failed'))$o$,
  $n$    'failed_payouts', (select count(*) from app.payout where status = 'failed'),
    'payout_lines', (select count(*) from zil.payout_lines l, w where l.paid_out_on::timestamp at time zone 'America/Toronto' <@ w.r),
    'payout_unmatched', (select coalesce(jsonb_agg(jsonb_build_object('balance_txn', l.balance_txn, 'category', l.category, 'gross_cents', l.gross_cents, 'paid_out_on', l.paid_out_on, 'intent_ref', l.intent_ref) order by l.paid_out_on, l.balance_txn), '[]'::jsonb)
       from zil.payout_lines l, w where l.paid_out_on::timestamp at time zone 'America/Toronto' <@ w.r and l.category in ('charge', 'payment', 'refund', 'payment_refund') and l.payment_id is null),
    'payout_fee_cents', (select coalesce(sum(l.fee_cents), 0) from zil.payout_lines l, w where l.paid_out_on::timestamp at time zone 'America/Toronto' <@ w.r),
    'payout_files', (select coalesce(jsonb_agg(jsonb_build_object('name', f.name, 'lines', f.line_count, 'at', f.uploaded_at) order by f.uploaded_at desc), '[]'::jsonb)
       from (select * from zil.payout_files order by uploaded_at desc limit 5) f))$n$);
-- the provider's fees in the files are money out on 6400
select pg_temp.patch_fn('app.statement_lines(date)'::regprocedure,
  $o$    union all select jsonb_build_object('gl', '6010', 'label', 'Print shop referral rewards paid'$o$,
  $n$    union all select jsonb_build_object('gl', '6400', 'label', 'Card processing fees (from the payout files)', 'side', 'out', 'cents', coalesce(sum(l.fee_cents), 0), 'count', count(*))
      from zil.payout_lines l, w where l.paid_out_on >= w.f and l.paid_out_on < w.t and l.fee_cents <> 0
    union all select jsonb_build_object('gl', '6010', 'label', 'Print shop referral rewards paid'$n$);

-- ---------------------------------------------------------------- reseller channel: feed, widget and API keys
alter table zil.partners add column feed_on boolean not null default true;
create table zil.channel_keys (
  id          uuid primary key default gen_random_uuid(),
  partner_id  uuid not null references zil.partners (id) on delete cascade,
  label       text not null check (length(label) between 2 and 60),
  key_sha256  text not null unique check (key_sha256 ~ '^[0-9a-f]{64}$'),
  key_hint    text not null check (key_hint ~ '^[A-Za-z0-9_]{4}$'),
  created_by  uuid references app.staff (id) on delete set null,
  created_at  timestamptz not null default now(),
  last_used_at timestamptz,
  uses        bigint not null default 0,
  revoked_at  timestamptz
);
create index channel_keys_partner on zil.channel_keys (partner_id, created_at desc);
create index channel_keys_by on zil.channel_keys (created_by);
alter table zil.channel_keys enable row level security;
revoke all on zil.channel_keys from public, anon, authenticated, service_role;

-- The catalogue as a reseller reads it: active products with their from-price and a link that credits the partner.
create function app.channel_products(p_partner zil.partners, p_slug text default null, p_limit integer default 200) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x order by x ->> 'name'), '[]'::jsonb) from (
    select jsonb_build_object('slug', pr.slug, 'name', pr.name, 'type', pr.product_type, 'brand', pr.brand, 'description', left(pr.description, 500),
      'image', (select v ->> 0 from jsonb_path_query(coalesce(pr.variants, '[]'::jsonb), '$[*].images') v where jsonb_typeof(v) = 'array' and jsonb_array_length(v) > 0 limit 1),
      'colors', (select coalesce(jsonb_agg(v ->> 'color'), '[]'::jsonb) from jsonb_array_elements(case when jsonb_typeof(pr.variants) = 'array' then pr.variants else '[]'::jsonb end) v),
      'methods', to_jsonb(pr.available_methods), 'from_price_cents', round(pr.base_price * 100)::bigint, 'currency', 'CAD', 'url', coalesce(app.setting('site') ->> 'origin', 'https://zillions.ink') || '/r/' || p_partner.code || '?to=/product/' || pr.slug) x
    from zil.products pr where pr.is_active and (p_slug is null or pr.slug = p_slug)
    order by pr.name limit least(greatest(coalesce(p_limit, 200), 1), 500)) q $$;

-- Public feed and widget: only an active partner with its feed on. Unknown or switched off: null (the page answers 404).
create function app.partner_feed(p_code text, p_limit integer default 200) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('partner', p.name, 'code', p.code, 'products', app.channel_products(p, null, p_limit))
  from zil.partners p where p.code = lower(btrim(p_code)) and p.status = 'active' and p.feed_on $$;

-- The channel API: a key (sent as a bearer token, only its hash kept) reads the catalogue for its partner.
create function app.channel_read(p_key_sha256 text, p_slug text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare k zil.channel_keys; pt zil.partners;
begin
  select * into k from zil.channel_keys where key_sha256 = p_key_sha256 and revoked_at is null;
  if k.id is null then return null; end if;
  select * into pt from zil.partners where id = k.partner_id and status = 'active';
  if pt.id is null then return null; end if;
  update zil.channel_keys set last_used_at = now(), uses = uses + 1 where id = k.id;
  return jsonb_build_object('partner', pt.code, 'products', app.channel_products(pt, nullif(p_slug, ''), 500));
end $$;

create function app.channel_key_make(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare pt zil.partners; v_id uuid;
begin
  if not app.money_role_ok() then raise exception 'This is for Finance and Admin.' using errcode = '42501'; end if;
  select * into pt from zil.partners where id = nullif(p ->> 'partner_id', '')::uuid;
  if pt.id is null then raise exception 'That partner was not found.' using errcode = '22023'; end if;
  if pt.status <> 'active' then raise exception 'Keys are for active partners.' using errcode = '22023'; end if;
  if coalesce(p ->> 'key_sha256', '') !~ '^[0-9a-f]{64}$' or coalesce(p ->> 'key_hint', '') !~ '^[A-Za-z0-9_]{4}$' then raise exception 'The key was not made. Try again.' using errcode = '22023'; end if;
  if length(btrim(coalesce(p ->> 'label', ''))) < 2 then raise exception 'Name the key, like Club website.' using errcode = '22023'; end if;
  if (select count(*) from zil.channel_keys where partner_id = pt.id and revoked_at is null) >= 5 then raise exception 'A partner has at most 5 keys. Revoke one first.' using errcode = '22023'; end if;
  insert into zil.channel_keys (partner_id, label, key_sha256, key_hint, created_by) values (pt.id, left(btrim(p ->> 'label'), 60), p ->> 'key_sha256', p ->> 'key_hint', nullif(current_setting('app.staff_id', true), '')::uuid)
  returning id into v_id;
  perform app.email_enqueue('partner_channel_key', pt.email, jsonb_build_object('partner_name', pt.name, 'label', left(btrim(p ->> 'label'), 60), 'hint', p ->> 'key_hint'), 'transactional', 'channel_key:' || v_id);
  insert into app.audit_log (actor, action, subject, detail) values (current_setting('app.staff_id', true), 'channel_key.make', v_id::text, jsonb_build_object('partner', pt.id, 'hint', p ->> 'key_hint'));
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

create function app.channel_key_revoke(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare k zil.channel_keys;
begin
  if not app.money_role_ok() then raise exception 'This is for Finance and Admin.' using errcode = '42501'; end if;
  update zil.channel_keys set revoked_at = now() where id = nullif(p ->> 'id', '')::uuid and revoked_at is null returning * into k;
  if k.id is null then raise exception 'That key is not active.' using errcode = '22023'; end if;
  insert into app.audit_log (actor, action, subject, detail) values (current_setting('app.staff_id', true), 'channel_key.revoke', k.id::text, jsonb_build_object('partner', k.partner_id));
  return jsonb_build_object('ok', true);
end $$;

create function app.partner_feed_set(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not app.money_role_ok() then raise exception 'This is for Finance and Admin.' using errcode = '42501'; end if;
  update zil.partners set feed_on = coalesce((p ->> 'on')::boolean, true) where id = nullif(p ->> 'id', '')::uuid;
  if not found then raise exception 'That partner was not found.' using errcode = '22023'; end if;
  return jsonb_build_object('ok', true);
end $$;

select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    else raise exception 'That action is not available.'$o$,
  $n$    when 'staff_do:payout_file_import' then return app.payout_file_import(p);
    when 'staff_do:channel_key_make' then return app.channel_key_make(p);
    when 'staff_do:channel_key_revoke' then return app.channel_key_revoke(p);
    when 'staff_do:partner_feed_set' then return app.partner_feed_set(p);
    when 'staff_read:channel_keys' then
      if v_role not in ('admin', 'finance', 'sales') and not v_owner then raise exception 'This is for Finance and Sales.' using errcode = '42501'; end if;
      return (select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'label', k.label, 'hint', k.key_hint, 'created_at', k.created_at, 'last_used_at', k.last_used_at, 'uses', k.uses, 'revoked_at', k.revoked_at)
        order by k.created_at desc), '[]'::jsonb) from zil.channel_keys k where k.partner_id = nullif(p ->> 'partner_id', '')::uuid);
    else raise exception 'That action is not available.'$n$);

do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'app' and p.prokind = 'f' and p.proname = any (array['payout_line_match', 'payout_file_import', 'channel_products', 'partner_feed', 'channel_read',
              'channel_key_make', 'channel_key_revoke', 'partner_feed_set']) loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;

update app.schema_marker set version = 44, applied_at = now();
