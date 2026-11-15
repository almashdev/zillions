-- R4: the customer invoice (a PDF the customer opens from the order page and the receipt email, and a staff copy) with
-- its payment detail block from settings; test print shops whose notices go to the test inbox, never texted; and print
-- shops referring print shops (a link per shop, a reward once the new shop has shipped its first jobs, paid by Finance).
-- From the reference platform's customer invoices and payment block (its 1108), test owners (its 0037, 0038) and owner
-- referral links (its 0543), adapted to Zillions.

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into zil.settings (key, value, label) values
  -- your default, confirm: the support address takes e-Transfers; the tax number is shown once Admin fills it in
  ('invoice', jsonb_build_object('legal_name', 'Zillions', 'address', 'Toronto, Ontario, Canada', 'tax_number', '', 'etransfer_email', 'hello@zillions.ink',
     'note', 'Thank you for your order. Questions about this invoice? Reply to your receipt email or write to hello@zillions.ink.'),
   'Invoices: the legal name, address and GST/HST number printed on customer invoices, the address that takes Interac e-Transfers, and the closing note'),
  -- your default, confirm: CA$100 to the shop that referred, once the new shop has shipped 3 jobs
  ('shop_referral', jsonb_build_object('enabled', true, 'reward_cents', 10000, 'after_jobs', 3),
   'Print shops referring print shops: on or off, the reward paid to the referring shop, and how many jobs the new shop ships before it is earned');
update zil.settings set value = value || jsonb_build_object('test_address', coalesce(value ->> 'staff_address', 'team@zillions.ink')) where key = 'email' and not value ? 'test_address';

-- ---------------------------------------------------------------- the customer invoice
-- Everything an invoice shows, from the order. A store order is invoiced in the store's name; a Zillions order carries
-- the legal block from settings. The payment block says how it was paid, or how to pay what is still owed.
create function app.order_invoice(o zil.orders) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('number', o.number, 'token', o.token, 'status', o.status, 'date', coalesce(o.paid_at, o.created_at), 'customer_name', o.customer_name,
    'email', (select c.email from zil.customers c where c.id = o.customer_id), 'address', o.shipping_address,
    'seller', coalesce(app.tenant_brand(t) ->> 'name', s ->> 'legal_name', 'Zillions'), 'store', app.tenant_brand(t) is not null,
    'seller_address', case when app.tenant_brand(t) is null then s ->> 'address' end, 'tax_number', case when app.tenant_brand(t) is null then nullif(s ->> 'tax_number', '') end,
    'contact', coalesce(app.tenant_brand(t) ->> 'support_email', app.setting('site') ->> 'support_email'),
    'origin', coalesce(app.tenant_brand(t) ->> 'origin', app.setting('site') ->> 'origin', 'https://zillions.ink'),
    'items', (select coalesce(jsonb_agg(jsonb_build_object('name', i.product_name, 'color', i.color, 'quantity', i.quantity, 'method', i.print_method, 'unit_cents', i.unit_cents,
                'setup_cents', i.setup_cents, 'total_cents', i.line_total_cents) order by i.created_at), '[]'::jsonb) from zil.order_items i where i.order_id = o.id),
    'subtotal_cents', o.subtotal_cents, 'setup_cents', o.setup_cents, 'discount_cents', o.discount_cents, 'shipping_cents', o.shipping_cents, 'tax_cents', o.tax_cents,
    'tax_label', (select case when r.hst_bps > 0 then 'HST ' || (r.hst_bps / 100.0)::text || '%' else 'GST ' || (r.gst_bps / 100.0)::text || '%' ||
                    case when r.collect_pst and r.pst_bps > 0 then ' and PST ' || (r.pst_bps / 100.0)::text || '%' else '' end end || ' (' || r.name || ')' from zil.tax_rules r where r.province = o.province),
    'total_cents', o.total_cents, 'paid_cents', o.paid_cents, 'refunded_cents', o.refunded_cents,
    'balance_cents', case when o.status = 'cancelled' then 0 else greatest(o.total_cents - o.paid_cents, 0) end,
    'etransfer_email', case when app.tenant_brand(t) is null then nullif(s ->> 'etransfer_email', '') end, 'note', case when app.tenant_brand(t) is null then s ->> 'note' end)
  from (select app.setting('invoice') s) x left join zil.tenants t on t.id = o.tenant_id $$;

create function app.order_invoice_by_token(p_token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select app.order_invoice(o) from zil.orders o where o.token = p_token and o.status <> 'new' $$;

-- the receipt email links the invoice
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    else raise exception 'That action is not available.'$o$,
  $n$    when 'staff_read:order_invoice' then return (select app.order_invoice(o) from zil.orders o where o.id = (p ->> 'id')::uuid);
    when 'staff_read:shop_referrals' then
      if not app.money_role_ok() and v_role not in ('sales', 'support') then raise exception 'This is for staff.' using errcode = '42501'; end if;
      return app.shop_referrals_json(nullif(p ->> 'shop_id', '')::uuid);
    when 'staff_do:shop_referral_pay' then return app.shop_referral_pay(p);
    else raise exception 'That action is not available.'$n$);

-- ---------------------------------------------------------------- test print shops and where their notices go
alter table zil.print_shops add column is_test boolean not null default false;

-- The test inbox when this address belongs to a test print shop (its email or a member), otherwise null.
create function app.test_route(p_to text) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(nullif(app.setting('email') ->> 'test_address', ''), app.setting('email') ->> 'staff_address')
  where exists (select 1 from zil.print_shops s where s.is_test and (s.email = lower(p_to) or exists (select 1 from zil.print_shop_members m where m.shop_id = s.id and m.email = lower(p_to)))) $$;

select pg_temp.patch_fn('app.email_enqueue(text, text, jsonb, text, text)'::regprocedure,
  $o$declare v uuid;
begin
  if p_to is null or p_to !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then return null; end if;
  insert into zil.email_jobs (template, to_address, vars, category, dedupe_key) values (p_template, lower(p_to), coalesce(p_vars, '{}'::jsonb), p_category, p_dedupe)$o$,
  $n$declare v uuid; v_test text;
begin
  if p_to is null or p_to !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then return null; end if;
  v_test := case when p_category <> 'staff' then app.test_route(p_to) end;
  insert into zil.email_jobs (template, to_address, vars, category, dedupe_key)
  values (p_template, lower(coalesce(v_test, p_to)), coalesce(p_vars, '{}'::jsonb) || case when v_test is null then '{}'::jsonb else jsonb_build_object('_test_for', lower(p_to)) end, p_category, p_dedupe)$n$);
-- a test shop's account still gets its update; it is never texted
select pg_temp.patch_fn('app.notice_after(text, text, jsonb, text)'::regprocedure,
  $o$  if k.urgent and k.text_body is not null$o$, $n$  if app.test_route(c.email) is null and k.urgent and k.text_body is not null$n$);
select pg_temp.patch_fn('app.print_shop_save(jsonb, uuid)'::regprocedure,
  $o$  perform app.print_shop_apply_fields(v_id, p);$o$,
  $n$  perform app.print_shop_apply_fields(v_id, p);
  if p ? 'is_test' then update zil.print_shops set is_test = coalesce((p ->> 'is_test')::boolean, false) where id = v_id and is_test is distinct from coalesce((p ->> 'is_test')::boolean, false); end if;$n$);

-- ---------------------------------------------------------------- print shops referring print shops
alter table zil.print_shops add column referral_code text unique check (referral_code ~ '^[a-z0-9]{8}$'),
  add column referred_by uuid references zil.print_shops (id) on delete set null;
create index print_shops_referred_by on zil.print_shops (referred_by);
update zil.print_shops set referral_code = substr(md5(id::text || 'ref'), 1, 8) where referral_code is null;
alter table zil.print_shops alter column referral_code set default substr(md5(gen_random_uuid()::text), 1, 8);

create table zil.shop_referral_rewards (
  id           uuid primary key default gen_random_uuid(),
  referrer_id  uuid not null references zil.print_shops (id) on delete cascade,
  referred_id  uuid not null unique references zil.print_shops (id) on delete cascade,
  amount_cents bigint not null check (amount_cents >= 0),
  after_jobs   integer not null check (after_jobs between 1 and 100),
  status       text not null default 'waiting' check (status in ('waiting', 'due', 'paid', 'void')),
  due_at       timestamptz,
  paid_at      timestamptz,
  reference    text check (reference is null or length(reference) between 3 and 60),
  paid_by      uuid references app.staff (id) on delete set null,
  created_at   timestamptz not null default now(),
  check (referrer_id <> referred_id)
);
create index shop_referral_rewards_referrer on zil.shop_referral_rewards (referrer_id, created_at desc);
create index shop_referral_rewards_paid_by on zil.shop_referral_rewards (paid_by);
create index shop_referral_rewards_status on zil.shop_referral_rewards (status) where status = 'due';
alter table zil.shop_referral_rewards enable row level security;
revoke all on zil.shop_referral_rewards from public, anon, authenticated, service_role;

-- An application that came through a shop's link (detail.ref = its code) is tied to that shop, which hears about it.
select pg_temp.patch_fn('app.print_shop_from_lead()'::regprocedure,
  $o$  insert into zil.print_shop_members (shop_id, email, role) values (v_id, lower(new.email), 'owner') on conflict do nothing;$o$,
  $n$  insert into zil.print_shop_members (shop_id, email, role) values (v_id, lower(new.email), 'owner') on conflict do nothing;
  perform app.shop_referral_link(v_id, new.detail ->> 'ref');$n$);

create function app.shop_referral_link(p_shop uuid, p_code text) returns void
language plpgsql security definer set search_path = '' as $$
declare r zil.print_shops; n zil.print_shops; cfg jsonb := coalesce(app.setting('shop_referral'), '{}'::jsonb);
begin
  if p_code is null or lower(btrim(p_code)) !~ '^[a-z0-9]{8}$' or not coalesce((cfg ->> 'enabled')::boolean, true) then return; end if;
  select * into r from zil.print_shops where referral_code = lower(btrim(p_code)) and id <> p_shop and status in ('approved', 'active', 'paused');
  select * into n from zil.print_shops where id = p_shop;
  if r.id is null or n.id is null or n.referred_by is not null or lower(r.email) = lower(n.email) then return; end if;
  update zil.print_shops set referred_by = r.id where id = n.id;
  insert into zil.shop_referral_rewards (referrer_id, referred_id, amount_cents, after_jobs)
  values (r.id, n.id, greatest(coalesce((cfg ->> 'reward_cents')::bigint, 10000), 0), least(greatest(coalesce((cfg ->> 'after_jobs')::integer, 3), 1), 100)) on conflict (referred_id) do nothing;
  perform app.email_enqueue('shop_referral_joined', r.email, jsonb_build_object('shop_name', r.name, 'new_shop', n.name,
    'reward', app.cad_text(greatest(coalesce((cfg ->> 'reward_cents')::bigint, 10000), 0)), 'jobs', least(greatest(coalesce((cfg ->> 'after_jobs')::integer, 3), 1), 100)),
    'transactional', 'shop_referral_joined:' || n.id);
end $$;

create function app.cad_text(p_cents bigint) returns text language sql immutable set search_path = '' as $$
  select '$' || to_char(p_cents / 100.0, 'FM999,999,990.00') $$;

-- When the new shop has shipped the set number of jobs while approved or active, the reward is due: the referring shop
-- is emailed, Finance gets a To-do and an email.
create function app.shop_referral_check() returns trigger
language plpgsql security definer set search_path = '' as $$
declare w zil.shop_referral_rewards; r zil.print_shops; n zil.print_shops;
begin
  if new.shop_id is null or new.status not in ('shipped', 'delivered') or old.status in ('shipped', 'delivered') then return new; end if;
  select * into w from zil.shop_referral_rewards where referred_id = new.shop_id and status = 'waiting';
  if w.id is null then return new; end if;
  if (select count(*) from zil.fulfilment_jobs j where j.shop_id = new.shop_id and j.status in ('shipped', 'delivered')) < w.after_jobs then return new; end if;
  select * into n from zil.print_shops where id = w.referred_id;
  select * into r from zil.print_shops where id = w.referrer_id;
  if n.status not in ('approved', 'active') or r.status not in ('approved', 'active', 'paused') then return new; end if;
  update zil.shop_referral_rewards set status = 'due', due_at = now() where id = w.id;
  perform app.email_enqueue('shop_referral_earned', r.email, jsonb_build_object('shop_name', r.name, 'new_shop', n.name, 'reward', app.cad_text(w.amount_cents)), 'transactional', 'shop_referral_earned:' || w.id);
  insert into app.todo (title, priority, source, kind, role, detail, url, due)
  values ('Pay the referral reward of ' || app.cad_text(w.amount_cents) || ' to ' || r.name, 2, 'shop_referral:' || w.id, 'money', 'finance',
    n.name || ' shipped its first ' || w.after_jobs || ' jobs. Send the reward by bank transfer or e-Transfer, then record it on the shop''s page.', '/staff/print-shops/' || r.id, (now() at time zone 'America/Toronto')::date + 7);
  perform app.email_staff('staff_shop_referral_due', jsonb_build_object('shop_name', r.name, 'shop_id', r.id, 'new_shop', n.name, 'reward', app.cad_text(w.amount_cents)), 'shop_referral_due:' || w.id);
  return new;
end $$;
create trigger shop_referral_check after update of status on zil.fulfilment_jobs for each row execute function app.shop_referral_check();

create function app.shop_referrals_json(p_shop uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('code', s.referral_code, 'link', coalesce(app.setting('site') ->> 'origin', 'https://zillions.ink') || '/for-print-shops?ref=' || s.referral_code,
    'enabled', coalesce((app.setting('shop_referral') ->> 'enabled')::boolean, true),
    'reward_cents', coalesce((app.setting('shop_referral') ->> 'reward_cents')::bigint, 10000), 'after_jobs', coalesce((app.setting('shop_referral') ->> 'after_jobs')::integer, 3),
    'referred_by', (select jsonb_build_object('id', b.id, 'name', b.name) from zil.print_shops b where b.id = s.referred_by),
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', w.id, 'shop', n.name, 'shop_id', n.id, 'status', w.status, 'amount_cents', w.amount_cents, 'after_jobs', w.after_jobs,
               'jobs_shipped', (select count(*) from zil.fulfilment_jobs j where j.shop_id = n.id and j.status in ('shipped', 'delivered')),
               'due_at', w.due_at, 'paid_at', w.paid_at, 'reference', w.reference, 'created_at', w.created_at) order by w.created_at desc), '[]'::jsonb)
             from zil.shop_referral_rewards w join zil.print_shops n on n.id = w.referred_id where w.referrer_id = s.id))
  from zil.print_shops s where s.id = p_shop $$;

create function app.shop_referrals(p_customer uuid) returns jsonb
language sql stable security definer set search_path = '' as $$ select app.shop_referrals_json(app.shop_of(p_customer)) $$;

create function app.shop_referral_pay(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare w zil.shop_referral_rewards; r zil.print_shops; v_ref text := btrim(coalesce(p ->> 'reference', ''));
begin
  if not app.money_role_ok() then raise exception 'This is for Finance and Admin.' using errcode = '42501'; end if;
  if length(v_ref) < 3 or length(v_ref) > 60 then raise exception 'Write the payment reference (3 to 60 characters).' using errcode = '22023'; end if;
  select * into w from zil.shop_referral_rewards where id = nullif(p ->> 'id', '')::uuid for update;
  if w.id is null then raise exception 'That reward was not found.' using errcode = '22023'; end if;
  if w.status <> 'due' then raise exception 'Only a reward that is due can be paid.' using errcode = '22023'; end if;
  update zil.shop_referral_rewards set status = 'paid', paid_at = now(), reference = v_ref, paid_by = nullif(current_setting('app.staff_id', true), '')::uuid where id = w.id;
  update app.todo set done_at = now() where source = 'shop_referral:' || w.id and done_at is null;
  select * into r from zil.print_shops where id = w.referrer_id;
  perform app.email_enqueue('shop_referral_paid', r.email, jsonb_build_object('shop_name', r.name, 'new_shop', (select name from zil.print_shops where id = w.referred_id),
    'amount', app.cad_text(w.amount_cents), 'reference', v_ref), 'transactional', 'shop_referral_paid:' || w.id);
  insert into app.audit_log (actor, action, subject, detail) values (current_setting('app.staff_id', true), 'shop_referral.pay', w.id::text, jsonb_build_object('reference', v_ref, 'amount_cents', w.amount_cents));
  return jsonb_build_object('ok', true);
end $$;

-- the referral reward paid is money out on the company statement (with the partner commissions, 6010)
select pg_temp.patch_fn('app.statement_lines(date)'::regprocedure,
  $o$      from zil.partner_commissions c, w where c.status = 'paid' and c.paid_at <@ w.r$o$,
  $n$      from zil.partner_commissions c, w where c.status = 'paid' and c.paid_at <@ w.r
    union all select jsonb_build_object('gl', '6010', 'label', 'Print shop referral rewards paid', 'side', 'out', 'cents', coalesce(sum(x.amount_cents), 0), 'count', count(*))
      from zil.shop_referral_rewards x, w where x.status = 'paid' and x.paid_at <@ w.r$n$);

-- the shop's account gets an update for each of these emails
insert into zil.notice_kind (template, urgent, topic, title, body, link, text_body) values
  ('shop_referral_joined', false, 'account', '{new_shop} joined through your link', 'You earn {reward} once they ship their first {jobs} jobs.', '/shop/referrals', null),
  ('shop_referral_earned', false, 'account', 'You earned a {reward} referral reward', '{new_shop} shipped their first jobs. We send your reward within 7 days.', '/shop/referrals', null),
  ('shop_referral_paid', false, 'account', 'We paid your {amount} referral reward', 'Reference {reference}. Thanks for bringing {new_shop} to us.', '/shop/referrals', null);

do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'app' and p.prokind = 'f' and p.proname = any (array['order_invoice', 'order_invoice_by_token', 'test_route', 'shop_referral_link', 'cad_text',
              'shop_referral_check', 'shop_referrals_json', 'shop_referrals', 'shop_referral_pay']) loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;
revoke execute on function app.shop_referral_check() from service_role;

update app.schema_marker set version = 42, applied_at = now();
