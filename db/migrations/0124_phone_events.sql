-- 0124 Every event that matters reaches the phone of the person it is for (almash REQ-120, docs/notifications/map.json). Some emails had no phone
-- alert: a cancelled job, a late order, a message from the team, a new lead, a paid order, a dispute. And a staff alert that is not urgent
-- now waits for the morning (09:00 pm to 8:00 am in Toronto), as a customer's does.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- customers and print shops: the notice on the account and the phone alert, beside the email
insert into zil.notice_kind (template, urgent, topic, title, body, link) values
  ('customer_order_delayed', false, 'orders', 'Order {order_number} is running a little late', 'We follow it closely and tell you as soon as it ships.', '/account/orders/{order_number}'),
  ('customer_message', false, 'orders', 'A message from the Zillions team', 'The message is in your email. Reply there to answer us.', '/account/orders'),
  ('customer_data_check', false, 'account', 'Some details need a quick check', 'Open your orders to see what is missing.', '/account/orders'),
  ('account_terms_updated', false, 'account', 'Our terms changed', 'Read what is new and agree with one click.', '/account/orders'),
  ('shop_job_cancelled', true, 'orders', 'Job {job_number} was cancelled', 'Stop work on this job. Nothing more needs to be printed or shipped.', '/shop'),
  ('shop_message', false, 'orders', 'A question for your shop', 'The question is in your email. Reply there to answer us.', '/shop'),
  ('shop_data_check', false, 'account', 'Your shop details need a quick check', 'Open your profile to see what is missing.', '/shop/profile'),
  ('shop_store_domain_live', false, 'account', 'Your own web address is live', 'Your store opens on it now.', '/shop/store');

-- staff: an email to the team inbox that had no alert in the portal or on a phone
create table zil.staff_alert_kind (
  template text primary key check (template ~ '^staff_[a-z0-9_]{2,59}$'),
  code     text not null check (code ~ '^[a-z][a-z_]{2,40}$'),
  roles    text[] not null,
  tier     text not null check (tier in ('urgent', 'normal')),
  grp      text not null,
  title    text not null check (length(title) between 3 and 80),
  body     text not null check (length(body) between 3 and 300),
  url      text not null check (url ~ '^/(staff|admin)[a-z0-9/{}_-]*$')
);
alter table zil.staff_alert_kind enable row level security;
revoke all on zil.staff_alert_kind from public, anon, authenticated;
insert into zil.staff_alert_kind (template, code, roles, tier, grp, title, body, url) values
  ('staff_quote_request_new', 'lead_new', '{admin,sales}', 'normal', 'leads', 'A new lead came in', 'Open it and answer first.', '/staff/leads/{lead_id}'),
  ('staff_order_paid', 'order_paid', '{admin,sales,production}', 'normal', 'orders', 'Order {order_number} is paid', 'Open it to get the proof and the print going.', '/staff/orders/{order_id}'),
  ('staff_payment_failed', 'payment_failed', '{admin,support,finance}', 'normal', 'orders', 'A payment on order {order_number} needs a look', 'Open it to see what happened.', '/staff/orders/{order_id}'),
  ('staff_dispute_due', 'dispute_due', '{admin,finance}', 'urgent', 'money', 'A card dispute needs an answer', 'The last day is {due}.', '/staff/disputes'),
  ('staff_fee_evidence_needed', 'fee_evidence', '{admin,support}', 'normal', 'money', 'A charge to a print shop needs photos', 'Add the photos, or take the charge back.', '/staff/evidence'),
  ('staff_commissions_due', 'commissions_due', '{admin,finance}', 'normal', 'money', 'Partner commissions are ready to pay', 'They are approved and wait for a payment.', '/staff/partners'),
  ('staff_shop_referral_due', 'shop_referral_due', '{admin,finance}', 'normal', 'money', 'A print shop referral reward is due', 'It waits for a payment.', '/staff/print-shops/{shop_id}'),
  ('staff_shop_agreement_signed', 'shop_agreement_signed', '{admin,production}', 'normal', 'production', 'A print shop signed its agreement', 'Check its rates and send it work.', '/staff/print-shops/{shop_id}'),
  ('staff_investment_signed', 'investment_signed', '{admin,finance}', 'normal', 'money', 'An investment agreement was signed', 'Record the money when it arrives.', '/staff/investors'),
  ('staff_investor_returns_due', 'investor_returns_due', '{admin,finance}', 'normal', 'money', 'Investor returns are due', 'They are due in the next 3 days.', '/staff/investors'),
  ('staff_restore_requested', 'restore_requested', '{admin}', 'normal', 'system', 'A staff member asks for access back', 'Answer it on Staff access.', '/admin/staff-access'),
  ('staff_site_alert', 'site_alert', '{admin}', 'urgent', 'site', 'The site found a problem', 'Open Site health to see what it is.', '/admin/ops');

create or replace function app.email_staff(p_template text, p_vars jsonb, p_dedupe text default null) returns uuid
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v uuid := app.email_enqueue(p_template, app.setting('email') ->> 'staff_address', p_vars, 'staff', p_dedupe); k zil.staff_alert_kind; x jsonb := coalesce(p_vars, '{}'::jsonb);
begin
  -- the email's own key keeps an event to one alert
  if v is null then return null; end if;
  select * into k from zil.staff_alert_kind where template = p_template;
  if k.template is null then return v; end if;
  -- the alert is an extra: a fault in it never takes back the email or the payment, order or report that sent it
  begin
  if not x ? 'order_id' then x := x || jsonb_strip_nulls(jsonb_build_object('order_id', (select id from zil.orders where number = x ->> 'order_number'))); end if;
  insert into app.alert (staff_id, code, tier, title, body, url, grp)
    select s.id, k.code, k.tier, app.fill(k.title, x), left(app.fill(k.body, x), 300), rtrim(app.fill(k.url, x), '/'), k.grp from app.staff s where s.active and s.suspended_at is null and (s.role = any (k.roles) or (s.owner and 'admin' = any (k.roles)));
  perform app.live_bump(array['alerts']);
  exception when others then raise warning 'staff alert %: %', p_template, sqlstate;
  end;
  return v;
end $$;
select pg_temp.patch_fn('app.push_on_alert()'::regprocedure, '  return new;', $new$  if new.tier <> 'urgent' then
    update zil.push_outbox set send_after = q.at from (select app.quiet_end('staff') as at) q
     where q.at is not null and status = 'queued' and not urgent and created_at = now() and device_id in (select id from zil.push_device where staff_id = new.staff_id);
  end if;
  return new;$new$);

update app.schema_marker set version = 124, applied_at = now();
