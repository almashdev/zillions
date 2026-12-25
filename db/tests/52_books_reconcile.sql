select test.suite('52 the books agree with the money (REQ-019)');
-- One order of each kind, from payment to refund, and every cent of it in the ledger: a Zillions order (setup fee, code,
-- shipping, HST, partner commission, shop pay with a charge taken), a print shop's store order (platform fee), an order
-- paid by e-Transfer, and an extra payment.
create function pg_temp.bal(p_account text, p_party uuid default null) returns bigint language sql as $$
  select coalesce(sum(debit_cents - credit_cents), 0)::bigint from zil.journal_lines where account_code = p_account and (p_party is null or party_id = p_party) $$;
create function pg_temp.jl(p_key text, p_account text) returns bigint language sql as $$
  select coalesce(sum(l.debit_cents - l.credit_cents), 0)::bigint from zil.journal j join zil.journal_lines l on l.journal_id = j.id where j.source_key = p_key and l.account_code = p_account $$;
do $$
declare
  pid uuid := (select id from zil.products where sanmar_style = 'DT6000');
  adm uuid := test.mk_staff('Ada Books', 'admin'); fin uuid := test.mk_staff('Fin Books', 'finance'); pro uuid := test.mk_staff('Pia Books', 'production');
  shop uuid; tid uuid; ptn uuid; base jsonb; o zil.orders; o2 zil.orders; o3 zil.orders; r jsonb; j zil.fulfilment_jobs; j2 zil.fulfilment_jobs; c zil.partner_commissions; pay uuid; ref uuid; po uuid; b0 bigint; b1 bigint; x uuid; v_month date := date_trunc('month', now() at time zone 'America/Toronto')::date;
begin
  update zil.settings set value = value || '{"required_before_production": false}' where key = 'proof';
  base := jsonb_build_object('name', 'Bo Books', 'email', 'bo.books@example.test', 'speed_tier', 'standard', 'shipping_address', '{"line1":"1 Book St","city":"Hamilton","province":"ON","postal_code":"L8P 1A1"}'::jsonb,
    'items', jsonb_build_array(jsonb_build_object('product_id', pid, 'color', 'Grey', 'sizes', '{"M":6}'::jsonb, 'quantity', 6, 'print_method', 'dtg', 'locations', '["front"]'::jsonb,
      'garment_unit_cents', 800, 'decoration_unit_cents', 333, 'unit_cents', 1133, 'setup_cents', 2500, 'line_total_cents', 9298)));
  r := app.door(adm, 'aal2', 'admin_do', 'print_shop_save', jsonb_build_object('slug', 'recon-press', 'name', 'Recon Press', 'email', 'recon@example.test', 'capabilities', jsonb_build_array('dtg'),
    'address', '{"line1":"3 Shop St","city":"Hamilton","province":"ON","postal_code":"L8P 1A1"}'::jsonb, 'rates', jsonb_build_array(jsonb_build_object('method', 'dtg', 'unit_cents', 401))));
  shop := (r ->> 'id')::uuid;
  update zil.print_shops set agreement_signed_at = now(), status = 'active' where id = shop;
  insert into zil.partners (code, name, email, commission_pct, portal_sha256) values ('books', 'Bea Books', 'bea.books@example.test', 8, encode(sha256('books-52'::bytea), 'hex')) returning id into ptn;
  insert into zil.promo_codes (code, amount_cents, expires_at) values ('ZBOOKS52', 1000, now() + interval '10 days');

  -- 1. a Zillions order by card
  r := app.order_create(base || '{"promo_code":"ZBOOKS52"}');
  select * into o from zil.orders where id = (r ->> 'id')::uuid;
  perform app.order_partner_set(o.id, 'books');
  perform app.stripe_event_apply(jsonb_build_object('id', 'evt_b52_1', 'type', 'payment_intent.succeeded', 'reference', o.id, 'payment_intent', 'int_b52_1', 'amount_cents', o.total_cents));
  select id into pay from zil.payments where order_id = o.id;
  perform app.ledger_sweep(100000);
  perform test.ok('the order has a discount, shipping and HST', o.discount_cents = 1000 and o.shipping_cents > 0 and o.tax_cents = round((o.subtotal_cents - 1000 + o.shipping_cents) * 0.13));
  perform test.eq('the card balance holds the payment', pg_temp.jl('pay:' || pay, '1000'), o.total_cents);
  perform test.eq('sales is products and shipping after the discount', pg_temp.jl('pay:' || pay, '4000'), -(o.subtotal_cents - o.discount_cents + o.shipping_cents));
  perform test.eq('HST is owed', pg_temp.jl('pay:' || pay, '2200'), -o.tax_cents);
  select * into c from zil.partner_commissions where order_id = o.id;
  perform test.eq('the commission counts the setup fee once', c.amount_cents, round((o.subtotal_cents - o.discount_cents) * 0.08)::bigint);
  -- shipped with a charge taken from the shop's pay
  insert into zil.shop_charges (shop_id, reason, amount_cents, evidence_state, override_reason) values (shop, 'Blanks at cost', 300, 'override', 'Agreed in writing');
  select * into j from zil.fulfilment_jobs where order_id = o.id;
  update zil.fulfilment_jobs set shop_id = shop, payout_cents = 6 * 401 where id = j.id;
  perform app.order_status_set(o.id, 'in_production', pro);
  perform app.door(pro, 'aal2', 'ops_do', 'fulfilment_act', jsonb_build_object('id', j.id, 'do', 'step', 'to', 'shipped', 'carrier', 'UPS', 'tracking', '1ZB52A', 'waive', 'Test: photos sent by email'));
  select * into j from zil.fulfilment_jobs where id = j.id;
  select id into po from app.payout where reference = j.number;
  perform app.ledger_sweep(100000);
  perform test.eq('the shop is owed its pay less the charge', -pg_temp.bal('2000', shop), j.payout_cents - 300);
  perform test.ok('the fee check finds nothing wrong in it', not exists (select 1 from jsonb_array_elements(app.fee_audit(v_month) -> 'problems') p where p ->> 'ref' in (j.number, o.number)));
  update app.payout set status = 'sent', sent_at = now(), transfer_id = 'manual:' || gen_random_uuid() where id = po;
  perform app.ledger_sweep(100000);
  perform test.eq('sent by hand, it left the bank', pg_temp.jl('shoppay:' || po, '1010'), -(j.payout_cents - 300));
  perform test.eq('and nothing is owed', pg_temp.bal('2000', shop), 0::bigint);
  -- the commission is approved, then half the order is refunded, then it is paid
  update zil.partner_commissions set status = 'approved', approved_at = now() where id = c.id;
  perform app.ledger_sweep(100000);
  perform test.eq('the commission is owed', -pg_temp.bal('2300', ptn), c.amount_cents);
  perform app.stripe_event_apply(jsonb_build_object('id', 'evt_b52_2', 'type', 'charge.refunded', 'payment_intent', 'int_b52_1', 'amount_cents', o.total_cents / 2));
  select id into ref from zil.payments where order_id = o.id and kind = 'refund';
  perform app.ledger_sweep(100000);
  select * into c from zil.partner_commissions where id = c.id;
  perform test.ok('a refund makes it smaller', c.amount_cents < round((o.subtotal_cents - o.discount_cents) * 0.08));
  perform test.eq('and the books follow', -pg_temp.bal('2300', ptn), c.amount_cents);
  perform test.eq('the refund takes its share of the HST back', pg_temp.jl('refund:' || ref, '2200'), round((o.total_cents / 2) * o.tax_cents::numeric / o.total_cents)::bigint);
  perform test.eq('and the rest from sales', pg_temp.jl('refund:' || ref, '4900') + pg_temp.jl('refund:' || ref, '2200'), o.total_cents / 2);
  update zil.partner_commissions set status = 'paid', paid_at = now(), paid_reference = 'ET-52' where id = c.id;
  perform app.ledger_sweep(100000);
  perform test.eq('paid: nothing is owed', pg_temp.bal('2300', ptn), 0::bigint);
  perform test.eq('the cost is what was paid', pg_temp.jl('pc_paid:' || c.id, '1010'), -c.amount_cents);

  -- 2. a print shop's store order: the shop's markup and pay less the platform fee
  insert into zil.tenants (slug, name, contact_email, print_shop_id, platform_fee_pct, markup_pct) values ('recon-store', 'Books Store', 'recon@example.test', shop, 10, 0) returning id into tid;
  b0 := pg_temp.bal('4000');
  r := app.order_create(base || jsonb_build_object('tenant_id', tid, 'email', 'store.buyer@example.test'));
  select * into o2 from zil.orders where id = (r ->> 'id')::uuid;
  perform app.order_partner_set(o2.id, 'books');
  perform app.stripe_event_apply(jsonb_build_object('id', 'evt_b52_3', 'type', 'payment_intent.succeeded', 'reference', o2.id, 'payment_intent', 'int_b52_2', 'amount_cents', o2.total_cents));
  perform app.ledger_sweep(100000);
  select id into pay from zil.payments where order_id = o2.id;
  perform test.eq('a store order is on 4010', pg_temp.jl('pay:' || pay, '4010'), -(o2.total_cents - o2.tax_cents));
  perform test.eq('and not on 4000', pg_temp.bal('4000'), b0);
  perform test.eq('a store order pays no partner', (select count(*) from zil.partner_commissions where order_id = o2.id), 0::bigint);
  select * into j2 from zil.fulfilment_jobs where order_id = o2.id;
  perform test.eq('the shop earns the products and shipping, less the blanks and the platform fee', j2.payout_cents, o2.subtotal_cents + o2.shipping_cents - j2.blanks_cost_cents - round(o2.subtotal_cents * 0.10)::bigint);
  perform app.order_status_set(o2.id, 'in_production', pro);
  perform app.door(pro, 'aal2', 'ops_do', 'fulfilment_act', jsonb_build_object('id', j2.id, 'do', 'step', 'to', 'shipped', 'carrier', 'UPS', 'tracking', '1ZB52B', 'waive', 'Test: photos sent by email'));
  perform app.ledger_sweep(100000);
  perform test.eq('and that is what the books owe it', -pg_temp.bal('2000', shop), j2.payout_cents);
  perform app.stripe_event_apply(jsonb_build_object('id', 'evt_b52_4', 'type', 'charge.refunded', 'payment_intent', 'int_b52_2', 'amount_cents', o2.total_cents));
  perform app.ledger_sweep(100000);
  perform test.eq('refunded in full, no HST of it is left', pg_temp.jl('pay:' || pay, '2200') + (select sum(pg_temp.jl('refund:' || y.id, '2200')) from zil.payments y where y.order_id = o2.id and kind = 'refund'), 0::numeric);

  -- 3. an e-Transfer order, reversed commission
  b1 := pg_temp.bal('1000');
  r := app.order_create(base);
  select * into o3 from zil.orders where id = (r ->> 'id')::uuid;
  perform app.order_partner_set(o3.id, 'books');
  perform app.door(fin, 'aal2', 'staff_do', 'order_payment', jsonb_build_object('id', o3.id, 'accepted', 'on', 'amount', '20', 'reference', 'B52-1'));
  perform app.door(fin, 'aal2', 'staff_do', 'order_payment', jsonb_build_object('id', o3.id, 'accepted', 'on', 'amount', ((o3.total_cents - 2000) / 100.0)::numeric(12, 2)::text, 'reference', 'B52-2'));
  update zil.partner_commissions set status = 'approved', approved_at = now() where order_id = o3.id;
  perform app.ledger_sweep(100000);
  perform test.eq('two e-Transfers reached the bank', (select sum(pg_temp.jl('pay:' || y.id, '1010')) from zil.payments y where y.order_id = o3.id), o3.total_cents::numeric);
  perform test.eq('not the card balance', pg_temp.bal('1000'), b1);
  perform test.ok('its commission is owed', pg_temp.bal('2300', ptn) < 0);
  perform app.order_status_set(o3.id, 'cancelled', pro);
  perform app.door(fin, 'aal2', 'staff_do', 'order_payment', jsonb_build_object('id', o3.id, 'do', 'refund', 'amount', (o3.total_cents / 100.0)::numeric(12, 2)::text, 'reference', 'B52-3'));
  perform app.ledger_sweep(100000);
  perform test.eq('cancelled: no commission is owed', pg_temp.bal('2300', ptn), 0::bigint);
  perform test.ok('the summary tells card from e-Transfer', (app.internal_money_summary(v_month, v_month + 31) #>> '{by_method,etransfer}')::bigint >= o3.total_cents);

  -- 4. an extra payment is a debt until it is given back
  perform app.stripe_event_apply(jsonb_build_object('id', 'evt_b52_5', 'type', 'payment_intent.succeeded', 'reference', o3.id, 'payment_intent', 'int_b52_x', 'amount_cents', 4242));
  select id into x from zil.extra_payments where stripe_ref = 'int_b52_x';
  perform app.ledger_sweep(100000);
  perform test.eq('an extra payment is owed back', pg_temp.jl('xpay:' || x, '2400'), -4242::bigint);
  perform app.stripe_event_apply(jsonb_build_object('id', 'evt_b52_6', 'type', 'charge.refunded', 'payment_intent', 'int_b52_x', 'amount_cents', 4242));
  perform app.ledger_sweep(100000);
  perform test.eq('given back, it is gone', pg_temp.jl('xret:' || x || ':4242', '2400') + pg_temp.jl('xret:' || x || ':4242', '1000'), 0::bigint);

  -- all of it
  perform test.eq('nothing is left to post', (app.ledger_sweep(100000) ->> 'posted')::integer + (app.ledger_sweep(100000) ->> 'failed')::integer, 0);
  perform test.eq('the card balance is the card money in less out', (select sum(pg_temp.jl(k, '1000')) from (select 'pay:' || y.id k from zil.payments y where y.order_id in (o.id, o2.id, o3.id) union all select 'refund:' || y.id from zil.payments y where y.order_id in (o.id, o2.id, o3.id)) s),
    (select sum(case when kind = 'payment' then amount_cents else -amount_cents end) from zil.payments where order_id in (o.id, o2.id, o3.id) and method = 'card'));
end $$;
