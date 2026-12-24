-- 0098: money that reaches an order always lands somewhere a person sees.
--   1. Finance records an Interac e-Transfer on an order (all of it, or part by part) and a refund sent by e-Transfer.
--      Before, cards off meant the order waited for ever: nothing in the portal could mark it paid.
--   2. The order page can read how to pay an unpaid order (order_invoice_by_token only answers for a paid one).
--   3. A second payment, a payment for a cancelled order, or one of the wrong amount is kept in zil.extra_payments with a
--      To do for Finance. Before, the first two were dropped without a word.
--   4. Every card form opened at the card provider is kept in zil.card_forms until it is paid or closed, so the tick can
--      read it again when a webhook is lost, and close it when the order was paid another way or cancelled.
--   5. A discount code is worth one order: once it is used or given back, it comes off every other unpaid order.
-- Tests: db/tests/50_order_payments.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- ---------------------------------------------------------------- tables
create table zil.extra_payments (
  id             uuid primary key default gen_random_uuid(),
  order_id       uuid not null references zil.orders(id),
  stripe_ref     text not null unique check (length(stripe_ref) between 3 and 200),
  amount_cents   bigint not null check (amount_cents > 0),
  reason         text not null check (reason in ('double', 'cancelled', 'amount')),
  at             timestamptz not null default now(),
  returned_cents bigint not null default 0,
  returned_at    timestamptz,
  check (returned_cents between 0 and amount_cents)
);
create index extra_payments_order on zil.extra_payments (order_id);
alter table zil.extra_payments enable row level security;
revoke all on zil.extra_payments from public, anon, authenticated, service_role;

create table zil.card_forms (
  intent_id  text primary key check (intent_id ~ '^int_[A-Za-z0-9_-]{1,100}$'),
  order_id   uuid not null references zil.orders(id) on delete cascade,
  opened_at  timestamptz not null default now(),
  checked_at timestamptz,
  closed_at  timestamptz
);
create index card_forms_order on zil.card_forms (order_id);
create index card_forms_open on zil.card_forms (checked_at nulls first) where closed_at is null;
alter table zil.card_forms enable row level security;
revoke all on zil.card_forms from public, anon, authenticated, service_role;
-- the forms open today: unpaid orders, and orders that ended another way than by that form
insert into zil.card_forms (intent_id, order_id, opened_at)
select o.stripe_session_id, o.id, o.updated_at from zil.orders o
 where o.stripe_session_id ~ '^int_[A-Za-z0-9_-]{1,100}$' and o.stripe_payment_intent is distinct from o.stripe_session_id and o.created_at > now() - interval '60 days';

-- ---------------------------------------------------------------- discount codes: one order each
-- One lock per customer, then one per code (a friend code is shared by many people, so there the customer is enough):
-- two orders of one person, or two orders with one code, settle one after the other and never together. Always taken
-- before the order row, in this order.
create function app.promo_lock(p_code text, p_customer uuid) returns void
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if p_customer is not null then perform pg_advisory_xact_lock(hashtext('promo_customer:' || p_customer)); end if;
  if nullif(btrim(p_code), '') is not null and upper(btrim(p_code)) not like 'ZF%' then perform pg_advisory_xact_lock(hashtext('promo:' || upper(btrim(p_code)))); end if;
end $$;

create function app.order_drop_discount(p_code text, p_customer uuid default null, p_except uuid default null) returns integer
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare o zil.orders; v_rate integer; v_tax bigint; n integer := 0;
begin
  for o in select * from zil.orders where status = 'new' and paid_cents = 0 and promo_code = upper(btrim(p_code)) and (p_customer is null or customer_id = p_customer) and id is distinct from p_except for update loop
    v_rate := (app.order_totals(o.subtotal_cents, 0, o.province) ->> 'tax_rate_bps')::integer;
    v_tax := round((o.subtotal_cents + o.shipping_cents) * v_rate / 10000.0);
    -- the card form of the old total is let go: the tick closes it, and the order page opens one for the new total
    update zil.orders set promo_code = null, discount_cents = 0, stripe_session_id = case when stripe_session_id like 'int\_%' then null else stripe_session_id end, tax_cents = v_tax, total_cents = o.subtotal_cents + o.shipping_cents + v_tax where id = o.id;
    insert into zil.order_events (order_id, kind, note) values (o.id, 'repriced', 'Code ' || o.promo_code || ' was used or given back, so its ' || app.money(o.discount_cents) || ' came off. The total is now ' || app.money(o.subtotal_cents + o.shipping_cents + v_tax) || '.');
    n := n + 1;
  end loop;
  if n > 0 then perform app.live_bump(array['orders']); end if;
  return n;
end $$;

-- ---------------------------------------------------------------- settling
/* One place where an order becomes paid: by card, by the test processor, or by an e-Transfer Finance recorded. */
create function app.order_settled(p_order uuid, p_amount bigint, p_method text, p_ref text, p_intent text default null, p_by uuid default null) returns zil.orders
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare o zil.orders; v_email text; v_vars jsonb;
begin
  update zil.orders set status = 'paid', paid_cents = paid_cents + p_amount, paid_at = now(), stripe_payment_intent = coalesce(p_intent, stripe_payment_intent) where id = p_order and status = 'new' returning * into o;
  if not found then raise exception 'This order does not wait for a payment.' using errcode = '22023'; end if;
  insert into zil.payments (order_id, kind, amount_cents, method, stripe_ref) values (o.id, 'payment', p_amount, p_method, p_ref);
  insert into zil.order_events (order_id, kind, from_status, to_status, staff_id, note) values (o.id, 'paid', 'new', 'paid', p_by, case when p_method <> 'card' then app.money(p_amount) || ' by e-Transfer' end);
  update zil.card_forms set closed_at = now() where intent_id = p_intent;
  select email into v_email from zil.customers where id = o.customer_id;
  v_vars := app.order_email_vars(o);
  if o.promo_code is not null then
    perform app.promo_use(o.promo_code, o.id);
    perform app.order_drop_discount(o.promo_code, case when o.promo_code like 'ZF%' then o.customer_id end, o.id);
  end if;
  -- a friend code is for a first order: another one waiting on this customer's other orders ends too
  perform app.order_drop_discount(x.promo_code, o.customer_id, o.id) from (select distinct promo_code from zil.orders where customer_id = o.customer_id and status = 'new' and promo_code like 'ZF%') x;
  perform app.email_enqueue('customer_payment_receipt', v_email, v_vars, 'transactional', 'receipt:' || o.id);
  perform app.email_enqueue('customer_order_confirmed', v_email, v_vars, 'transactional', 'confirmed:' || o.id);
  perform app.email_staff('staff_order_paid', v_vars, 'staff_paid:' || o.id);
  perform app.activity_add('paid', 'order', o.id::text, 'Order ' || o.number || ' was paid, ' || app.money(o.total_cents), '/staff/orders/' || o.id, p_by, case when p_by is null then 'Customer' end);
  perform app.live_bump(array['orders', 'money']);
  return o;
end $$;

/* Money that arrived and does not belong to the order: kept, and Finance is told to give it back. */
create function app.payment_extra(o zil.orders, p_ref text, p_amount bigint, p_reason text) returns boolean
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_id uuid; v_why text := case p_reason when 'double' then 'the order was already paid' when 'cancelled' then 'the order was cancelled' else 'the amount does not match the order' end;
begin
  if p_ref is null or coalesce(p_amount, 0) <= 0 then return false; end if;
  insert into zil.extra_payments (order_id, stripe_ref, amount_cents, reason) values (o.id, p_ref, p_amount, p_reason) on conflict (stripe_ref) do nothing returning id into v_id;
  if v_id is null then return false; end if;
  update zil.card_forms set closed_at = now() where intent_id = p_ref;
  insert into zil.order_events (order_id, kind, note) values (o.id, 'payment_extra', app.money(p_amount) || ' arrived by card and ' || v_why || '. Finance gives it back.');
  insert into app.todo (title, priority, source, kind, role, detail, url, object_id, due)
  values ('Give back ' || app.money(p_amount) || ' on order ' || o.number, 1, 'extra_payment:' || v_id, 'money', 'finance',
    'A card payment arrived and ' || v_why || '. Refund payment ' || p_ref || ' in the card account; this closes by itself when the refund is recorded.', '/staff/orders/' || o.id, o.id::text, current_date);
  perform app.email_staff('staff_payment_failed', app.order_email_vars(o) || jsonb_build_object('reason', app.money(p_amount) || ' arrived by card and ' || v_why || '. Give it back in the card account.'), 'extra:' || v_id);
  perform app.live_bump(array['orders', 'money']);
  return true;
end $$;

/* One place where a refund is written on an order. */
create function app.order_refunded(p_order uuid, p_amount bigint, p_method text, p_ref text, p_by uuid default null) returns zil.orders
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare o zil.orders;
begin
  insert into zil.payments (order_id, kind, amount_cents, method, stripe_ref) values (p_order, 'refund', p_amount, p_method, p_ref);
  -- a part given back before the order was paid is owed again: it lowers what was received
  update zil.orders set paid_cents = paid_cents - case when status = 'new' then p_amount else 0 end, refunded_cents = refunded_cents + case when status = 'new' then 0 else p_amount end,
      status = case when status = 'new' then 'new' when refunded_cents + p_amount >= paid_cents and exists (select 1 from zil.status_transitions t where t.from_status = status and t.to_status = 'refunded') then 'refunded' else status end
   where id = p_order returning * into o;
  insert into zil.order_events (order_id, kind, to_status, staff_id, note) values (o.id, 'refund', o.status, p_by, app.money(p_amount) || ' refunded' || case when p_method <> 'card' then ' by e-Transfer' else '' end || case when o.status = 'new' then ', ' || app.money(o.total_cents - o.paid_cents) || ' to pay' else ', ' || app.money(o.refunded_cents) || ' in total' end);
  -- the refund a cancelled order waits for: done when this is the amount it named, or when nothing is left
  update app.todo set done_at = now() where source = 'order_refund:' || o.id and done_at is null and (o.refunded_cents >= o.paid_cents or title like 'Refund ' || app.money(p_amount) || ' on %');
  perform app.live_bump(array['orders', 'money']);
  return o;
end $$;

create or replace function app.stripe_event_apply(p jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare o zil.orders; v_email text; v_amount bigint := (p ->> 'amount_cents')::bigint; v_vars jsonb; v_ref text := coalesce(p ->> 'payment_intent', p ->> 'session_id'); x zil.extra_payments; v_card bigint; v_why text;
begin
  insert into zil.stripe_events (id, type) values (p ->> 'id', p ->> 'type') on conflict (id) do nothing;
  if not found then return jsonb_build_object('ok', true, 'applied', false, 'reason', 'seen'); end if;

  -- a refund of money that never belonged to the order (see payment_extra)
  if p ->> 'type' = 'charge.refunded' then
    select * into x from zil.extra_payments where stripe_ref = p ->> 'payment_intent' for update;
    if found then
      if coalesce(v_amount, 0) <= x.returned_cents then return jsonb_build_object('ok', true, 'applied', false, 'reason', 'no_new_refund'); end if;
      update zil.extra_payments set returned_cents = least(v_amount, amount_cents), returned_at = now() where id = x.id returning * into x;
      insert into zil.order_events (order_id, kind, note) values (x.order_id, 'payment_extra', app.money(x.returned_cents) || ' of the extra payment was given back.');
      if x.returned_cents >= x.amount_cents then update app.todo set done_at = now() where source = 'extra_payment:' || x.id and done_at is null; end if;
      perform app.live_bump(array['orders', 'money']);
      return jsonb_build_object('ok', true, 'applied', true, 'order_id', x.order_id, 'extra', true);
    end if;
  end if;

  select * into o from zil.orders
   where (p ->> 'reference' is not null and id::text = p ->> 'reference') or (p ->> 'session_id' is not null and stripe_session_id = p ->> 'session_id')
      or (p ->> 'payment_intent' is not null and stripe_payment_intent = p ->> 'payment_intent')
   limit 1;
  if not found then return jsonb_build_object('ok', true, 'applied', false, 'reason', 'no_order'); end if;
  -- the code first, then the order: two orders with one code settle one after the other
  if p ->> 'type' in ('checkout.session.completed', 'payment_intent.succeeded') then perform app.promo_lock(o.promo_code, o.customer_id); end if;
  select * into o from zil.orders where id = o.id for update;
  select email into v_email from zil.customers where id = o.customer_id;
  v_vars := app.order_email_vars(o);

  if p ->> 'type' in ('checkout.session.completed', 'payment_intent.succeeded') then
    if exists (select 1 from zil.payments where stripe_ref = v_ref) or (o.status <> 'new' and (v_ref is null or v_ref in (o.stripe_payment_intent, o.stripe_session_id) and o.stripe_payment_intent is not null and o.stripe_payment_intent = v_ref)) then
      return jsonb_build_object('ok', true, 'applied', false, 'reason', 'already_paid');
    end if;
    if o.status <> 'new' then
      perform app.payment_extra(o, v_ref, v_amount, case when o.status = 'cancelled' then 'cancelled' else 'double' end);
      return jsonb_build_object('ok', true, 'applied', false, 'reason', 'extra_payment');
    end if;
    if v_amount is distinct from o.total_cents - o.paid_cents then
      insert into zil.order_events (order_id, kind, note) values (o.id, 'payment_mismatch', 'Paid ' || coalesce(app.money(v_amount), 'nothing') || ', the order owes ' || app.money(o.total_cents - o.paid_cents));
      if not app.payment_extra(o, v_ref, v_amount, 'amount') and (v_ref is null or coalesce(v_amount, 0) <= 0) then
        perform app.email_staff('staff_payment_failed', v_vars || jsonb_build_object('reason', 'The amount paid does not match the order total.'), 'mismatch:' || o.id);
      end if;
      return jsonb_build_object('ok', true, 'applied', false, 'reason', 'amount_mismatch');
    end if;
    o := app.order_settled(o.id, v_amount, 'card', v_ref, p ->> 'payment_intent');
    return jsonb_build_object('ok', true, 'applied', true, 'order_id', o.id, 'status', 'paid');
  elsif p ->> 'type' in ('payment_intent.payment_failed', 'checkout.session.async_payment_failed') then
    if o.status <> 'new' then return jsonb_build_object('ok', true, 'applied', false, 'reason', 'not_waiting'); end if;
    insert into zil.order_events (order_id, kind, note) values (o.id, 'payment_failed', left(p ->> 'reason', 300));
    -- several cards tried in one sitting are one email, not one each
    perform app.email_enqueue('customer_payment_failed', v_email, v_vars, 'transactional', 'failed:' || o.id || ':' || to_char(now(), 'YYYYMMDDHH24'));
    perform app.email_staff('staff_payment_failed', v_vars || jsonb_build_object('reason', coalesce(left(p ->> 'reason', 200), 'The card was declined.')), 'staff_failed:' || o.id || ':' || to_char(now(), 'YYYYMMDDHH24'));
    perform app.live_bump(array['orders']);
    return jsonb_build_object('ok', true, 'applied', true, 'order_id', o.id, 'status', o.status);
  elsif p ->> 'type' = 'charge.refunded' then
    -- the card provider gives the total sent back to the card; what was sent by e-Transfer is counted apart
    select coalesce(sum(amount_cents), 0) into v_card from zil.payments where order_id = o.id and kind = 'refund' and method = 'card';
    if v_amount is not null and v_amount < v_card then
      v_why := app.money(v_card - v_amount);
      insert into zil.order_events (order_id, kind, note) values (o.id, 'refund_failed', 'A refund of ' || v_why || ' did not reach the customer''s card.');
      insert into app.todo (title, priority, source, kind, role, detail, url, object_id, due)
      select 'Send the refund of ' || v_why || ' again: order ' || o.number, 1, 'refund_failed:' || o.id, 'money', 'finance',
        'The bank sent the refund back. The order and the books still show it as refunded: refund it again in the card account, and nothing more is needed here.', '/staff/orders/' || o.id, o.id::text, current_date
       where not exists (select 1 from app.todo where source = 'refund_failed:' || o.id and done_at is null);
      return jsonb_build_object('ok', true, 'applied', true, 'order_id', o.id, 'reason', 'refund_failed');
    end if;
    update app.todo set done_at = now() where source = 'refund_failed:' || o.id and done_at is null and v_amount >= v_card;
    if v_amount is null or v_amount <= 0 or v_amount <= v_card then return jsonb_build_object('ok', true, 'applied', false, 'reason', 'no_new_refund'); end if;
    o := app.order_refunded(o.id, v_amount - v_card, 'card', p ->> 'id');
    return jsonb_build_object('ok', true, 'applied', true, 'order_id', o.id, 'status', o.status);
  end if;
  return jsonb_build_object('ok', true, 'applied', false, 'reason', 'ignored');
end $$;

-- ---------------------------------------------------------------- Finance records an e-Transfer
create function app.order_payment(p jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare o zil.orders; v_do text := coalesce(nullif(p ->> 'do', ''), 'payment'); v_cents bigint; v_ref text := btrim(coalesce(p ->> 'reference', '')); v_key text; v_due bigint; v_in bigint; v_other text;
begin
  if not app.money_role_ok() then raise exception 'This is for Finance and Admin.' using errcode = '42501'; end if;
  if coalesce(p ->> 'id', '') !~ '^[0-9a-f-]{36}$' then raise exception 'That order does not exist.' using errcode = '22023'; end if;
  select * into o from zil.orders where id = (p ->> 'id')::uuid;
  if not found then raise exception 'That order does not exist.' using errcode = '22023'; end if;
  if replace(btrim(coalesce(p ->> 'amount', '')), ',', '') !~ '^[0-9]{1,7}([.][0-9]{1,2})?$' then raise exception 'Give the amount in dollars, like 480.25.' using errcode = '22023'; end if;
  v_cents := round(replace(btrim(p ->> 'amount'), ',', '')::numeric * 100)::bigint;
  if v_cents <= 0 then raise exception 'Give the amount in dollars, like 480.25.' using errcode = '22023'; end if;
  if length(v_ref) not between 3 and 60 then raise exception 'Write the e-Transfer reference (3 to 60 characters).' using errcode = '22023'; end if;
  v_key := case when v_do = 'refund' then 'etransfer_out:' else 'etransfer:' end || upper(regexp_replace(v_ref, '\s+', '', 'g'));
  if v_do = 'payment' then perform app.promo_lock(o.promo_code, o.customer_id); end if;
  select * into o from zil.orders where id = o.id for update;
  select x.number into v_other from zil.payments y join zil.orders x on x.id = y.order_id where y.stripe_ref = v_key;
  if v_other is not null then raise exception 'That e-Transfer is already recorded on order %.', v_other using errcode = '22023'; end if;
  if v_do = 'payment' then
    v_due := o.total_cents - o.paid_cents;
    if o.status = 'cancelled' then raise exception 'This order is cancelled. Send the money back, or ask the customer to order again.' using errcode = '22023'; end if;
    if o.status <> 'new' then raise exception 'This order is already paid. Send the money back to the customer.' using errcode = '22023'; end if;
    if v_cents > v_due then raise exception 'The order owes %. Record that amount and send the rest back.', app.money(v_due) using errcode = '22023'; end if;
    if v_cents = v_due then
      o := app.order_settled(o.id, v_cents, 'etransfer', v_key, null, p_staff);
    else
      -- banks cap one e-Transfer, so a large order may arrive in parts
      insert into zil.payments (order_id, kind, amount_cents, method, stripe_ref) values (o.id, 'payment', v_cents, 'etransfer', v_key);
      update zil.orders set paid_cents = paid_cents + v_cents where id = o.id returning * into o;
      -- the price is promised once money is in: the code is used now, and comes off the other orders that carry it
      if o.promo_code is not null then
        perform app.promo_use(o.promo_code, o.id);
        perform app.order_drop_discount(o.promo_code, case when o.promo_code like 'ZF%' then o.customer_id end, o.id);
      end if;
      insert into zil.order_events (order_id, kind, staff_id, note) values (o.id, 'payment_part', p_staff, app.money(v_cents) || ' by e-Transfer, ' || app.money(o.total_cents - o.paid_cents) || ' still to come');
      perform app.live_bump(array['orders', 'money']);
    end if;
  elsif v_do = 'refund' then
    select coalesce(sum(case when kind = 'payment' then amount_cents else -amount_cents end), 0) into v_in from zil.payments where order_id = o.id and method = 'etransfer';
    if v_in <= 0 then raise exception 'Nothing on this order was paid by e-Transfer. A card refund is made in the card account and shows here by itself.' using errcode = '22023'; end if;
    if v_cents > v_in then raise exception 'At most % came by e-Transfer and was not sent back yet.', app.money(v_in) using errcode = '22023'; end if;
    o := app.order_refunded(o.id, v_cents, 'etransfer', v_key, p_staff);
  else raise exception 'That action is not available.' using errcode = '22023';
  end if;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'order.' || v_do, o.id::text, jsonb_build_object('amount_cents', v_cents, 'reference', v_ref, 'method', 'etransfer'));
  return jsonb_build_object('ok', true, 'status', o.status, 'owed_cents', greatest(o.total_cents - o.paid_cents, 0));
end $$;

select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$    when 'staff_do:order_note' then$o$,
  $n$    when 'staff_do:order_payment' then return app.order_payment(p, p_staff);
    when 'staff_do:order_note' then$n$);
select pg_temp.patch_fn('app.order_detail(uuid)'::regprocedure, $o$    'proof_required', $o$,
  $n$    'etransfer_cents', (select coalesce(sum(case when y.kind = 'payment' then y.amount_cents else -y.amount_cents end), 0) from zil.payments y where y.order_id = o.id and y.method = 'etransfer'),
    'extra_payments', (select coalesce(jsonb_agg(jsonb_build_object('ref', x.stripe_ref, 'amount_cents', x.amount_cents, 'returned_cents', x.returned_cents, 'reason', x.reason, 'at', x.at) order by x.at desc), '[]'::jsonb) from zil.extra_payments x where x.order_id = o.id),
    'proof_required', $n$);

-- an order cancelled after money came in: Finance gets a To do with what the refund settings give back
create function app.order_cancel_refund() returns trigger
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_pct numeric; v_left bigint := new.paid_cents - new.refunded_cents; v_give bigint;
begin
  if new.status = 'cancelled' and old.status <> 'cancelled' and v_left > 0 then
    v_pct := case when old.status = 'in_production' then coalesce((app.setting('refunds') ->> 'in_production_pct')::numeric, 50) else coalesce((app.setting('refunds') ->> 'before_production_pct')::numeric, 100) end;
    v_give := round(v_left * v_pct / 100.0)::bigint;
    if v_give > 0 then
      insert into app.todo (title, priority, source, kind, role, detail, url, object_id, due)
      values ('Refund ' || app.money(v_give) || ' on cancelled order ' || new.number, 1, 'order_refund:' || new.id, 'money', 'finance',
        'The order was cancelled ' || case when old.status = 'in_production' then 'in production' else 'before production' end || ' with ' || app.money(v_left) || ' paid; the refund settings give back ' || trim(to_char(v_pct, 'FM990')) || '%. '
        || 'Refund a card payment in the card account. Send an e-Transfer back, then record it on the order.', '/staff/orders/' || new.id, new.id::text, current_date + 1);
    end if;
  end if;
  return new;
end $$;
create trigger order_cancel_refund after update of status on zil.orders for each row execute function app.order_cancel_refund();
select pg_temp.patch_fn('app.claim_act(jsonb, uuid)'::regprocedure, $o$'We are refunding ' || app.money(v_amount) || ' to your card.'$o$, $n$'We are refunding ' || app.money(v_amount) || '.'$n$);
select pg_temp.patch_fn('app.claim_act(jsonb, uuid)'::regprocedure, $o$'Approved by staff for a reported problem. Refund it in the payment account; the order shows it when the refund is recorded.'$o$,
  $n$'Approved by staff for a reported problem. Refund a card payment in the card account; the order shows it when the refund is recorded. For an order paid by e-Transfer, send it back and record it on the order.'$n$);

-- ---------------------------------------------------------------- the order page and the card forms
-- How to pay an unpaid order (the same facts as its invoice, with the balance left). A paid order reads its invoice.
create function app.order_pay_facts(p_token text) returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select app.order_invoice(o) from zil.orders o where o.token = p_token and length(p_token) >= 32 and o.status = 'new' $$;

create function app.order_card(p_order uuid) returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('status', o.status, 'due_cents', greatest(o.total_cents - o.paid_cents, 0), 'intent_id', case when o.stripe_session_id like 'int\_%' then o.stripe_session_id end) from zil.orders o where o.id = p_order $$;

create or replace function app.order_set_session(p_id uuid, p_session text) returns void
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  update zil.orders set stripe_session_id = p_session, updated_at = now() where id = p_id and status = 'new' and stripe_session_id is distinct from p_session;
  if p_session ~ '^int_' then insert into zil.card_forms (intent_id, order_id) values (p_session, p_id) on conflict (intent_id) do nothing; end if;
end $$;

-- The open forms to read again now (each row is marked read, so two ticks never take the same one). With an order: all of
-- its forms, at once. An order that was paid another way or cancelled comes first, every minute, until its form is closed.
create function app.card_forms_due(p_order uuid default null, p_limit integer default 20) returns jsonb
language sql volatile security definer set search_path = pg_catalog, pg_temp as $$
  with due as (
    select f.intent_id from zil.card_forms f join zil.orders o on o.id = f.order_id
     where f.closed_at is null and (f.order_id = p_order or p_order is null
       and coalesce(f.checked_at, f.opened_at) < now() - case when o.status <> 'new' or f.intent_id is distinct from o.stripe_session_id then interval '1 minute' when f.opened_at > now() - interval '1 day' then interval '5 minutes' else interval '2 hours' end)
     order by (o.status <> 'new') desc, f.checked_at nulls first limit least(greatest(p_limit, 1), 100) for update of f skip locked),
  u as (update zil.card_forms f set checked_at = now() from due where f.intent_id = due.intent_id returning f.*)
  select coalesce(jsonb_agg(jsonb_build_object('intent_id', u.intent_id, 'status', o.status, 'due_cents', greatest(o.total_cents - o.paid_cents, 0),
    -- keep: the order still waits for this very form; past 14 days it is closed and the customer opens a new one
    'keep', o.status = 'new' and u.intent_id is not distinct from o.stripe_session_id and u.opened_at > now() - interval '14 days')), '[]'::jsonb) from u join zil.orders o on o.id = u.order_id $$;

create function app.card_form_closed(p_intent text) returns void
language sql security definer set search_path = pg_catalog, pg_temp as $$ update zil.card_forms set closed_at = now() where intent_id = p_intent and closed_at is null $$;

do $$ declare f text; begin
  foreach f in array array['app.promo_lock(text, uuid)', 'app.order_drop_discount(text, uuid, uuid)', 'app.order_settled(uuid, bigint, text, text, text, uuid)', 'app.payment_extra(zil.orders, text, bigint, text)',
    'app.order_refunded(uuid, bigint, text, text, uuid)', 'app.order_payment(jsonb, uuid)', 'app.order_cancel_refund()', 'app.order_pay_facts(text)', 'app.order_card(uuid)', 'app.card_forms_due(uuid, integer)', 'app.card_form_closed(text)'] loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;
grant execute on function app.order_pay_facts(text), app.order_card(uuid), app.card_forms_due(uuid, integer), app.card_form_closed(text) to service_role;

update app.schema_marker set version = 98, applied_at = now();
