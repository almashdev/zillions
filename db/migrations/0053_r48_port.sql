-- The release 48 port (owner port list 2026-11-20), the parts that fit a merch platform:
--   1. Notification choices for every kind of person (customer, print shop, partner, investor, staff): topic by
--      channel, quiet hours, at once or as a daily or weekly digest. Security, legal and money notices cannot be
--      switched off.
--   2. "We have updated our terms": one click, per kind of person, logged.
--   3. A text that cannot go falls back to its email; a late text is dropped; the line pauses when it is out of
--      credits; a person whose last phone stopped taking alerts is told.
--   4. Staff access: suspension after days without the portal, the request to come back, the staff agreement signed
--      before the academy, academy reminders, the work chats step with the member tag.
--   5. Leads carry where they came from; a repeat of an open lead is marked and merged in one step.
--   6. Listings (print shop recruiting and customer listings) with a tracked link, and the social content calendar
--      with an approval queue (nothing is marked posted before it is approved).
--   7. Evidence for every charge to a print shop (attached by itself from the problem report, else a staff task),
--      Admin override with a reason; the card dispute kit and its deadline alerts.
--   8. Data checks on customers, print shops and orders, blocking or warning, fixed in place.
--   9. Rewards: a birthday credit as a code, and merch kits redeemed with one button.
-- From the reference platform's release 48 migrations (comms, evidence, hiring and onboarding, dispute kit, data
-- checks, lead sources). Car-only parts (trackers, deposits, drive-off, speeding, tolls) are not ported. Tips are not
-- ported: no Zillions staff member delivers a service in person (orders ship from a print shop).

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;
create temp table before_fns on commit drop as select p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app';

-- ================================================================ 1. notification choices
create table zil.notify_topic (
  audience text not null check (audience in ('customer', 'shop', 'partner', 'investor', 'staff')),
  topic    text not null check (topic ~ '^[a-z_]{3,20}$'),
  label    text not null check (length(label) between 3 and 80),
  hint     text not null check (length(hint) between 3 and 200),
  locked   boolean not null default false,
  channels text[] not null default '{email}',
  sort     integer not null default 0,
  primary key (audience, topic)
);
insert into zil.notify_topic (audience, topic, label, hint, locked, channels, sort) values
  ('customer', 'security', 'Sign-in and security', 'Sign-in links, new sign-ins and changes to your account.', true, '{email,push,text}', 1),
  ('customer', 'money', 'Orders, receipts and refunds', 'Order confirmations, receipts, payment problems, refunds and problem reports.', true, '{email,push,text}', 2),
  ('customer', 'legal', 'Terms and agreements', 'Changes to the terms and anything you signed.', true, '{email}', 3),
  ('customer', 'proofs', 'Proofs to approve', 'A proof is ready or still waiting. We print only after you approve it.', false, '{email,push,text}', 4),
  ('customer', 'orders', 'Production and shipping', 'In production, shipped, delivered, delays and saved carts.', false, '{email,push}', 5),
  ('customer', 'quotes', 'Quotes', 'A quote is ready, ends soon or has ended.', false, '{email,push,text}', 6),
  ('customer', 'rewards', 'Zillions Rewards', 'Points earned, tiers, codes and your birthday.', false, '{email,push}', 7),
  ('shop', 'legal', 'Agreement and account', 'Your application, your agreement and requests for details.', true, '{email}', 1),
  ('shop', 'money', 'Payouts, statements and charges', 'Payouts queued and sent, monthly statements, charges and your domain plan.', true, '{email}', 2),
  ('shop', 'jobs', 'Jobs', 'New jobs, blanks on the way, reprints, deadlines and deliveries.', false, '{email}', 3),
  ('shop', 'store', 'Your store', 'Your store address and domain going live.', false, '{email}', 4),
  ('shop', 'referrals', 'Referrals', 'A print shop you referred joined.', false, '{email}', 5),
  ('partner', 'legal', 'Your partner account', 'Your welcome, your link and your keys.', true, '{email}', 1),
  ('partner', 'money', 'Commissions', 'Commissions paid to you.', true, '{email}', 2),
  ('investor', 'legal', 'Agreements', 'Your welcome and anything to sign or signed.', true, '{email}', 1),
  ('investor', 'money', 'Money and statements', 'Money received, Returns paid and the yearly statement.', true, '{email}', 2),
  ('staff', 'system', 'Access and site health', 'Your access, your agreement, site problems and failed jobs.', true, '{email}', 1),
  ('staff', 'money', 'Money', 'Payments, payouts, statements, card disputes and evidence for charges.', true, '{email}', 2),
  ('staff', 'work', 'Orders, quotes and jobs', 'New requests, approvals, proofs, problems and job issues.', false, '{email}', 3),
  ('staff', 'team', 'Team', 'Academy reminders and the monthly content plan.', false, '{email}', 4);

create table zil.notify_pref (
  who        text not null check (who ~ '^[a-z]+:.+$' and length(who) <= 340),
  topic      text not null,
  channel    text not null check (channel in ('email', 'push', 'text')),
  enabled    boolean not null,
  updated_at timestamptz not null default now(),
  primary key (who, topic, channel)
);
create table zil.notify_profile (
  who            text primary key check (who ~ '^[a-z]+:.+$' and length(who) <= 340),
  cadence        text not null default 'instant' check (cadence in ('instant', 'daily', 'weekly')),
  quiet_on       boolean not null default true,
  quiet_from     integer not null default 1260 check (quiet_from between 0 and 1439),
  quiet_until    integer not null default 480 check (quiet_until between 0 and 1439),
  digest_sent_at timestamptz,
  updated_at     timestamptz not null default now()
);
create table zil.notify_token (
  token_sha256 text primary key check (token_sha256 ~ '^[0-9a-f]{64}$'),
  who          text not null unique,
  created_at   timestamptz not null default now()
);
-- one secret of this database: the link to a person's choices is made from it, so the link never carries an address
create table zil.notify_secret (id boolean primary key default true check (id), secret bytea not null);
insert into zil.notify_secret (secret) values (public.gen_random_bytes(32));

alter table zil.email_jobs add column held_for text;
create index email_jobs_held on zil.email_jobs (held_for) where held_for is not null and rendered_at is null;

create function app.nwho(p_audience text, p_email text) returns text language sql immutable set search_path = '' as $$
  select p_audience || ':' || lower(btrim(p_email)) $$;

-- Which kind of person a template is for and which topic it belongs to. A template nobody classed has no topic, so it
-- always goes (db/tests/26_r48_port.sql lists every template of the catalogue and fails on one without a topic).
create function app.notify_class(p_template text, out audience text, out topic text, out locked boolean) language plpgsql stable set search_path = '' as $$
declare t text := p_template;
begin
  if t in ('account_terms_updated', 'notify_digest') then audience := 'any'; topic := 'legal'; locked := true; return; end if;
  if t = 'provider_purchase_order' then audience := 'provider'; topic := 'money'; locked := true; return; end if;
  audience := case when t like 'staff\_%' then 'staff' when t like 'shop\_%' then 'shop' when t like 'partner\_%' then 'partner' when t like 'investor\_%' then 'investor'
                   when t like 'customer\_%' or t like 'account\_%' then 'customer' end;
  topic := case audience
    when 'customer' then case
      when t like 'account\_%' or t = 'customer_account_created' then 'security'
      when t like 'customer_payment\_%' or t like 'customer_claim\_%' or t in ('customer_order_confirmed', 'customer_order_cancelled', 'customer_order_refunded') then 'money'
      when t like 'customer_proof\_%' then 'proofs'
      when t like 'customer_quote\_%' then 'quotes'
      when t like 'customer_rewards\_%' or t = 'customer_game_code' then 'rewards'
      else 'orders' end
    when 'shop' then case
      when t like 'shop_payout\_%' or t like 'shop_domain\_%' or t in ('shop_statement_ready', 'shop_referral_earned', 'shop_referral_paid', 'shop_charge_added') then 'money'
      when t like 'shop_job\_%' or t in ('shop_blanks_shipped', 'shop_reprint_new') then 'jobs'
      when t = 'shop_store_domain_live' then 'store'
      when t = 'shop_referral_joined' then 'referrals'
      else 'legal' end
    when 'partner' then case when t = 'partner_commission_paid' then 'money' else 'legal' end
    when 'investor' then case when t in ('investor_investment_received', 'investor_return_paid', 'investor_year_statement') then 'money' else 'legal' end
    when 'staff' then case
      when t in ('staff_site_alert', 'staff_site_recovered', 'staff_job_failed', 'staff_suspended', 'staff_restore_requested', 'staff_restored', 'staff_agreement_signed', 'staff_text_line_paused') then 'system'
      when t in ('staff_order_paid', 'staff_payment_failed', 'staff_shop_statements_ready', 'staff_company_statement_ready', 'staff_shop_referral_due', 'staff_investment_signed',
                 'staff_investor_returns_due', 'staff_commissions_due', 'staff_ledger_statement', 'staff_dispute_due', 'staff_fee_evidence_needed') then 'money'
      when t in ('staff_academy_reminder', 'staff_social_plan_ready') then 'team'
      else 'work' end
  end;
  select n.locked into locked from zil.notify_topic n where n.audience = notify_class.audience and n.topic = notify_class.topic;
  if locked is null then topic := null; locked := true; end if;
end $$;

create function app.notify_allows(p_template text, p_to text, p_channel text) returns boolean language plpgsql stable security definer set search_path = '' as $$
declare c record; v boolean;
begin
  select * into c from app.notify_class(p_template);
  if c.topic is null or c.locked or p_to is null then return true; end if;
  select enabled into v from zil.notify_pref where who = app.nwho(c.audience, p_to) and topic = c.topic and channel = p_channel;
  return coalesce(v, true);
end $$;

-- When a person's quiet hours end (Toronto time), or null when it is not quiet for them now.
create function app.quiet_end(p_who text, p_at timestamptz default now()) returns timestamptz language plpgsql stable security definer set search_path = '' as $$
declare pr zil.notify_profile; v_local timestamp := p_at at time zone 'America/Toronto'; m integer; v_day date;
begin
  select * into pr from zil.notify_profile where who = p_who;
  if pr.who is null then pr.quiet_on := true; pr.quiet_from := 1260; pr.quiet_until := 480; end if;
  if not pr.quiet_on or pr.quiet_from = pr.quiet_until then return null; end if;
  m := extract(hour from v_local)::integer * 60 + extract(minute from v_local)::integer;
  v_day := v_local::date;
  if pr.quiet_from > pr.quiet_until then
    if m >= pr.quiet_from then v_day := v_day + 1; elsif m >= pr.quiet_until then return null; end if;
  elsif m < pr.quiet_from or m >= pr.quiet_until then return null;
  end if;
  return (v_day + make_interval(mins => pr.quiet_until)) at time zone 'America/Toronto';
end $$;

-- The email queue honours the choices: an email switched off is not queued (the update in the account still appears),
-- and a person on a digest has theirs held for the next digest. Urgent and locked notices always go at once.
create or replace function app.email_enqueue(p_template text, p_to text, p_vars jsonb default '{}'::jsonb, p_category text default 'transactional', p_dedupe text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid; v_test text; c record; v_who text; v_hold boolean := false;
begin
  if p_to is null or p_to !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then return null; end if;
  if p_category <> 'marketing' then
    select * into c from app.notify_class(p_template);
    if c.topic is not null and not c.locked then
      v_who := app.nwho(c.audience, p_to);
      if not app.notify_allows(p_template, p_to, 'email') then
        if p_category = 'transactional' and (p_dedupe is null or not exists (select 1 from zil.customer_notice where dedupe_key = p_dedupe)) then
          perform app.notice_after(p_template, p_to, p_vars, p_dedupe);
        end if;
        return null;
      end if;
      v_hold := coalesce((select cadence from zil.notify_profile where who = v_who), 'instant') <> 'instant'
        and not coalesce((select urgent from zil.notice_kind where template = p_template), false) and not coalesce(p_vars, '{}'::jsonb) ? '_brand';
    end if;
  end if;
  v_test := case when p_category <> 'staff' then app.test_route(p_to) end;
  insert into zil.email_jobs (template, to_address, vars, category, dedupe_key, held_for)
  values (p_template, lower(coalesce(v_test, p_to)), coalesce(p_vars, '{}'::jsonb) || case when v_test is null then '{}'::jsonb else jsonb_build_object('_test_for', lower(p_to)) end, p_category, p_dedupe,
          case when v_hold and v_test is null then v_who end)
  on conflict (dedupe_key) do nothing returning id into v;
  if v is not null and p_category = 'transactional' then perform app.notice_after(p_template, p_to, p_vars, p_dedupe); end if;
  return v;
end $$;

select pg_temp.patch_fn('app.email_jobs_take(integer)'::regprocedure, 'where rendered_at is null and error is null', 'where rendered_at is null and error is null and held_for is null');

-- The digest: once a day (from 8 in the morning, Toronto), each person on a digest gets one email naming what was
-- held; weekly people get theirs on Monday. A person who went back to "at once" has their held emails released.
create function app.notify_digest_job(p_now timestamptz default now()) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r record; v_local timestamp := p_now at time zone 'America/Toronto'; v_n integer := 0; v_items jsonb; v_id uuid; v_cad text; v_sent timestamptz;
begin
  for r in select held_for as who, min(to_address) as to_address, min(created_at) as oldest from zil.email_jobs where held_for is not null and rendered_at is null and error is null group by held_for loop
    select cadence, digest_sent_at into v_cad, v_sent from zil.notify_profile where who = r.who;
    if coalesce(v_cad, 'instant') = 'instant' then
      update zil.email_jobs set held_for = null where held_for = r.who and rendered_at is null;
      continue;
    end if;
    continue when extract(hour from v_local) < 8;
    continue when v_sent is not null and (v_sent at time zone 'America/Toronto')::date = v_local::date;
    continue when v_cad = 'weekly' and extract(isodow from v_local) <> 1 and r.oldest > p_now - interval '7 days';
    select coalesce(jsonb_agg(jsonb_build_object('template', j.template, 'vars', j.vars) order by j.created_at), '[]'::jsonb) into v_items
      from (select * from zil.email_jobs where held_for = r.who and rendered_at is null and error is null order by created_at limit 30) j;
    insert into zil.email_jobs (template, to_address, vars, category, dedupe_key)
    values ('notify_digest', r.to_address, jsonb_build_object('items', v_items, 'cadence', v_cad), 'transactional', 'digest:' || r.who || ':' || v_local::date)
    on conflict (dedupe_key) do nothing returning id into v_id;
    update zil.email_jobs set rendered_at = p_now, error = 'in the digest' where held_for = r.who and rendered_at is null and error is null;
    update zil.notify_profile set digest_sent_at = p_now where who = r.who;
    v_n := v_n + 1;
  end loop;
  return jsonb_build_object('digests', v_n);
end $$;

-- The link to a person's choices. The token is made from the database's secret, so the same person always gets the
-- same link and only its hash is kept.
create function app.notify_token(p_audience text, p_email text) returns text language plpgsql security definer set search_path = '' as $$
declare v_who text := app.nwho(p_audience, p_email); v text;
begin
  if p_audience not in ('customer', 'shop', 'partner', 'investor', 'staff') or p_email is null or p_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then return null; end if;
  v := encode(public.hmac(convert_to(v_who, 'UTF8'), (select secret from zil.notify_secret), 'sha256'), 'hex');
  insert into zil.notify_token (token_sha256, who) values (encode(public.digest(v, 'sha256'), 'hex'), v_who) on conflict do nothing;
  return v;
end $$;
-- The link for an email: none for a template without choices to make (unknown or for a provider).
create function app.notify_link_token(p_template text, p_to text) returns text language sql security definer set search_path = '' as $$
  select case when c.audience in ('customer', 'shop', 'partner', 'investor', 'staff') then app.notify_token(c.audience, p_to) end from app.notify_class(p_template) c $$;

create function app.notify_view_who(p_who text) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('audience', split_part(p_who, ':', 1),
    'profile', coalesce((select jsonb_build_object('cadence', cadence, 'quiet_on', quiet_on, 'quiet_from', quiet_from, 'quiet_until', quiet_until) from zil.notify_profile where who = p_who),
                        jsonb_build_object('cadence', 'instant', 'quiet_on', true, 'quiet_from', 1260, 'quiet_until', 480)),
    'topics', (select coalesce(jsonb_agg(jsonb_build_object('topic', t.topic, 'label', t.label, 'hint', t.hint, 'locked', t.locked, 'channels', to_jsonb(t.channels),
        'on', (select coalesce(jsonb_object_agg(ch, coalesce((select enabled from zil.notify_pref p where p.who = p_who and p.topic = t.topic and p.channel = ch), true)), '{}'::jsonb) from unnest(t.channels) ch)) order by t.sort), '[]'::jsonb)
      from zil.notify_topic t where t.audience = split_part(p_who, ':', 1))) $$;

create function app.notify_save_who(p_who text, p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare t zil.notify_topic; ch text; v_on boolean; v_from integer; v_until integer; v_cad text := coalesce(nullif(p ->> 'cadence', ''), 'instant');
begin
  if v_cad not in ('instant', 'daily', 'weekly') then raise exception 'Choose at once, daily or weekly.' using errcode = '22023'; end if;
  v_from := split_part(coalesce(nullif(p ->> 'quiet_from', ''), '21:00'), ':', 1)::integer * 60 + split_part(coalesce(nullif(p ->> 'quiet_from', ''), '21:00'), ':', 2)::integer;
  v_until := split_part(coalesce(nullif(p ->> 'quiet_until', ''), '08:00'), ':', 1)::integer * 60 + split_part(coalesce(nullif(p ->> 'quiet_until', ''), '08:00'), ':', 2)::integer;
  if v_from not between 0 and 1439 or v_until not between 0 and 1439 then raise exception 'Give the quiet hours as times, like 21:00 and 08:00.' using errcode = '22023'; end if;
  insert into zil.notify_profile (who, cadence, quiet_on, quiet_from, quiet_until) values (p_who, v_cad, coalesce(p ->> 'quiet_on', '') in ('on', 'true', '1'), v_from, v_until)
  on conflict (who) do update set cadence = excluded.cadence, quiet_on = excluded.quiet_on, quiet_from = excluded.quiet_from, quiet_until = excluded.quiet_until, updated_at = now();
  for t in select * from zil.notify_topic where audience = split_part(p_who, ':', 1) and not locked loop
    foreach ch in array t.channels loop
      v_on := coalesce(p ->> ('t_' || t.topic || '_' || ch), '') in ('on', 'true', '1');
      insert into zil.notify_pref (who, topic, channel, enabled) values (p_who, t.topic, ch, v_on)
      on conflict (who, topic, channel) do update set enabled = excluded.enabled, updated_at = now() where zil.notify_pref.enabled is distinct from excluded.enabled;
    end loop;
  end loop;
  insert into app.audit_log (actor, action, subject, detail) values (split_part(p_who, ':', 1), 'notify_save', encode(public.digest(p_who, 'sha256'), 'hex'), jsonb_build_object('cadence', v_cad));
  return jsonb_build_object('ok', true);
exception when invalid_text_representation or datetime_field_overflow then
  raise exception 'Give the quiet hours as times, like 21:00 and 08:00.' using errcode = '22023';
end $$;

-- By link (every kind of person), by customer session (the customer, and their print shop when they own one) and by staff.
create function app.notify_by_token(p_token text, p jsonb default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_who text;
begin
  select who into v_who from zil.notify_token where token_sha256 = encode(public.digest(coalesce(p_token, ''), 'sha256'), 'hex');
  if v_who is null then return null; end if;
  if p is not null then perform app.notify_save_who(v_who, p); end if;
  return app.notify_view_who(v_who);
end $$;
create function app.customer_notify(p_customer uuid, p_audience text default 'customer', p jsonb default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare c zil.customers; v_who text;
begin
  select * into c from zil.customers where id = p_customer and deleted_at is null;
  if c.id is null then raise exception 'Please sign in again.' using errcode = '42501'; end if;
  if p_audience = 'shop' and app.shop_of(p_customer) is null then return null; end if;
  if p_audience not in ('customer', 'shop') then raise exception 'That is not available.' using errcode = '22023'; end if;
  v_who := app.nwho(p_audience, c.email);
  if p is not null then perform app.notify_save_who(v_who, p); end if;
  return app.notify_view_who(v_who);
end $$;
create function app.staff_notify(p_staff uuid, p jsonb default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_who text := (select app.nwho('staff', email) from app.staff where id = p_staff and active);
begin
  if v_who is null then raise exception 'You do not have access.' using errcode = '42501'; end if;
  if p is not null then perform app.notify_save_who(v_who, p); end if;
  return app.notify_view_who(v_who);
end $$;

-- ================================================================ 3. texts and phone alerts that cannot go
alter table zil.text_outbox drop constraint text_outbox_status_check;
alter table zil.text_outbox add constraint text_outbox_status_check check (status in ('queued', 'sent', 'failed', 'held', 'dropped'));
alter table zil.text_outbox add column not_before timestamptz, add column fallback jsonb, add column fell_back_at timestamptz;
create table zil.text_pause (id boolean primary key default true check (id), until timestamptz not null, reason text not null);

update zil.settings set value = value || '{"stale_hours": 12, "pause_minutes": 60}'::jsonb,
  label = label || '; hours after which an unsent text is dropped (its email went anyway); minutes the line pauses when it is out of credits' where key = 'texts';

-- The urgent text of a notice: only when the person keeps texts on for the topic, after their quiet hours (security
-- texts go at once), with what the fallback email needs.
select pg_temp.patch_fn('app.notice_after(text, text, jsonb, text)'::regprocedure,
  $o$and app.text_allowed(c.phone)$o$, $n$and app.text_allowed(c.phone) and app.notify_allows(p_template, p_to, 'text')$n$);
select pg_temp.patch_fn('app.notice_after(text, text, jsonb, text)'::regprocedure,
  $o$insert into zil.text_outbox (to_phone, body, signer, about_kind, about_id, template)
    values (c.phone, left(app.fill(k.text_body, p_vars), 300), coalesce(nullif(s ->> 'signer', ''), 'The team'), case when v_order is null then 'customer' else 'order' end, coalesce(v_order, c.id), k.template);$o$,
  $n$insert into zil.text_outbox (to_phone, body, signer, about_kind, about_id, template, not_before, fallback)
    values (c.phone, left(app.fill(k.text_body, p_vars), 300), coalesce(nullif(s ->> 'signer', ''), 'The team'), case when v_order is null then 'customer' else 'order' end, coalesce(v_order, c.id), k.template,
            case when k.topic <> 'account' then app.quiet_end(app.nwho('customer', c.email)) end, jsonb_strip_nulls(jsonb_build_object('to', lower(p_to), 'vars', coalesce(p_vars, '{}'::jsonb), 'dedupe', p_dedupe)));$n$);

-- A text that did not go: its email goes instead when it has not gone already (the person had switched it off, or it
-- sat in a digest).
create function app.text_fall_back(p_id uuid) returns boolean language plpgsql security definer set search_path = '' as $$
declare o zil.text_outbox; v boolean := false;
begin
  select * into o from zil.text_outbox where id = p_id for update;
  if o.id is null or o.fell_back_at is not null or o.template is null or o.fallback is null then return false; end if;
  -- the email queued with this text: the same dedupe key, or (without one) the same moment
  if exists (select 1 from zil.email_jobs j where j.template = o.template and j.to_address = o.fallback ->> 'to'
              and ((o.fallback ->> 'dedupe' is not null and j.dedupe_key = o.fallback ->> 'dedupe') or (o.fallback ->> 'dedupe' is null and j.created_at = o.created_at))) then
    update zil.email_jobs j set held_for = null where j.template = o.template and j.to_address = o.fallback ->> 'to' and j.held_for is not null and j.rendered_at is null
       and ((o.fallback ->> 'dedupe' is not null and j.dedupe_key = o.fallback ->> 'dedupe') or (o.fallback ->> 'dedupe' is null and j.created_at = o.created_at));
  else
    insert into zil.email_jobs (template, to_address, vars, category, dedupe_key) values (o.template, o.fallback ->> 'to', coalesce(o.fallback -> 'vars', '{}'::jsonb), 'transactional', 'textfb:' || o.id)
    on conflict (dedupe_key) do nothing;
    v := true;
  end if;
  update zil.text_outbox set fell_back_at = now(), fallback = null where id = p_id;
  return v;
end $$;

create or replace function app.text_result(p_id uuid, p_state text, p_hub_id text default null, p_error text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare o zil.text_outbox; v_pause integer := coalesce((app.setting('texts') ->> 'pause_minutes')::integer, 60);
begin
  select * into o from zil.text_outbox where id = p_id for update;
  if not found then return; end if;
  if p_state = 'sent' then
    update zil.text_outbox set status = 'sent', sent_at = now(), hub_id = left(p_hub_id, 100), error = null, fallback = null where id = p_id;
    insert into app.phone_message (id, thread_id, direction, at, body, sent_by, kind)
    values (coalesce(nullif(p_hub_id, ''), 'zil-' || p_id), app.phone_thread_for(o.to_phone), 'out', now(), o.body, o.staff_id, o.kind) on conflict (id) do nothing;
    delete from zil.text_pause where true;
  elsif p_error ~* '(credit|balance|insufficient funds|payment required)' then
    -- the line is out of credits: this text and the ones behind it fall back now, and the line rests before one more try
    update zil.text_outbox set status = 'failed', error = left(p_error, 200) where id = p_id;
    perform app.text_fall_back(p_id);
    if not exists (select 1 from zil.text_pause) then
      insert into app.alert (staff_id, code, tier, title, body, url, grp)
      select s.id, 'text_line_paused', 'urgent', 'The text line is out of credits', 'Texts fall back to their email until credits are added in the Almash hub.', '/admin/ops', 'system' from app.staff s where s.active and (s.owner or s.role = 'admin');
      perform app.email_staff('staff_text_line_paused', jsonb_build_object('minutes', v_pause), 'textpause:' || current_date);
    end if;
    insert into zil.text_pause (until, reason) values (now() + make_interval(mins => v_pause), left(p_error, 200)) on conflict (id) do update set until = excluded.until, reason = excluded.reason;
  elsif p_state = 'retry' and o.attempts < 5 then
    update zil.text_outbox set error = left(p_error, 200) where id = p_id;
  else
    update zil.text_outbox set status = case when p_state = 'held' then 'held' else 'failed' end, error = left(coalesce(p_error, 'not sent'), 200) where id = p_id;
    perform app.text_fall_back(p_id);
  end if;
end $$;

-- Before texts are taken: one that waited too long is dropped (a late "your proof is ready" helps nobody), and while
-- the line is paused the automatic ones fall back at once.
create or replace function app.texts_take(p_limit integer default 10) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_stale integer := coalesce((app.setting('texts') ->> 'stale_hours')::integer, 12); r record; v jsonb;
begin
  for r in select id from zil.text_outbox where status = 'queued' and coalesce(not_before, created_at) < now() - make_interval(hours => v_stale) for update skip locked loop
    update zil.text_outbox set status = 'dropped', error = 'too late to send' where id = r.id;
    perform app.text_fall_back(r.id);
  end loop;
  if exists (select 1 from zil.text_pause where until > now()) then
    for r in select id from zil.text_outbox where status = 'queued' and template is not null for update skip locked loop
      update zil.text_outbox set status = 'failed', error = 'the line is paused' where id = r.id;
      perform app.text_fall_back(r.id);
    end loop;
    return '[]'::jsonb;
  end if;
  with t as (
    update zil.text_outbox o set attempts = o.attempts + 1
    where o.id in (select id from zil.text_outbox where status = 'queued' and attempts < 5 and (not_before is null or not_before <= now()) order by created_at limit least(greatest(p_limit, 1), 50) for update skip locked)
    returning o.id, o.to_phone, o.body, o.kind, o.signer, o.created_at)
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'to', to_phone, 'body', body, 'kind', kind, 'signer', signer,
    'from_number_id', coalesce(app.setting('texts') ->> 'from_number_id', 'shared')) order by created_at), '[]'::jsonb) into v from t;
  return v;
end $$;

-- Phone alerts honour the choices and the quiet hours (an urgent one goes at once).
create or replace function app.push_on_notice() returns trigger language plpgsql security definer set search_path = app, zil, pg_temp as $$
declare v_email text := (select email from zil.customers where id = new.customer_id); v_quiet timestamptz;
begin
  if not app.notify_allows(new.template, v_email, 'push') then return new; end if;
  perform app.push_notify(new.customer_id, null, (select topic from zil.notice_kind where template = new.template), new.title, new.body, new.link, new.template, new.urgent);
  if not new.urgent then
    v_quiet := app.quiet_end(app.nwho('customer', v_email));
    if v_quiet is not null then
      update zil.push_outbox set send_after = v_quiet where status = 'queued' and created_at = now() and device_id in (select id from zil.push_device where customer_id = new.customer_id);
    end if;
  end if;
  return new;
end $$;

-- A phone that stopped taking alerts is forgotten (0028). When it was the person's last one, they are told how to turn
-- alerts back on: the app asks again the next time it is opened.
select pg_temp.patch_fn('app.push_result(jsonb)'::regprocedure, $o$declare r jsonb; o zil.push_outbox; n integer := 0;
begin$o$, $n$declare r jsonb; o zil.push_outbox; n integer := 0;
begin
  perform set_config('app.push_drop', '1', true);$n$);
create function app.push_device_gone() returns trigger language plpgsql security definer set search_path = '' as $$
declare c zil.customers; s app.staff;
begin
  if coalesce(current_setting('app.push_drop', true), '') <> '1' then return old; end if;
  if old.customer_id is not null and not exists (select 1 from zil.push_device where customer_id = old.customer_id) then
    select * into c from zil.customers where id = old.customer_id and deleted_at is null;
    if c.id is not null then
      perform app.email_enqueue('account_alerts_stopped', c.email, jsonb_build_object('first_name', split_part(coalesce(c.name, ''), ' ', 1)), 'transactional', 'pushstop:' || c.id || ':' || current_date);
    end if;
  elsif old.staff_id is not null and not exists (select 1 from zil.push_device where staff_id = old.staff_id) then
    select * into s from app.staff where id = old.staff_id and active;
    if s.id is not null then
      insert into app.alert (staff_id, code, tier, title, body, url, grp)
      values (s.id, 'alerts_stopped', 'normal', 'Phone alerts stopped', 'Your phone stopped taking alerts. Open the app and turn alerts on again.', '/staff', 'system');
    end if;
  end if;
  return old;
end $$;
create trigger push_device_gone after delete on zil.push_device for each row execute function app.push_device_gone();
insert into zil.notice_kind (template, urgent, topic, title, body, link, text_body) values
  ('account_alerts_stopped', false, 'account', 'Phone alerts stopped', 'Your phone stopped taking our alerts. Open the app and turn alerts on again to keep getting them.', '/account/updates', null);

-- ================================================================ 2. terms updated
create table zil.terms_version (
  audience     text not null check (audience in ('customer', 'shop', 'partner', 'investor', 'staff')),
  version      integer not null check (version >= 1),
  summary      text not null check (length(summary) between 10 and 600),
  url          text not null check (url ~ '^/[a-z0-9/_-]*$'),
  published_at timestamptz not null default now(),
  published_by uuid references app.staff (id) on delete set null,
  primary key (audience, version)
);
create index terms_version_by on zil.terms_version (published_by);
create table zil.terms_accept (
  who       text not null,
  audience  text not null,
  version   integer not null,
  at        timestamptz not null default now(),
  via       text not null default 'popup' check (via in ('popup', 'signup')),
  primary key (who, audience, version),
  foreign key (audience, version) references zil.terms_version (audience, version)
);
create index terms_accept_version on zil.terms_accept (audience, version);
insert into zil.terms_version (audience, version, summary, url) values
  ('customer', 1, 'The terms in force when the new site opened.', '/terms'), ('shop', 1, 'The print shop terms in force when the new site opened.', '/terms'),
  ('partner', 1, 'The partner terms in force when the new site opened.', '/terms'), ('investor', 1, 'The investor terms in force when the new site opened.', '/terms'),
  ('staff', 1, 'The staff rules in force when the new site opened.', '/terms');

-- The newest terms this person has not agreed to yet, or null. Version 1 is the starting point and asks nothing, and
-- a person who joined after a version was published agreed to it when they joined.
create function app.terms_pending(p_audience text, p_email text, p_since timestamptz default null) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('audience', v.audience, 'version', v.version, 'summary', v.summary, 'url', v.url, 'published', to_char(v.published_at at time zone 'America/Toronto', 'FMMonth FMDD, YYYY'))
    from zil.terms_version v
   where v.audience = p_audience and v.version > 1 and p_email is not null
     and v.version = (select max(version) from zil.terms_version where audience = p_audience)
     and (p_since is null or p_since < v.published_at)
     and not exists (select 1 from zil.terms_accept a where a.who = app.nwho(p_audience, p_email) and a.audience = v.audience and a.version = v.version) $$;
create function app.terms_accept(p_audience text, p_email text, p_version integer) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if p_email is null or not exists (select 1 from zil.terms_version where audience = p_audience and version = p_version) then raise exception 'Those terms were not found.' using errcode = '22023'; end if;
  insert into zil.terms_accept (who, audience, version) values (app.nwho(p_audience, p_email), p_audience, p_version) on conflict do nothing;
  if found then
    insert into app.audit_log (actor, action, subject, detail) values (p_audience, 'terms_accept', encode(public.digest(app.nwho(p_audience, p_email), 'sha256'), 'hex'), jsonb_build_object('audience', p_audience, 'version', p_version));
  end if;
  return jsonb_build_object('ok', true);
end $$;
-- Admin publishes new terms for one kind of person: everyone of that kind is emailed once and sees the pop-up.
create function app.terms_publish(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_aud text := p ->> 'audience'; v_sum text := btrim(coalesce(p ->> 'summary', '')); v_ver integer; r record; v_n integer := 0;
begin
  if v_aud not in ('customer', 'shop', 'partner', 'investor', 'staff') then raise exception 'Choose who the terms are for.' using errcode = '22023'; end if;
  if length(v_sum) < 10 then raise exception 'Say in a sentence or two what changed.' using errcode = '22023'; end if;
  select coalesce(max(version), 0) + 1 into v_ver from zil.terms_version where audience = v_aud;
  insert into zil.terms_version (audience, version, summary, url, published_by) values (v_aud, v_ver, left(v_sum, 600), coalesce(nullif(p ->> 'url', ''), '/terms'), p_staff);
  for r in
    select email from zil.customers where v_aud = 'customer' and deleted_at is null and email_verified
    union select m.email from zil.print_shop_members m join zil.print_shops s on s.id = m.shop_id where v_aud = 'shop' and s.status in ('approved', 'active', 'paused')
    union select email from zil.partners where v_aud = 'partner' and status = 'active'
    union select email from zil.investors where v_aud = 'investor' and status = 'active'
    union select email from app.staff where v_aud = 'staff' and active
  loop
    perform app.email_enqueue('account_terms_updated', r.email, jsonb_build_object('summary', v_sum, 'audience', v_aud, 'version', v_ver), case when v_aud = 'staff' then 'staff' else 'transactional' end, 'terms:' || v_aud || ':' || v_ver || ':' || r.email);
    v_n := v_n + 1;
  end loop;
  return jsonb_build_object('ok', true, 'version', v_ver, 'emailed', v_n);
end $$;
create function app.terms_admin() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('audience', v.audience, 'version', v.version, 'summary', v.summary, 'published_at', v.published_at,
      'accepted', (select count(*) from zil.terms_accept a where a.audience = v.audience and a.version = v.version)) order by v.published_at desc, v.audience), '[]'::jsonb) from zil.terms_version v $$;
create function app.customer_terms(p_customer uuid, p_accept jsonb default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare c zil.customers; v_shop uuid := app.shop_of(p_customer);
begin
  select * into c from zil.customers where id = p_customer and deleted_at is null;
  if c.id is null then return null; end if;
  if p_accept is not null and p_accept ->> 'audience' in ('customer', 'shop') then perform app.terms_accept(p_accept ->> 'audience', c.email, (p_accept ->> 'version')::integer); end if;
  return coalesce(case when v_shop is not null then app.terms_pending('shop', c.email, (select created_at from zil.print_shops where id = v_shop)) end, app.terms_pending('customer', c.email, c.created_at));
end $$;
create function app.staff_terms(p_staff uuid, p_accept jsonb default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare s app.staff;
begin
  select * into s from app.staff where id = p_staff and active;
  if s.id is null then return null; end if;
  if p_accept is not null then perform app.terms_accept('staff', s.email, (p_accept ->> 'version')::integer); end if;
  return app.terms_pending('staff', s.email, s.created_at);
end $$;
-- Partners and investors open their page with a private link: the link's hash names them.
create function app.portal_terms(p_audience text, p_sha256 text, p_accept jsonb default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_email text; v_since timestamptz;
begin
  if p_audience = 'partner' then select email, created_at into v_email, v_since from zil.partners where portal_sha256 = p_sha256;
  elsif p_audience = 'investor' then select email, created_at into v_email, v_since from zil.investors where portal_sha256 = p_sha256;
  end if;
  if v_email is null then return null; end if;
  if p_accept is not null then perform app.terms_accept(p_audience, v_email, (p_accept ->> 'version')::integer); end if;
  return jsonb_build_object('pending', app.terms_pending(p_audience, v_email, v_since), 'notify_token', app.notify_token(p_audience, v_email));
end $$;

-- ================================================================ 4. staff access, agreement, academy reminders, work chats
alter table app.staff add column last_seen_at timestamptz, add column suspended_at timestamptz, add column suspend_reason text, add column contractor boolean not null default false;
insert into zil.settings (key, value, label) values
  ('staff_access', '{"enabled": true, "idle_days": 5, "nudge_days": [2, 5, 9]}'::jsonb,
   'Staff access: suspend a staff member after this many days without opening the portal (owners and Admins are never suspended); days after joining on which an unfinished academy path gets a reminder'),
  ('work_chats', '{"groups": []}'::jsonb,
   'Work chats: the WhatsApp groups staff join, each {"key": "team", "name": "Zillions team", "link": "https://chat.whatsapp.com/...", "roles": ["sales", "support"]}. Only an Admin sees and changes the links here; staff see a link after signing the staff agreement');

create or replace function app.staff_state(p_id uuid, p_sid text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare s app.staff;
begin
  select * into s from app.staff where id = p_id;
  if s.id is not null and s.active and s.suspended_at is null and (s.last_seen_at is null or s.last_seen_at < now() - interval '10 minutes') then
    update app.staff set last_seen_at = now() where id = p_id;
  end if;
  return jsonb_build_object('active', coalesce(s.active, false), 'revoked', exists (select 1 from app.revoked_sessions where sid = p_sid), 'role', s.role, 'name', s.name,
    'suspended', s.suspended_at is not null);
end $$;
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, 'from app.staff where id = p_staff and active;', 'from app.staff where id = p_staff and active and suspended_at is null;');

create function app.staff_idle_job() returns jsonb language plpgsql security definer set search_path = '' as $$
declare cfg jsonb := coalesce(app.setting('staff_access'), '{}'::jsonb); v_days integer := greatest(coalesce((cfg ->> 'idle_days')::integer, 5), 2); r record; v_n integer := 0;
begin
  if coalesce((cfg ->> 'enabled')::boolean, true) is false then return jsonb_build_object('off', true); end if;
  for r in select * from app.staff where active and suspended_at is null and not owner and role <> 'admin'
              and coalesce(last_seen_at, last_sign_in_at, created_at) < now() - make_interval(days => v_days) for update loop
    update app.staff set suspended_at = now(), suspend_reason = v_days || ' days without opening the portal' where id = r.id;
    perform app.email_enqueue('staff_suspended', r.email, jsonb_build_object('first_name', split_part(r.name, ' ', 1), 'days', v_days), 'staff', 'suspend:' || r.id || ':' || current_date);
    insert into app.alert (staff_id, code, tier, title, body, url, grp)
    select s.id, 'staff_suspended', 'normal', r.name || ' was suspended', v_days || ' days without opening the portal. Restore access from Staff access.', '/admin/staff-access', 'system' from app.staff s where s.active and (s.owner or s.role = 'admin');
    insert into app.audit_log (actor, action, subject, detail) values ('system', 'staff_suspend', r.id::text, jsonb_build_object('days', v_days));
    v_n := v_n + 1;
  end loop;
  return jsonb_build_object('suspended', v_n);
end $$;
-- The suspended person asks for access back (the door is closed to them, so the server passes who they are).
create function app.staff_restore_request(p_staff uuid, p_note text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare s app.staff;
begin
  select * into s from app.staff where id = p_staff and active and suspended_at is not null;
  if s.id is null then raise exception 'Your access is not suspended.' using errcode = '22023'; end if;
  if length(btrim(coalesce(p_note, ''))) < 5 then raise exception 'Say in a few words why you were away.' using errcode = '22023'; end if;
  if not exists (select 1 from app.todo where source = 'restore:' || s.id and done_at is null) then
    insert into app.todo (title, priority, source, kind, role, detail, url, object_id, due)
    values (s.name || ' asks for access back', 2, 'restore:' || s.id, 'staff', 'admin', left(btrim(p_note), 500), '/admin/staff-access', s.id::text, current_date + 1);
    perform app.email_staff('staff_restore_requested', jsonb_build_object('name', s.name, 'note', left(btrim(p_note), 500)), 'restore:' || s.id || ':' || current_date);
  end if;
  return jsonb_build_object('ok', true);
end $$;
create function app.staff_access_do(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare s app.staff; v_what text := p ->> 'what';
begin
  select * into s from app.staff where id = (p ->> 'id')::uuid for update;
  if s.id is null then raise exception 'That staff member was not found.' using errcode = 'P0002'; end if;
  if v_what = 'restore' then
    if s.suspended_at is null then raise exception 'Their access is not suspended.' using errcode = '22023'; end if;
    update app.staff set suspended_at = null, suspend_reason = null, last_seen_at = now() where id = s.id;
    update app.todo set done_at = now() where source = 'restore:' || s.id and done_at is null;
    perform app.email_enqueue('staff_restored', s.email, jsonb_build_object('first_name', split_part(s.name, ' ', 1)), 'staff', 'restored:' || s.id || ':' || now()::date);
  elsif v_what = 'suspend' then
    if s.owner then raise exception 'An owner cannot be suspended.' using errcode = '22023'; end if;
    if length(btrim(coalesce(p ->> 'reason', ''))) < 5 then raise exception 'Give the reason.' using errcode = '22023'; end if;
    update app.staff set suspended_at = now(), suspend_reason = left(btrim(p ->> 'reason'), 200) where id = s.id;
    perform app.email_enqueue('staff_suspended', s.email, jsonb_build_object('first_name', split_part(s.name, ' ', 1), 'reason', left(btrim(p ->> 'reason'), 200)), 'staff', 'suspend:' || s.id || ':' || now()::date);
  elsif v_what = 'contractor' then
    update app.staff set contractor = coalesce(p ->> 'contractor', '') in ('on', 'true', '1') where id = s.id;
  else raise exception 'That action is not available.' using errcode = '22023';
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- The staff agreement: confidentiality and non-solicitation for everyone; the non-compete part only for contractors.
create table zil.staff_agreement_text (
  version      integer primary key check (version >= 1),
  body         text not null check (length(body) > 200),
  contractor   text not null check (length(contractor) > 50),
  published_at timestamptz not null default now()
);
create table zil.staff_agreement (
  staff_id    uuid not null references app.staff (id) on delete cascade,
  version     integer not null references zil.staff_agreement_text (version),
  contractor  boolean not null,
  signed_name text not null check (length(signed_name) between 3 and 120),
  body_sha256 text not null,
  signed_at   timestamptz not null default now(),
  primary key (staff_id, version)
);
create index staff_agreement_version on zil.staff_agreement (version);
insert into zil.staff_agreement_text (version, body, contractor) values (1,
$t$Staff agreement with Zillions

1. Confidential information. While you work with Zillions and afterwards, you keep private everything that is not public: customer names and contact details, artwork and designs, prices and costs, print shop and provider terms, sales figures, plans, sign-in details and the contents of the staff portal and work chats. You use it only to do your work, you do not copy it to personal devices or accounts beyond what the work needs, and you return or delete it when your work ends.

2. Customer artwork. Artwork and logos belong to the customers who sent them. You do not reuse, share or publish them outside the order they were sent for.

3. Non-solicitation. For 12 months after your work with Zillions ends, you do not ask Zillions customers, print shops, providers or staff you dealt with to move their business or their work away from Zillions.

4. Accounts and tools. Your sign-in is yours alone. You keep two-step sign-in on, you do not share access, and you tell an Admin at once if a device or an account is lost or misused.

5. Work product. What you make for Zillions as part of your work belongs to Zillions.

6. After your work ends. Sections 1, 2, 3 and 5 keep applying.

By typing your full name and pressing "I agree", you sign this agreement.$t$,
$t$7. Non-competition (contractors only). While your contract runs and for 6 months after it ends, you do not provide the same service to a business that sells custom printed merchandise to customers in Canada in direct competition with Zillions, where you would use what you learned here. This section does not apply to employees.$t$);

create function app.staff_agreement_view(p_staff uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('version', t.version, 'contractor', s.contractor, 'body', t.body || case when s.contractor then E'\n\n' || t.contractor else '' end,
      'signed_at', a.signed_at, 'signed_name', a.signed_name, 'name', s.name)
    from app.staff s cross join lateral (select * from zil.staff_agreement_text order by version desc limit 1) t
    left join zil.staff_agreement a on a.staff_id = s.id and a.version = t.version
   where s.id = p_staff $$;
create function app.staff_agreement_signed(p_staff uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from zil.staff_agreement a where a.staff_id = p_staff and a.version = (select max(version) from zil.staff_agreement_text)) $$;
create function app.staff_agreement_sign(p_staff uuid, p_name text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare s app.staff; t zil.staff_agreement_text; v_body text;
begin
  select * into s from app.staff where id = p_staff and active and suspended_at is null;
  if s.id is null then raise exception 'You do not have access.' using errcode = '42501'; end if;
  select * into t from zil.staff_agreement_text order by version desc limit 1;
  if lower(regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g')) <> lower(regexp_replace(btrim(s.name), '\s+', ' ', 'g')) then
    raise exception 'Type your full name as it is on your account: %.', s.name using errcode = '22023';
  end if;
  v_body := t.body || case when s.contractor then E'\n\n' || t.contractor else '' end;
  insert into zil.staff_agreement (staff_id, version, contractor, signed_name, body_sha256) values (s.id, t.version, s.contractor, btrim(p_name), encode(public.digest(v_body, 'sha256'), 'hex'))
  on conflict do nothing;
  if found then
    insert into app.audit_log (actor, action, subject, detail) values (s.id::text, 'staff_agreement_sign', s.id::text, jsonb_build_object('version', t.version, 'contractor', s.contractor));
    perform app.email_enqueue('staff_agreement_signed', s.email, jsonb_build_object('first_name', split_part(s.name, ' ', 1), 'name', s.name, 'version', t.version, 'contractor', s.contractor,
      'signed', to_char(now() at time zone 'America/Toronto', 'FMMonth FMDD, YYYY')), 'staff', 'staffagr:' || s.id || ':' || t.version);
    insert into app.alert (staff_id, code, tier, title, body, url, grp)
    select a.id, 'staff_agreement_signed', 'digest', s.name || ' signed the staff agreement', 'Version ' || t.version || '.', '/admin/staff-access', 'system' from app.staff a where a.active and (a.owner or a.role = 'admin') and a.id <> s.id;
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- Academy reminders: on each listed day after joining, a person whose path is not passed (or whose agreement is not
-- signed, which comes first) gets one reminder.
create function app.academy_nudge_job() returns jsonb language plpgsql security definer set search_path = '' as $$
declare cfg jsonb := coalesce(app.setting('staff_access'), '{}'::jsonb); r record; v_n integer := 0; v_day integer; v_signed boolean;
begin
  for r in select s.* from app.staff s where s.active and s.suspended_at is null and not s.owner loop
    v_day := (current_date - r.created_at::date);
    continue when not (coalesce(cfg -> 'nudge_days', '[2, 5, 9]'::jsonb) @> to_jsonb(v_day));
    v_signed := app.staff_agreement_signed(r.id);
    continue when v_signed and not coalesce((app.learn_gate(r.id) ->> 'blocked')::boolean, false)
      and not exists (select 1 from app.academy_path p join app.academy_path_section ps on ps.path_code = p.code
                       where app.learn_role(r.id) = any (p.roles) and not exists (select 1 from app.academy_attempt a where a.staff_id = r.id and a.section_id = ps.section_id and a.passed));
    if app.email_enqueue('staff_academy_reminder', r.email, jsonb_build_object('first_name', split_part(r.name, ' ', 1), 'agreement', not v_signed), 'staff', 'nudge:' || r.id || ':' || v_day) is not null then
      insert into app.alert (staff_id, code, tier, title, body, url, grp)
      values (r.id, 'academy_reminder', 'normal', case when v_signed then 'Finish your academy path' else 'Sign your staff agreement' end,
              case when v_signed then 'Your training path is not finished yet.' else 'The agreement comes first, then the academy opens.' end, case when v_signed then '/staff/academy' else '/staff/agreement' end, 'system');
      v_n := v_n + 1;
    end if;
  end loop;
  return jsonb_build_object('reminded', v_n);
end $$;

-- The work chats step: the groups for the person's role, the member tag to set in each, and what they confirmed. A
-- group's link is shown only after the staff agreement is signed.
create table zil.staff_chat_step (
  staff_id  uuid not null references app.staff (id) on delete cascade,
  group_key text not null check (group_key ~ '^[a-z0-9_-]{2,40}$'),
  joined_at timestamptz,
  tagged_at timestamptz,
  primary key (staff_id, group_key)
);
create function app.staff_work_chats(p_staff uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('signed', app.staff_agreement_signed(s.id), 'tag', s.name || ' (Zillions ' || initcap(s.role) || ')',
    'groups', (select coalesce(jsonb_agg(jsonb_build_object('key', g ->> 'key', 'name', g ->> 'name',
        'link', case when app.staff_agreement_signed(s.id) and g ->> 'link' ~ '^https://chat\.whatsapp\.com/[A-Za-z0-9]+$' then g ->> 'link' end,
        'joined_at', c.joined_at, 'tagged_at', c.tagged_at)), '[]'::jsonb)
      from jsonb_array_elements(coalesce(app.setting('work_chats') -> 'groups', '[]'::jsonb)) g
      left join zil.staff_chat_step c on c.staff_id = s.id and c.group_key = g ->> 'key'
     where (g -> 'roles' is null or g -> 'roles' @> to_jsonb(s.role) or s.owner or s.role = 'admin') and g ->> 'key' ~ '^[a-z0-9_-]{2,40}$'))
    from app.staff s where s.id = p_staff $$;
create function app.staff_chat_confirm(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_key text := p ->> 'key'; v_what text := p ->> 'what';
begin
  if not app.staff_agreement_signed(p_staff) then raise exception 'Sign your staff agreement first.' using errcode = '22023'; end if;
  if not exists (select 1 from jsonb_array_elements(app.staff_work_chats(p_staff) -> 'groups') g where g ->> 'key' = v_key) then raise exception 'That group is not on your list.' using errcode = '22023'; end if;
  if v_what not in ('joined', 'tagged') then raise exception 'That action is not available.' using errcode = '22023'; end if;
  insert into zil.staff_chat_step (staff_id, group_key) values (p_staff, v_key) on conflict do nothing;
  if v_what = 'joined' then update zil.staff_chat_step set joined_at = coalesce(joined_at, now()) where staff_id = p_staff and group_key = v_key;
  else
    if (select joined_at is null from zil.staff_chat_step where staff_id = p_staff and group_key = v_key) then raise exception 'Join the group first.' using errcode = '22023'; end if;
    update zil.staff_chat_step set tagged_at = coalesce(tagged_at, now()) where staff_id = p_staff and group_key = v_key;
  end if;
  return jsonb_build_object('ok', true);
end $$;
create function app.staff_access_view() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('idle_days', coalesce((app.setting('staff_access') ->> 'idle_days')::integer, 5),
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'role', s.role, 'owner', s.owner, 'active', s.active, 'contractor', s.contractor,
        'last_seen_at', coalesce(s.last_seen_at, s.last_sign_in_at), 'suspended_at', s.suspended_at, 'suspend_reason', s.suspend_reason,
        'agreement_signed', app.staff_agreement_signed(s.id), 'academy_blocked', coalesce((app.learn_gate(s.id) ->> 'blocked')::boolean, false),
        'chats_done', not exists (select 1 from jsonb_array_elements(app.staff_work_chats(s.id) -> 'groups') g where g ->> 'tagged_at' is null),
        'asked', (select detail from app.todo t where t.source = 'restore:' || s.id and t.done_at is null limit 1)) order by (s.suspended_at is not null) desc, s.name), '[]'::jsonb)
      from app.staff s where s.active)) $$;

-- ================================================================ 5. lead sources and repeats
alter table app.lead drop constraint lead_status_check;
alter table app.lead add constraint lead_status_check check (status in ('new', 'contacted', 'won', 'lost', 'spam', 'merged'));
alter table app.lead add column source_label text, add column source_detail jsonb not null default '{}'::jsonb, add column repeat_of uuid references app.lead (id) on delete set null;
create index lead_repeat_of on app.lead (repeat_of);
create index lead_email_open on app.lead (lower(email)) where status in ('new', 'contacted');

-- Where a visit came from, in plain words: the tagged source of a link first, then the site that sent the visitor.
create function app.source_label(p_utm jsonb, p_referrer text) returns text language sql immutable set search_path = '' as $$
  select case
    when coalesce(p_utm ->> 'source', p_utm ->> 'utm_source') = 'listing' then 'Listing'
    when nullif(coalesce(p_utm ->> 'source', p_utm ->> 'utm_source'), '') is not null then initcap(left(regexp_replace(coalesce(p_utm ->> 'source', p_utm ->> 'utm_source'), '[^A-Za-z0-9 ._-]', '', 'g'), 40))
      || case when coalesce(p_utm ->> 'medium', p_utm ->> 'utm_medium') in ('cpc', 'paid', 'ppc') then ' ads' else '' end
    when p_referrer ~* '^https?://([a-z0-9-]+\.)*google\.' then 'Google search'
    when p_referrer ~* '^https?://([a-z0-9-]+\.)*bing\.' then 'Bing search'
    when p_referrer ~* '^https?://([a-z0-9-]+\.)*duckduckgo\.' then 'DuckDuckGo search'
    when p_referrer ~* '^https?://([a-z0-9-]+\.)*(facebook|fb)\.' then 'Facebook'
    when p_referrer ~* '^https?://([a-z0-9-]+\.)*instagram\.' then 'Instagram'
    when p_referrer ~* '^https?://([a-z0-9-]+\.)*tiktok\.' then 'TikTok'
    when p_referrer ~* '^https?://([a-z0-9-]+\.)*linkedin\.' then 'LinkedIn'
    when p_referrer ~* '^https?://([a-z0-9-]+\.)*(chatgpt|openai|perplexity|claude)\.' then 'AI assistant'
    when p_referrer ~ '^https?://[^/]+' then 'Link from ' || left(substring(p_referrer from '^https?://(?:www\.)?([^/:?#]+)'), 60)
    else 'Direct' end $$;
create function app.lead_source_fill() returns trigger language plpgsql security definer set search_path = '' as $$
declare f app.visitor_signal; v_utm jsonb;
begin
  if new.visitor is not null then
    select * into f from app.visitor_signal where visitor = new.visitor and at > now() - interval '30 days' order by (utm <> '{}'::jsonb) desc, at limit 1;
  end if;
  v_utm := coalesce(nullif(new.detail -> 'utm', 'null'::jsonb), f.utm, '{}'::jsonb);
  if jsonb_typeof(v_utm) <> 'object' then v_utm := '{}'::jsonb; end if;
  new.source_label := coalesce(new.source_label, app.source_label(v_utm, f.referrer));
  new.source_detail := jsonb_strip_nulls(jsonb_build_object('source', coalesce(v_utm ->> 'source', v_utm ->> 'utm_source'), 'medium', coalesce(v_utm ->> 'medium', v_utm ->> 'utm_medium'),
    'campaign', left(coalesce(v_utm ->> 'campaign', v_utm ->> 'utm_campaign'), 80), 'term', left(coalesce(v_utm ->> 'term', v_utm ->> 'utm_term'), 120),
    'referrer', left(substring(f.referrer from '^https?://([^/?#]+)'), 120), 'landing', left(f.path, 200)));
  if new.repeat_of is null and new.kind <> 'game' then
    select id into new.repeat_of from app.lead l
     where l.status in ('new', 'contacted') and l.id <> new.id and ((new.email is not null and lower(l.email) = lower(new.email)) or (new.phone is not null and l.phone = new.phone))
     order by l.created_at limit 1;
  end if;
  return new;
end $$;
create trigger lead_source_fill before insert on app.lead for each row execute function app.lead_source_fill();

-- Merge a repeat into the lead it repeats: everything that points at it moves over, missing details are filled.
create function app.lead_merge(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare a app.lead; b app.lead; fk record;
begin
  select * into a from app.lead where id = (p ->> 'id')::uuid for update;
  if a.id is null then raise exception 'That lead was not found.' using errcode = 'P0002'; end if;
  select * into b from app.lead where id = coalesce(nullif(p ->> 'into', '')::uuid, a.repeat_of) for update;
  if b.id is null or b.id = a.id then raise exception 'Choose the lead to merge into.' using errcode = '22023'; end if;
  if b.status = 'merged' then raise exception 'That lead was merged already.' using errcode = '22023'; end if;
  if not (app.lead_seen(a.owner_id) and app.lead_seen(b.owner_id)) then raise exception 'You can merge only leads you can open.' using errcode = '42501'; end if;
  for fk in select c.conrelid::regclass as tbl, att.attname as col from pg_catalog.pg_constraint c join pg_catalog.pg_attribute att on att.attrelid = c.conrelid and att.attnum = c.conkey[1]
             where c.contype = 'f' and c.confrelid = 'app.lead'::regclass and cardinality(c.conkey) = 1 and not (c.conrelid = 'app.lead'::regclass) loop
    execute format('update %s set %I = $1 where %I = $2', fk.tbl, fk.col, fk.col) using b.id, a.id;
  end loop;
  update app.lead set name = coalesce(name, a.name), phone = coalesce(phone, a.phone), email = coalesce(email, a.email), detail = a.detail || detail,
    message = case when a.message is not null and a.message is distinct from message then left(coalesce(message || E'\n\n', '') || a.message, 4000) else message end,
    value_cents = greatest(value_cents, a.value_cents), updated_at = now() where id = b.id;
  update app.lead set status = 'merged', repeat_of = b.id, updated_at = now() where id = a.id;
  update app.lead set repeat_of = b.id where repeat_of = a.id and id <> b.id;
  insert into zil.lead_notes (lead_id, staff_id, note) values (b.id, p_staff, 'Merged a repeat request from ' || to_char(a.created_at at time zone 'America/Toronto', 'FMMonth FMDD') || coalesce(' (' || a.source_label || ')', '') || '.');
  perform app.live_bump(array['leads']);
  return jsonb_build_object('ok', true, 'into', b.id);
end $$;
select pg_temp.patch_fn('app.lead_json(app.lead)'::regprocedure, $o$'notes', (select$o$,
  $n$'source_label', l.source_label, 'source_detail', l.source_detail, 'repeat_of', l.repeat_of,
    'repeat_of_name', (select coalesce(r.name, r.email) from app.lead r where r.id = l.repeat_of),
    'repeats', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'at', r.created_at, 'kind', r.kind, 'source_label', r.source_label) order by r.created_at), '[]'::jsonb) from app.lead r where r.repeat_of = l.id and r.status <> 'merged'),
    'notes', (select$n$);

-- ================================================================ 6. listings and the social content calendar
create table zil.listings (
  id         uuid primary key default gen_random_uuid(),
  code       text not null unique check (code ~ '^[a-z0-9]{6,12}$'),
  kind       text not null check (kind in ('print_shop', 'customer')),
  channel    text not null check (channel in ('kijiji', 'facebook', 'linkedin', 'indeed', 'nextdoor', 'other')),
  area       text not null check (length(area) between 2 and 80),
  title      text not null check (length(title) between 5 and 120),
  body       text not null check (length(body) between 20 and 3000),
  status     text not null default 'draft' check (status in ('draft', 'posted', 'ended')),
  posted_url text check (posted_url is null or (posted_url ~ '^https://[^\s]+$' and length(posted_url) <= 300)),
  created_by uuid references app.staff (id) on delete set null,
  created_at timestamptz not null default now(),
  posted_at  timestamptz,
  ended_at   timestamptz
);
create index listings_created_by on zil.listings (created_by);
create function app.listing_act(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_what text := p ->> 'what'; l zil.listings; v_kind text := p ->> 'kind'; v_area text := btrim(coalesce(p ->> 'area', '')); v_code text; v_origin text := app.setting('site') ->> 'origin'; v_link text;
begin
  if v_what = 'draft' then
    if v_kind not in ('print_shop', 'customer') then raise exception 'Choose who the listing is for.' using errcode = '22023'; end if;
    if length(v_area) < 2 then raise exception 'Give the city or area.' using errcode = '22023'; end if;
    v_code := substr(encode(public.gen_random_bytes(8), 'hex'), 1, 8);
    v_link := v_origin || case v_kind when 'print_shop' then '/for-print-shops' else '/quote' end || '?utm_source=listing&utm_medium=' || coalesce(nullif(p ->> 'channel', ''), 'other') || '&utm_campaign=' || v_code;
    insert into zil.listings (code, kind, channel, area, title, body, created_by)
    values (v_code, v_kind, coalesce(nullif(p ->> 'channel', ''), 'other'), v_area,
      case v_kind when 'print_shop' then 'Print shops in ' || v_area || ': take paid print jobs from Zillions' else 'Custom printed shirts, hoodies and merch in ' || v_area end,
      case v_kind when 'print_shop' then
        'Zillions sends paid print jobs to partner print shops in ' || v_area || E'.\n\nYou print and ship. We bring the orders, the artwork approved by the customer and the blanks.\n\n'
        || E'What you get:\n- Jobs matched to the methods you run (screen print, embroidery, DTF, DTG)\n- Your own per-piece rates\n- Payouts after each job ships\n- A free store page of your own on our platform\n\nApply here: ' || v_link
      else
        'Custom shirts, hoodies, hats and bags for teams, events and businesses in ' || v_area || E'.\n\nPick a product, add your logo and see the price before you order. We send a proof before anything is printed.\n\n'
        || E'- Screen print, embroidery, DTF and DTG\n- Bulk prices from 12 pieces\n- A quote the same business day\n\nGet a price: ' || v_link end, p_staff)
    returning * into l;
    return jsonb_build_object('ok', true, 'id', l.id);
  end if;
  select * into l from zil.listings where id = (p ->> 'id')::uuid for update;
  if l.id is null then raise exception 'That listing was not found.' using errcode = 'P0002'; end if;
  if v_what = 'save' then
    if l.status <> 'draft' then raise exception 'Only a draft can be changed.' using errcode = '22023'; end if;
    if position(l.code in coalesce(p ->> 'body', '')) = 0 then raise exception 'Keep the link in the text: it counts what the listing brings in.' using errcode = '22023'; end if;
    update zil.listings set title = btrim(p ->> 'title'), body = btrim(p ->> 'body') where id = l.id;
  elsif v_what = 'posted' then
    if l.status = 'ended' then raise exception 'This listing has ended.' using errcode = '22023'; end if;
    update zil.listings set status = 'posted', posted_at = coalesce(posted_at, now()), posted_url = nullif(btrim(coalesce(p ->> 'posted_url', '')), '') where id = l.id;
  elsif v_what = 'ended' then
    update zil.listings set status = 'ended', ended_at = now() where id = l.id;
  else raise exception 'That action is not available.' using errcode = '22023';
  end if;
  return jsonb_build_object('ok', true, 'id', l.id);
end $$;
create function app.listings_view() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('rows', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'code', l.code, 'kind', l.kind, 'channel', l.channel, 'area', l.area, 'title', l.title, 'body', l.body, 'status', l.status,
      'posted_url', l.posted_url, 'created_at', l.created_at, 'posted_at', l.posted_at, 'by', (select name from app.staff s where s.id = l.created_by),
      'leads', (select count(*) from app.lead d where d.source_detail ->> 'source' = 'listing' and d.source_detail ->> 'campaign' = l.code),
      'won', (select count(*) from app.lead d where d.source_detail ->> 'source' = 'listing' and d.source_detail ->> 'campaign' = l.code and d.status = 'won')) order by l.created_at desc), '[]'::jsonb) from zil.listings l),
    'shops', (select coalesce(jsonb_agg(jsonb_build_object('province', province, 'active', n) order by province), '[]'::jsonb) from (select province, count(*) n from zil.print_shops where status = 'active' and not is_test group by province) x)) $$;

create table zil.social_posts (
  id         uuid primary key default gen_random_uuid(),
  month      date not null check (extract(day from month) = 1),
  channel    text not null check (channel in ('instagram', 'tiktok', 'facebook', 'linkedin')),
  day        date not null,
  pillar     text not null check (length(pillar) between 3 and 40),
  caption    text not null check (length(caption) between 10 and 2200),
  status     text not null default 'draft' check (status in ('draft', 'approved', 'rejected', 'posted')),
  note       text,
  decided_by uuid references app.staff (id) on delete set null,
  decided_at timestamptz,
  posted_at  timestamptz,
  created_at timestamptz not null default now(),
  unique (month, channel, day),
  check (status <> 'posted' or decided_at is not null)
);
create index social_posts_decided_by on zil.social_posts (decided_by);
insert into zil.settings (key, value, label) values
  ('social', '{"enabled": true, "per_week": {"instagram": 3, "tiktok": 2, "facebook": 2, "linkedin": 1}, "plan_day": 20}'::jsonb,
   'Content calendar: posts a week per channel in the monthly plan, and the day of the month on which next month''s plan is written. Every post waits for a staff approval');

-- The monthly plan: per channel, the set number of posts a week on spread days, each from a pillar and a real product
-- or method of the catalogue. Every post starts as a draft; a post can be marked posted only once approved.
create function app.social_plan_make(p_month date) returns integer language plpgsql security definer set search_path = '' as $$
declare cfg jsonb := coalesce(app.setting('social'), '{}'::jsonb); v_m date := date_trunc('month', p_month)::date; ch text; v_per integer; d date; v_i integer := 0; v_n integer := 0; v_week integer;
  v_slots integer[]; v_prod text[]; v_pillars text[] := array['Product spotlight', 'How it is made', 'Customer story', 'Tip', 'Behind the scenes', 'Offer']; v_pillar text; v_p text; v_cap text;
  v_origin text := app.setting('site') ->> 'origin';
begin
  select coalesce(array_agg(name order by name), array['custom shirts']) into v_prod from (select name from zil.products where is_active order by name limit 40) x;
  foreach ch in array array['instagram', 'tiktok', 'facebook', 'linkedin'] loop
    v_per := least(greatest(coalesce((cfg #>> array['per_week', ch])::integer, 2), 0), 7);
    continue when v_per = 0;
    v_slots := case v_per when 1 then array[3] when 2 then array[2, 4] when 3 then array[1, 3, 5] when 4 then array[1, 2, 4, 5] when 5 then array[1, 2, 3, 4, 5] when 6 then array[1, 2, 3, 4, 5, 6] else array[1, 2, 3, 4, 5, 6, 7] end;
    for d in select g::date from generate_series(v_m, (v_m + interval '1 month - 1 day')::date, interval '1 day') g loop
      continue when not (extract(isodow from d)::integer = any (v_slots));
      v_i := v_i + 1;
      v_pillar := v_pillars[1 + (v_i % array_length(v_pillars, 1))];
      v_p := v_prod[1 + (v_i % array_length(v_prod, 1))];
      v_cap := case v_pillar
        when 'Product spotlight' then v_p || ', printed your way. Add your logo and see the price before you order: ' || v_origin || '/catalog'
        when 'How it is made' then 'From artwork to finished piece: how we print ' || lower(v_p) || '. You approve a proof before anything is printed.'
        when 'Customer story' then 'A recent order: ' || lower(v_p) || ' for a local team. (Staff: add the photo and the customer''s first name only with their permission.)'
        when 'Tip' then 'Tip: send vector artwork (AI, EPS, PDF or SVG) for the sharpest print. Not sure what you have? Send it and we check it for free.'
        when 'Behind the scenes' then 'Behind the scenes at our partner print shops: quality check photos on every job before it ships.'
        else 'Bulk prices from 12 pieces and a quote the same business day: ' || v_origin || '/quote' end;
      insert into zil.social_posts (month, channel, day, pillar, caption) values (v_m, ch, d, v_pillar, v_cap) on conflict (month, channel, day) do nothing;
      if found then v_n := v_n + 1; end if;
    end loop;
  end loop;
  return v_n;
end $$;
create function app.social_job(p_today date default (now() at time zone 'America/Toronto')::date) returns jsonb language plpgsql security definer set search_path = '' as $$
declare cfg jsonb := coalesce(app.setting('social'), '{}'::jsonb); v_next date := (date_trunc('month', p_today) + interval '1 month')::date; v_n integer;
begin
  if coalesce((cfg ->> 'enabled')::boolean, true) is false or extract(day from p_today) < coalesce((cfg ->> 'plan_day')::integer, 20) then return jsonb_build_object('made', 0); end if;
  if exists (select 1 from zil.social_posts where month = v_next) then return jsonb_build_object('made', 0); end if;
  v_n := app.social_plan_make(v_next);
  if v_n > 0 then
    perform app.email_staff('staff_social_plan_ready', jsonb_build_object('month', to_char(v_next, 'FMMonth YYYY'), 'posts', v_n), 'social:' || v_next);
    insert into app.alert (staff_id, code, tier, title, body, url, grp)
    select s.id, 'social_plan', 'digest', 'The ' || to_char(v_next, 'FMMonth') || ' content plan is ready', v_n || ' posts wait for approval.', '/staff/social', 'marketing' from app.staff s where s.active and (s.owner or s.role in ('admin', 'sales'));
  end if;
  return jsonb_build_object('made', v_n);
end $$;
create function app.social_view(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  with m as (select coalesce(nullif(p ->> 'month', '')::date, (select max(month) from zil.social_posts), date_trunc('month', now())::date) as month)
  select jsonb_build_object('month', (select month from m), 'months', (select coalesce(jsonb_agg(distinct month), '[]'::jsonb) from zil.social_posts),
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'channel', s.channel, 'day', s.day, 'pillar', s.pillar, 'caption', s.caption, 'status', s.status, 'note', s.note,
        'by', (select name from app.staff x where x.id = s.decided_by)) order by s.day, s.channel), '[]'::jsonb) from zil.social_posts s where s.month = (select month from m))) $$;
create function app.social_act(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare s zil.social_posts; v_what text := p ->> 'what';
begin
  if v_what = 'plan' then return jsonb_build_object('ok', true, 'made', app.social_plan_make(coalesce(nullif(p ->> 'month', '')::date, (date_trunc('month', now()) + interval '1 month')::date))); end if;
  select * into s from zil.social_posts where id = (p ->> 'id')::uuid for update;
  if s.id is null then raise exception 'That post was not found.' using errcode = 'P0002'; end if;
  if v_what = 'approve' then
    if s.status = 'posted' then raise exception 'This post went out already.' using errcode = '22023'; end if;
    update zil.social_posts set status = 'approved', caption = coalesce(nullif(btrim(p ->> 'caption'), ''), caption), decided_by = p_staff, decided_at = now(), note = null where id = s.id;
  elsif v_what = 'reject' then
    if s.status = 'posted' then raise exception 'This post went out already.' using errcode = '22023'; end if;
    if length(btrim(coalesce(p ->> 'note', ''))) < 3 then raise exception 'Say why, so the next plan is better.' using errcode = '22023'; end if;
    update zil.social_posts set status = 'rejected', decided_by = p_staff, decided_at = now(), note = left(btrim(p ->> 'note'), 300) where id = s.id;
  elsif v_what = 'posted' then
    if s.status <> 'approved' then raise exception 'Only an approved post can go out. Approve it first.' using errcode = '22023'; end if;
    update zil.social_posts set status = 'posted', posted_at = now() where id = s.id;
  else raise exception 'That action is not available.' using errcode = '22023';
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- ================================================================ 7. evidence for every charge, and the card dispute kit
alter table zil.shop_charges add column evidence_state text not null default 'ok' check (evidence_state in ('ok', 'blocked', 'override')),
  add column override_reason text, add column override_by uuid references app.staff (id) on delete set null;
create index shop_charges_override_by on zil.shop_charges (override_by);
create table zil.fee_evidence (
  id        uuid primary key default gen_random_uuid(),
  charge_id uuid not null references zil.shop_charges (id) on delete cascade,
  kind      text not null check (kind in ('claim_photo', 'qc_photo', 'note')),
  ref       text,
  note      text check (note is null or length(note) between 10 and 1000),
  auto      boolean not null default false,
  added_by  uuid references app.staff (id) on delete set null,
  at        timestamptz not null default now(),
  unique (charge_id, kind, ref)
);
create index fee_evidence_added_by on zil.fee_evidence (added_by);

-- Gather what proves a charge: the customer's photos on the problem report and the shop's own quality check photos of
-- the job. A charge with no photo is blocked (it is not taken from a payout) until one exists or an Admin overrides.
create function app.fee_evidence_refresh(p_charge uuid) returns text language plpgsql security definer set search_path = '' as $$
declare c zil.shop_charges; v_photos integer; v_state text;
begin
  select * into c from zil.shop_charges where id = p_charge for update;
  if c.id is null then return null; end if;
  if c.claim_id is not null then
    insert into zil.fee_evidence (charge_id, kind, ref, auto) select c.id, 'claim_photo', p.id::text, true from zil.claim_photos p where p.claim_id = c.claim_id on conflict do nothing;
    insert into zil.fee_evidence (charge_id, kind, ref, auto) select c.id, 'qc_photo', q.id::text, true from zil.job_qc_photos q join zil.order_claims k on k.job_id = q.job_id where k.id = c.claim_id on conflict do nothing;
  end if;
  select count(*) into v_photos from zil.fee_evidence where charge_id = c.id and kind in ('claim_photo', 'qc_photo');
  v_state := case when c.evidence_state = 'override' then 'override' when v_photos > 0 then 'ok' else 'blocked' end;
  update zil.shop_charges set evidence_state = v_state where id = c.id and evidence_state <> v_state;
  if v_state = 'blocked' and c.status = 'open' then
    if not exists (select 1 from app.todo where source = 'fee_evidence:' || c.id and done_at is null) then
      insert into app.todo (title, priority, source, kind, role, detail, url, object_id, due)
      values ('Add evidence for a charge to ' || (select name from zil.print_shops where id = c.shop_id), 2, 'fee_evidence:' || c.id, 'money', 'support',
              'The charge of ' || app.money(c.amount_cents) || ' (' || c.reason || ') has no photo. Ask for photos on the problem report, then press Check again. It is not taken from a payout until then.',
              '/staff/evidence', c.id::text, current_date + 2);
      perform app.email_staff('staff_fee_evidence_needed', jsonb_build_object('shop', (select name from zil.print_shops where id = c.shop_id), 'amount', app.money(c.amount_cents), 'reason', c.reason), 'feeev:' || c.id);
    end if;
  else
    update app.todo set done_at = now() where source = 'fee_evidence:' || c.id and done_at is null;
  end if;
  return v_state;
end $$;
create function app.shop_charge_evidence() returns trigger language plpgsql security definer set search_path = '' as $$
begin perform app.fee_evidence_refresh(new.id); return new; end $$;
create trigger shop_charge_evidence after insert on zil.shop_charges for each row execute function app.shop_charge_evidence();
select pg_temp.patch_fn('app.shop_charges_take(uuid, uuid, bigint)'::regprocedure, $o$where shop_id = p_shop and status = 'open' order by$o$, $n$where shop_id = p_shop and status = 'open' and evidence_state <> 'blocked' order by$n$);
-- charges made before this release keep going: each is checked once, and one without a photo waits for staff
do $$ declare r record; begin for r in select id from zil.shop_charges where status = 'open' loop perform app.fee_evidence_refresh(r.id); end loop; end $$;

create function app.fee_evidence_view() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('rows', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'shop', s.name, 'reason', c.reason, 'amount_cents', c.amount_cents, 'taken_cents', c.taken_cents, 'status', c.status,
      'evidence_state', c.evidence_state, 'override_reason', c.override_reason, 'created_at', c.created_at, 'claim_id', c.claim_id, 'claim_number', (select number from zil.order_claims k where k.id = c.claim_id),
      'photos', (select count(*) from zil.fee_evidence e where e.charge_id = c.id and e.kind <> 'note'),
      'notes', (select coalesce(jsonb_agg(jsonb_build_object('note', e.note, 'at', e.at, 'by', (select name from app.staff x where x.id = e.added_by)) order by e.at), '[]'::jsonb) from zil.fee_evidence e where e.charge_id = c.id and e.kind = 'note'))
      order by (c.evidence_state = 'blocked') desc, c.created_at desc), '[]'::jsonb)
    from (select * from zil.shop_charges order by created_at desc limit 200) c join zil.print_shops s on s.id = c.shop_id)) $$;
create function app.fee_evidence_act(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare c zil.shop_charges; v_what text := p ->> 'what'; v_text text := btrim(coalesce(p ->> 'note', ''));
begin
  select * into c from zil.shop_charges where id = (p ->> 'id')::uuid for update;
  if c.id is null then raise exception 'That charge was not found.' using errcode = 'P0002'; end if;
  if v_what = 'check' then return jsonb_build_object('ok', true, 'state', app.fee_evidence_refresh(c.id));
  elsif v_what = 'note' then
    if length(v_text) < 10 then raise exception 'Write what the evidence is, in a sentence.' using errcode = '22023'; end if;
    insert into zil.fee_evidence (charge_id, kind, ref, note, added_by) values (c.id, 'note', gen_random_uuid()::text, left(v_text, 1000), p_staff);
  elsif v_what = 'override' then
    if coalesce(current_setting('app.staff_role', true), '') <> 'admin' and not exists (select 1 from app.staff where id = p_staff and owner) then raise exception 'Only an Admin can let a charge through without a photo.' using errcode = '42501'; end if;
    if length(v_text) < 10 then raise exception 'Give the reason.' using errcode = '22023'; end if;
    update zil.shop_charges set evidence_state = 'override', override_reason = left(v_text, 300), override_by = p_staff where id = c.id;
    update app.todo set done_at = now() where source = 'fee_evidence:' || c.id and done_at is null;
  else raise exception 'That action is not available.' using errcode = '22023';
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- The card dispute kit: everything about the order that answers a chargeback, in one read (the page prints it as a PDF).
create function app.dispute_order(d app.payment_dispute) returns uuid language sql stable security definer set search_path = '' as $$
  select o.id from zil.orders o where (d.intent_id is not null and o.stripe_payment_intent = d.intent_id)
      or o.id::text = (select substring(pm.reference from '[0-9a-f-]{36}') from app.payment pm where pm.id = d.payment_id)
      or o.number = (select pm.reference from app.payment pm where pm.id = d.payment_id) limit 1 $$;
create function app.disputes_view() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('rows', (select coalesce(jsonb_agg(jsonb_build_object('id', d.dispute_id, 'status', d.status, 'amount_cents', d.amount_cents, 'reason', d.reason, 'evidence_due_at', d.evidence_due_at,
      'updated_at', d.updated_at, 'order_number', (select number from zil.orders where id = app.dispute_order(d)), 'order_id', app.dispute_order(d)) order by d.updated_at desc), '[]'::jsonb) from app.payment_dispute d)) $$;
create function app.dispute_kit(p_id text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare d app.payment_dispute; o zil.orders; c zil.customers;
begin
  select * into d from app.payment_dispute where dispute_id = p_id;
  if d.dispute_id is null then raise exception 'That dispute was not found.' using errcode = 'P0002'; end if;
  select * into o from zil.orders where id = app.dispute_order(d);
  select * into c from zil.customers where id = o.customer_id;
  return jsonb_build_object(
    'dispute', jsonb_build_object('id', d.dispute_id, 'status', d.status, 'amount_cents', d.amount_cents, 'reason', d.reason, 'evidence_due_at', d.evidence_due_at),
    'business', jsonb_build_object('name', app.setting('site') ->> 'name', 'origin', app.setting('site') ->> 'origin', 'support_email', app.setting('site') ->> 'support_email'),
    'order', case when o.id is null then null else jsonb_build_object('number', o.number, 'placed_at', o.created_at, 'paid_at', o.paid_at, 'status', o.status, 'total_cents', o.total_cents, 'paid_cents', o.paid_cents,
      'refunded_cents', o.refunded_cents, 'subtotal_cents', o.subtotal_cents, 'shipping_cents', o.shipping_cents, 'tax_cents', o.tax_cents, 'discount_cents', o.discount_cents,
      'customer_name', coalesce(o.customer_name, c.name), 'customer_email', c.email, 'customer_phone', c.phone, 'shipping_address', o.shipping_address, 'tracking', o.tracking) end,
    'items', (select coalesce(jsonb_agg(to_jsonb(i) - 'id' - 'order_id' order by i.id), '[]'::jsonb) from zil.order_items i where i.order_id = o.id),
    'timeline', (select coalesce(jsonb_agg(jsonb_build_object('at', e.at, 'what', coalesce(e.to_status, e.kind), 'note', e.note) order by e.at), '[]'::jsonb) from zil.order_events e where e.order_id = o.id),
    'proofs', (select coalesce(jsonb_agg(jsonb_build_object('version', p.version, 'status', p.status, 'sent_at', p.sent_at, 'decided_at', p.decided_at,
        'signed_by', (select g.signer_name from app.sign_request g where g.id = p.sign_request_id)) order by p.version), '[]'::jsonb) from zil.order_proofs p where p.order_id = o.id),
    'jobs', (select coalesce(jsonb_agg(jsonb_build_object('number', j.number, 'status', j.status, 'carrier', j.carrier, 'tracking', j.tracking, 'shipped_at', j.shipped_at, 'delivered_at', j.delivered_at,
        'qc_checked_at', j.qc_checked_at, 'qc_photos', (select count(*) from zil.job_qc_photos q where q.job_id = j.id)) order by j.created_at), '[]'::jsonb) from zil.fulfilment_jobs j where j.order_id = o.id),
    'emails', (select coalesce(jsonb_agg(jsonb_build_object('template', j.template, 'queued_at', j.created_at, 'sent', j.rendered_at is not null and j.error is null) order by j.created_at), '[]'::jsonb)
                 from zil.email_jobs j where j.to_address = c.email and j.vars ->> 'order_number' = o.number),
    'claims', (select coalesce(jsonb_agg(jsonb_build_object('number', k.number, 'kind', k.kind, 'status', k.status, 'resolution', k.resolution, 'refund_cents', k.refund_cents, 'at', k.created_at) order by k.created_at), '[]'::jsonb)
                 from zil.order_claims k where k.order_id = o.id),
    'payments', (select coalesce(jsonb_agg(jsonb_build_object('kind', pm.kind, 'amount_cents', pm.amount_cents, 'method', pm.method, 'at', pm.at) order by pm.at), '[]'::jsonb) from zil.payments pm where pm.order_id = o.id));
end $$;
-- Deadline alerts while a dispute needs an answer: 7, 3 and 1 day before the answer is due, once each.
create function app.disputes_tick() returns jsonb language plpgsql security definer set search_path = '' as $$
declare d app.payment_dispute; v_days integer; v_n integer := 0; v_order text;
begin
  for d in select * from app.payment_dispute where status in ('needs_response', 'warning_needs_response') and evidence_due_at is not null and evidence_due_at > now() loop
    v_days := ceil(extract(epoch from d.evidence_due_at - now()) / 86400)::integer;
    continue when v_days not in (7, 3, 1) and exists (select 1 from app.todo where source like 'dispute:' || d.dispute_id || ':%');
    v_days := case when v_days <= 1 then 1 when v_days <= 3 then 3 else 7 end;
    continue when exists (select 1 from app.todo where source = 'dispute:' || d.dispute_id || ':' || v_days);
    select number into v_order from zil.orders where id = app.dispute_order(d);
    insert into app.todo (title, priority, source, kind, role, detail, url, object_id, due)
    values ('Answer the card dispute' || coalesce(' on order ' || v_order, ''), case when v_days <= 3 then 1 else 2 end, 'dispute:' || d.dispute_id || ':' || v_days, 'money', 'finance',
            'The answer is due ' || to_char(d.evidence_due_at at time zone 'America/Toronto', 'FMMonth FMDD') || '. Print the dispute kit and send it to the card provider.', '/staff/disputes', d.dispute_id, (d.evidence_due_at at time zone 'America/Toronto')::date - 1);
    perform app.email_staff('staff_dispute_due', jsonb_build_object('order_number', coalesce(v_order, ''), 'amount', app.money(d.amount_cents), 'due', to_char(d.evidence_due_at at time zone 'America/Toronto', 'FMMonth FMDD'), 'days', v_days),
      'dispute:' || d.dispute_id || ':' || v_days);
    v_n := v_n + 1;
  end loop;
  update app.todo t set done_at = now() where t.source like 'dispute:%' and t.done_at is null
     and not exists (select 1 from app.payment_dispute x where t.source like 'dispute:' || x.dispute_id || ':%' and x.status in ('needs_response', 'warning_needs_response'));
  return jsonb_build_object('alerts', v_n);
end $$;

-- ================================================================ 8. data checks
create table zil.data_check_seen (
  who         text not null,
  code        text not null,
  fingerprint text not null,
  until       timestamptz not null,
  primary key (who, code)
);
create function app.postal_province(p_postal text) returns text language sql immutable set search_path = '' as $$
  select case upper(left(btrim(coalesce(p_postal, '')), 1)) when 'A' then 'NL' when 'B' then 'NS' when 'C' then 'PE' when 'E' then 'NB' when 'G' then 'QC' when 'H' then 'QC' when 'J' then 'QC'
    when 'K' then 'ON' when 'L' then 'ON' when 'M' then 'ON' when 'N' then 'ON' when 'P' then 'ON' when 'R' then 'MB' when 'S' then 'SK' when 'T' then 'AB' when 'V' then 'BC' when 'Y' then 'YT' when 'X' then 'NT' end $$;
create function app.postal_ok(p_postal text, p_province text) returns boolean language sql immutable set search_path = '' as $$
  select btrim(coalesce(p_postal, '')) ~* '^[ABCEGHJ-NPRSTVXY][0-9][ABCEGHJ-NPRSTV-Z] ?[0-9][ABCEGHJ-NPRSTV-Z][0-9]$'
     and (app.postal_province(p_postal) = upper(p_province) or (app.postal_province(p_postal) = 'NT' and upper(p_province) in ('NT', 'NU'))) $$;

-- Every open issue on one record: blocking (work stops until it is fixed) or a warning (can be set aside for 30 days).
create function app.data_checks(p_kind text, p_id uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v jsonb := '[]'::jsonb; c zil.customers; s zil.print_shops; o zil.orders;
begin
  if p_kind = 'customer' then
    select * into c from zil.customers where id = p_id and deleted_at is null;
    if c.id is null then return v; end if;
    if c.phone is null and exists (select 1 from zil.orders where customer_id = c.id and status in ('paid', 'in_production', 'shipped')) then
      v := v || jsonb_build_object('code', 'customer_phone', 'level', 'warning', 'title', 'Add a phone number', 'text', 'The carrier asks for a phone number for delivery. We also text you when a proof is waiting.', 'field', 'phone', 'label', 'Mobile number', 'value', '');
    end if;
    if nullif(btrim(coalesce(c.name, '')), '') is null then
      v := v || jsonb_build_object('code', 'customer_name', 'level', 'warning', 'title', 'Add your name', 'text', 'Your name goes on the shipping label and the invoice.', 'field', 'name', 'label', 'Full name', 'value', '');
    end if;
  elsif p_kind = 'shop' then
    select * into s from zil.print_shops where id = p_id;
    if s.id is null then return v; end if;
    if s.status in ('approved', 'active') and s.agreement_signed_at is null then
      v := v || jsonb_build_object('code', 'shop_agreement', 'level', 'blocking', 'title', 'Sign the print shop agreement', 'text', 'No job is sent to the shop before the agreement is signed.', 'href', '/shop/agreement');
    end if;
    if s.status in ('approved', 'active') and not exists (select 1 from app.connect_account a where a.party_id = s.id and a.payouts_enabled) then
      v := v || jsonb_build_object('code', 'shop_payout', 'level', 'blocking', 'title', 'Finish the payout details', 'text', 'Payouts wait until the payout account is set up.', 'href', '/shop/payouts');
    end if;
    if not app.postal_ok(s.address ->> 'postal_code', s.province) then
      v := v || jsonb_build_object('code', 'shop_postal', 'level', 'warning', 'title', 'Check the postal code', 'text', 'The postal code does not match ' || coalesce(s.province, 'the province') || '. Blanks are shipped to this address.',
        'field', 'postal_code', 'label', 'Postal code', 'value', coalesce(s.address ->> 'postal_code', ''));
    end if;
    if s.phone is null then
      v := v || jsonb_build_object('code', 'shop_phone', 'level', 'warning', 'title', 'Add a phone number', 'text', 'Production staff call when a job has a question.', 'field', 'phone', 'label', 'Shop phone', 'value', '');
    end if;
    if coalesce(s.capacity_per_day, 0) <= 0 then
      v := v || jsonb_build_object('code', 'shop_capacity', 'level', 'warning', 'title', 'Set the daily capacity', 'text', 'Jobs are matched to what the shop can print a day.', 'href', '/shop/profile');
    end if;
  elsif p_kind = 'order' then
    select * into o from zil.orders where id = p_id;
    if o.id is null then return v; end if;
    if o.status in ('paid', 'in_production') and o.shipping_address is not null and not app.postal_ok(o.shipping_address ->> 'postal_code', coalesce(o.shipping_address ->> 'province', o.province)) then
      v := v || jsonb_build_object('code', 'order_postal', 'level', 'blocking', 'title', 'The shipping postal code does not match the province',
        'text', coalesce(o.shipping_address ->> 'postal_code', 'No postal code') || ' is not in ' || coalesce(o.shipping_address ->> 'province', o.province, 'the province') || '. Confirm the address with the customer before it ships.');
    end if;
    if o.status in ('paid', 'in_production') and (select phone from zil.customers where id = o.customer_id) is null then
      v := v || jsonb_build_object('code', 'order_phone', 'level', 'warning', 'title', 'No phone number for delivery', 'text', 'The carrier asks for one. Ask the customer.');
    end if;
  end if;
  return v;
end $$;
-- The signed-in person's own pop-up: their checks, and their print shop's when they own one, without the warnings they set aside.
create function app.customer_data_checks(p_customer uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  with me as (select c.id, c.email, app.shop_of(c.id) as shop from zil.customers c where c.id = p_customer and c.deleted_at is null),
  x as (select 'customer' as kind, e from me, jsonb_array_elements(app.data_checks('customer', me.id)) e
        union all select 'shop', e from me, jsonb_array_elements(app.data_checks('shop', me.shop)) e where me.shop is not null)
  select coalesce(jsonb_agg(x.e || jsonb_build_object('kind', x.kind)), '[]'::jsonb) from x, me
   where not exists (select 1 from zil.data_check_seen d where d.who = app.nwho('customer', me.email) and d.code = x.e ->> 'code' and d.until > now() and d.fingerprint = coalesce(x.e ->> 'value', '')) $$;
create function app.customer_data_fix(p_customer uuid, p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare c zil.customers; v_code text := p ->> 'code'; v_val text := btrim(coalesce(p ->> 'value', '')); v_shop uuid := app.shop_of(p_customer); v_phone text;
begin
  select * into c from zil.customers where id = p_customer and deleted_at is null;
  if c.id is null then raise exception 'Please sign in again.' using errcode = '42501'; end if;
  if p ->> 'what' = 'later' then
    if not exists (select 1 from jsonb_array_elements(app.customer_data_checks(p_customer)) e where e ->> 'code' = v_code and e ->> 'level' = 'warning') then raise exception 'This one cannot be set aside.' using errcode = '22023'; end if;
    insert into zil.data_check_seen (who, code, fingerprint, until) values (app.nwho('customer', c.email), v_code, v_val, now() + interval '30 days')
    on conflict (who, code) do update set fingerprint = excluded.fingerprint, until = excluded.until;
    return jsonb_build_object('ok', true);
  end if;
  if v_code in ('customer_phone', 'shop_phone') then
    v_phone := app.e164(v_val);
    if v_phone is null then raise exception 'Give a phone number with its area code.' using errcode = '22023'; end if;
  end if;
  if v_code like 'shop\_%' and (v_shop is null or not exists (select 1 from zil.print_shop_members m where m.shop_id = v_shop and m.email = c.email and m.role = 'owner')) then
    raise exception 'Only the shop owner can change this.' using errcode = '42501';
  end if;
  if v_code = 'customer_phone' then update zil.customers set phone = v_phone, updated_at = now() where id = c.id;
  elsif v_code = 'customer_name' then
    if length(v_val) < 2 then raise exception 'Give your name.' using errcode = '22023'; end if;
    update zil.customers set name = left(v_val, 120), updated_at = now() where id = c.id;
  elsif v_code = 'shop_phone' then update zil.print_shops set phone = v_phone, updated_at = now() where id = v_shop;
  elsif v_code = 'shop_postal' then
    if not app.postal_ok(v_val, (select province from zil.print_shops where id = v_shop)) then raise exception 'That postal code is not in your province. Check it, or change the province on your profile.' using errcode = '22023'; end if;
    update zil.print_shops set address = coalesce(address, '{}'::jsonb) || jsonb_build_object('postal_code', upper(v_val)), updated_at = now() where id = v_shop;
  else raise exception 'This one is fixed on its own page.' using errcode = '22023';
  end if;
  insert into app.audit_log (actor, action, subject, detail) values ('customer', 'data_fix', c.id::text, jsonb_build_object('code', v_code));
  return jsonb_build_object('ok', true);
end $$;
-- Staff: every record with an open issue, and the reminder to a print shop naming what to fix (once a day at most).
create function app.data_checks_view() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'shops', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'checks', app.data_checks('shop', s.id)) order by s.name), '[]'::jsonb)
                from zil.print_shops s where s.status in ('approved', 'active') and not s.is_test and app.data_checks('shop', s.id) <> '[]'::jsonb),
    'orders', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'number', o.number, 'checks', app.data_checks('order', o.id)) order by o.created_at desc), '[]'::jsonb)
                from zil.orders o where o.status in ('paid', 'in_production') and app.data_checks('order', o.id) <> '[]'::jsonb)) $$;
create function app.data_check_remind(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare s zil.print_shops; v jsonb;
begin
  select * into s from zil.print_shops where id = (p ->> 'id')::uuid;
  if s.id is null then raise exception 'That print shop was not found.' using errcode = 'P0002'; end if;
  v := app.data_checks('shop', s.id);
  if v = '[]'::jsonb then raise exception 'Nothing is open for this shop.' using errcode = '22023'; end if;
  if app.email_enqueue('shop_data_check', s.email, jsonb_build_object('shop', s.name, 'items', (select jsonb_agg(e ->> 'title') from jsonb_array_elements(v) e)), 'transactional', 'datacheck:' || s.id || ':' || current_date) is null then
    raise exception 'A reminder went out today already.' using errcode = '22023';
  end if;
  delete from zil.data_check_seen d using zil.print_shop_members m where m.shop_id = s.id and d.who = app.nwho('customer', m.email) and d.code like 'shop\_%';
  return jsonb_build_object('ok', true);
end $$;

-- ================================================================ 9. rewards: the birthday credit and merch kits
update zil.settings set value = value || '{"birthday_credit_cents": 2500, "birthday_credit_days": 30}'::jsonb,
  label = label || '; the birthday credit (a code, in cents, 0 for none) and the days it lasts' where key = 'rewards';
-- the birthday credit is a gift: it costs no points, so it is not a rewards code that gives points back when it ends
alter table zil.promo_codes add column gift_customer_id uuid references zil.customers (id) on delete set null;
create index promo_codes_gift_customer on zil.promo_codes (gift_customer_id);
alter table zil.reward_ledger drop constraint reward_ledger_kind_check;
alter table zil.reward_ledger add constraint reward_ledger_kind_check check (kind in ('earn', 'redeem', 'refund', 'expire', 'adjust', 'kit'));
select pg_temp.patch_fn('app.rewards_job()'::regprocedure, $o$v_today date := (now() at time zone 'America/Toronto')::date; o jsonb;$o$,
  $n$v_today date := (now() at time zone 'America/Toronto')::date; o jsonb; v_credit integer; v_code text;$n$);
select pg_temp.patch_fn('app.rewards_job()'::regprocedure,
  $o$    o := app.rewards_occasion(r.id, v_today);
    perform app.email_enqueue('customer_rewards_birthday', r.email, jsonb_build_object('name', coalesce(r.name, ''), 'points', coalesce(a.points, 0),$o$,
  $n$    o := app.rewards_occasion(r.id, v_today);
    v_credit := app.rw_int('birthday_credit_cents', 2500); v_code := null;
    if v_credit > 0 and not exists (select 1 from zil.promo_codes where source = 'birthday' and gift_customer_id = r.id and created_at > now() - interval '300 days') then
      v_code := app.rewards_new_code();
      insert into zil.promo_codes (code, amount_cents, email, expires_at, source, gift_customer_id)
      values (v_code, v_credit, r.email, now() + make_interval(days => app.rw_int('birthday_credit_days', 30)), 'birthday', r.id);
    end if;
    perform app.email_enqueue('customer_rewards_birthday', r.email, jsonb_build_object('name', coalesce(r.name, ''), 'points', coalesce(a.points, 0),
      'credit', case when v_code is not null then app.money(v_credit) end, 'code', v_code, 'credit_days', app.rw_int('birthday_credit_days', 30),$n$);
create table zil.reward_kits (
  code        text primary key check (code ~ '^[a-z0-9_]{3,30}$'),
  name        text not null check (length(name) between 3 and 80),
  description text not null check (length(description) between 10 and 300),
  points      integer not null check (points between 100 and 1000000),
  active      boolean not null default true,
  sort        integer not null default 0
);
insert into zil.reward_kits (code, name, description, points, sort) values
  ('sticker_pack', 'Sticker pack', 'Five Zillions stickers, mailed to you.', 500, 1),
  ('tee_kit', 'Zillions tee', 'One Zillions t-shirt in your size, mailed to you.', 2500, 2),
  ('hoodie_kit', 'Zillions hoodie kit', 'A Zillions hoodie, a tote bag and stickers, mailed to you.', 6000, 3);
create table zil.reward_kit_requests (
  id          uuid primary key default gen_random_uuid(),
  customer_id uuid not null references zil.customers (id) on delete cascade,
  kit_code    text not null references zil.reward_kits (code),
  points      integer not null,
  size        text,
  address     jsonb not null,
  status      text not null default 'requested' check (status in ('requested', 'sent', 'cancelled')),
  created_at  timestamptz not null default now(),
  sent_at     timestamptz
);
create index reward_kit_requests_customer on zil.reward_kit_requests (customer_id);
create index reward_kit_requests_kit on zil.reward_kit_requests (kit_code);
create function app.customer_reward_kits(p_customer uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('balance', app.rewards_balance(p_customer),
    'kits', (select coalesce(jsonb_agg(jsonb_build_object('code', k.code, 'name', k.name, 'description', k.description, 'points', k.points) order by k.sort), '[]'::jsonb) from zil.reward_kits k where k.active),
    'requests', (select coalesce(jsonb_agg(jsonb_build_object('name', k.name, 'status', r.status, 'at', r.created_at) order by r.created_at desc), '[]'::jsonb)
                   from zil.reward_kit_requests r join zil.reward_kits k on k.code = r.kit_code where r.customer_id = p_customer),
    'address', (select o.shipping_address from zil.orders o where o.customer_id = p_customer and o.shipping_address is not null order by o.created_at desc limit 1)) $$;
-- One button: the points come off, Production gets a To do with the address, the customer gets the confirmation.
create function app.customer_reward_kit(p_customer uuid, p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare c zil.customers; k zil.reward_kits; v_addr jsonb; v_id uuid;
begin
  select * into c from zil.customers where id = p_customer and deleted_at is null;
  if c.id is null then raise exception 'Please sign in again.' using errcode = '42501'; end if;
  if not app.rewards_on() then raise exception 'Zillions Rewards is paused. Your points are kept.' using errcode = '22023'; end if;
  select * into k from zil.reward_kits where code = p ->> 'kit' and active;
  if k.code is null then raise exception 'That kit is not available.' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtext('rewards:' || p_customer));
  if k.points > app.rewards_balance(p_customer) then raise exception 'You have % points. This kit takes %.', app.rewards_balance(p_customer), k.points using errcode = '22023'; end if;
  v_addr := jsonb_build_object('line1', btrim(coalesce(p ->> 'line1', '')), 'city', btrim(coalesce(p ->> 'city', '')), 'province', upper(btrim(coalesce(p ->> 'province', ''))), 'postal_code', upper(btrim(coalesce(p ->> 'postal_code', ''))));
  if length(v_addr ->> 'line1') < 3 or length(v_addr ->> 'city') < 2 then raise exception 'Give the street address and the city to mail it to.' using errcode = '22023'; end if;
  if not app.postal_ok(v_addr ->> 'postal_code', v_addr ->> 'province') then raise exception 'The postal code does not match the province. We mail kits within Canada.' using errcode = '22023'; end if;
  insert into zil.reward_kit_requests (customer_id, kit_code, points, size, address) values (c.id, k.code, k.points, nullif(left(btrim(coalesce(p ->> 'size', '')), 10), ''), v_addr) returning id into v_id;
  insert into zil.reward_ledger (customer_id, kind, points, label, source_key) values (c.id, 'kit', -k.points, left(k.name, 160), 'kit:' || v_id);
  insert into app.todo (title, priority, source, kind, role, detail, url, object_id, due)
  values ('Mail a ' || k.name || ' to ' || coalesce(c.name, 'a customer'), 2, 'kit:' || v_id, 'rewards', 'production',
          (v_addr ->> 'line1') || ', ' || (v_addr ->> 'city') || ', ' || (v_addr ->> 'province') || ' ' || (v_addr ->> 'postal_code') || coalesce('. Size ' || nullif(btrim(coalesce(p ->> 'size', '')), ''), ''), '/admin/rewards', v_id::text, current_date + 3);
  perform app.email_enqueue('customer_rewards_kit', c.email, jsonb_build_object('name', coalesce(c.name, ''), 'kit', k.name, 'points', k.points, 'balance', app.rewards_balance(c.id)), 'transactional', 'rwkit:' || v_id);
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;
insert into zil.notice_kind (template, urgent, topic, title, body, link, text_body) values
  ('customer_rewards_kit', false, 'account', 'Your {kit} is on its way', 'We took {points} points and will mail your {kit}.', '/account/rewards', null);

-- ================================================================ the door, row security, grants
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    else raise exception 'That action is not available.'$o$,
  $n$    when 'staff_read:listings' then return app.listings_view();
    when 'staff_do:listing_act' then return app.listing_act(p, p_staff);
    when 'staff_read:social' then return app.social_view(p);
    when 'staff_do:social_act' then return app.social_act(p, p_staff);
    when 'staff_do:lead_merge' then return app.lead_merge(p, p_staff);
    when 'staff_read:evidence', 'staff_do:fee_evidence_act', 'staff_read:disputes', 'staff_read:dispute_kit' then
      if not (v_owner or v_role in ('admin', 'finance', 'support')) then raise exception 'This is for Finance, Support and Admin.' using errcode = '42501'; end if;
      return case p_name when 'evidence' then app.fee_evidence_view() when 'fee_evidence_act' then app.fee_evidence_act(p, p_staff) when 'disputes' then app.disputes_view() else app.dispute_kit(p ->> 'id') end;
    when 'staff_read:data_checks' then return app.data_checks_view();
    when 'staff_do:data_check_remind' then return app.data_check_remind(p, p_staff);
    when 'staff_do:chat_confirm' then return app.staff_chat_confirm(p, p_staff);
    when 'admin_read:staff_access' then return app.staff_access_view();
    when 'admin_do:staff_access_do' then return app.staff_access_do(p, p_staff);
    when 'admin_read:terms' then return app.terms_admin();
    when 'admin_do:terms_publish' then return app.terms_publish(p, p_staff);
    else raise exception 'That action is not available.'$n$);

do $$
declare t text; f record;
begin
  foreach t in array array['notify_topic', 'notify_pref', 'notify_profile', 'notify_token', 'notify_secret', 'text_pause', 'terms_version', 'terms_accept', 'staff_agreement_text', 'staff_agreement',
      'staff_chat_step', 'listings', 'social_posts', 'fee_evidence', 'data_check_seen', 'reward_kits', 'reward_kit_requests'] loop
    execute format('alter table zil.%I enable row level security', t);
    execute format('revoke all on zil.%I from public, anon, authenticated', t);
  end loop;
  for f in select p.oid::regprocedure as sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app' and p.prokind = 'f' and p.oid not in (select oid from before_fns) loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.proname not in ('push_device_gone', 'lead_source_fill', 'shop_charge_evidence') then execute format('grant execute on function %s to service_role', f.sig); end if;
  end loop;
end $$;

update app.schema_marker set version = 53, applied_at = now();
