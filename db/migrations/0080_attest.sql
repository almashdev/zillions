-- 0080 REQ-094: device attestation for the app's Careers apply form (kit attest: Apple App Attest and Google Play Integrity).
-- Three tables back the kit's KeyStore: the iOS keys with their counters, the challenges already used (single use), and a
-- daily count of verdicts so Admin can see how many real requests would pass before the mode moves from log to enforce.
-- Nothing here holds personal data. Only the server reaches these tables, through the functions below.
create table zil.attest_key (
  key_id         text primary key check (length(key_id) between 8 and 200),
  public_key_pem text not null check (length(public_key_pem) between 40 and 2000),
  counter        bigint not null default 0 check (counter >= 0),
  created_at     timestamptz not null default now(),
  last_used_at   timestamptz
);
create table zil.attest_seen (
  id      text primary key check (length(id) between 8 and 100),
  seen_at timestamptz not null default now()
);
create index attest_seen_at on zil.attest_seen (seen_at);
create table zil.attest_verdict (
  day      date not null,
  platform text not null check (platform in ('ios', 'android', 'none')),
  outcome  text not null check (outcome ~ '^[a-z_]{1,40}$'),
  n        integer not null default 0 check (n >= 0),
  primary key (day, platform, outcome)
);
alter table zil.attest_key enable row level security;
alter table zil.attest_seen enable row level security;
alter table zil.attest_verdict enable row level security;
create policy attest_key_none on zil.attest_key for all to service_role using (false);
create policy attest_seen_none on zil.attest_seen for all to service_role using (false);
create policy attest_verdict_none on zil.attest_verdict for all to service_role using (false);
revoke all on zil.attest_key, zil.attest_seen, zil.attest_verdict from public, anon, authenticated, service_role;

-- Settings an Admin may change. mode: off (no check), log (record the verdict, never block), enforce (refuse an unproven
-- request). ios_app_id is TEAMID.bundleId. android_certs are base64url SHA-256 digests of the Play signing certificate.
-- The Apple root certificate, the Play service account and the challenge secret are deploy settings (env), not here.
insert into zil.settings (key, value, label, public) values
  ('attest', '{"mode": "log", "ios_app_id": "", "android_package": "ink.zillions.app", "android_certs": [], "allow_development": false}',
   'App attestation for the Careers form: off, log or enforce, app ids and certificate digests', false);

create function app.attest_key_get(p_key_id text) returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('public_key_pem', public_key_pem, 'counter', counter) from zil.attest_key where key_id = p_key_id
$$;

-- A key is kept once: the same key id registered again never resets its counter (that would let an old assertion repeat).
create function app.attest_key_put(p_key_id text, p_public_key_pem text, p_counter bigint) returns void
language sql security definer set search_path = pg_catalog, pg_temp as $$
  insert into zil.attest_key (key_id, public_key_pem, counter) values (p_key_id, p_public_key_pem, greatest(p_counter, 0)) on conflict (key_id) do nothing
$$;

-- The counter only rises. Two requests with the same counter cannot both pass: the second finds nothing to advance and fails.
create function app.attest_key_counter(p_key_id text, p_counter bigint) returns void
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  update zil.attest_key set counter = p_counter, last_used_at = now() where key_id = p_key_id and counter < p_counter;
  if not found then raise exception 'The device counter did not rise.' using errcode = '22023'; end if;
end $$;

-- True the first time a challenge id is seen. Ids are kept an hour, longer than a challenge lives (5 minutes).
create function app.attest_first_use(p_id text) returns boolean
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  delete from zil.attest_seen where seen_at < now() - interval '1 hour';
  insert into zil.attest_seen (id) values (p_id) on conflict (id) do nothing;
  return found;
end $$;

-- One verdict counted: platform ios, android or none (no proof sent); outcome ok, missing, or the kit's failure code.
create function app.attest_count(p_platform text, p_outcome text) returns void
language sql security definer set search_path = pg_catalog, pg_temp as $$
  insert into zil.attest_verdict (day, platform, outcome, n) values ((now() at time zone 'utc')::date, p_platform, p_outcome, 1)
  on conflict (day, platform, outcome) do update set n = zil.attest_verdict.n + 1
$$;

revoke all on function app.attest_key_get(text), app.attest_key_put(text, text, bigint), app.attest_key_counter(text, bigint), app.attest_first_use(text), app.attest_count(text, text) from public, anon, authenticated;
grant execute on function app.attest_key_get(text), app.attest_key_put(text, text, bigint), app.attest_key_counter(text, bigint), app.attest_first_use(text), app.attest_count(text, text) to service_role;
update app.schema_marker set version = 80, applied_at = now();
