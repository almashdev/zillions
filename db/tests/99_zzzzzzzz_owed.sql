-- A price that changes (0154, almash REQ-112): what a customer owes, a quote that changes after it went out, and a price that changes after payment.
select test.suite('99 still to pay');
-- the limit on what staff take off alone has its own test (price_guard)
update zil.settings set value = value || '{"discount_max_pct": 100}' where key = 'quote';
create function pg_temp.pay(p_order uuid, p_cents bigint, p_ref text) returns jsonb language sql as $$
  select app.stripe_event_apply(jsonb_build_object('id', 'evt_' || p_ref, 'type', 'payment_intent.succeeded', 'reference', p_order, 'amount_cents', p_cents, 'session_id', p_ref, 'payment_intent', p_ref)) $$;
create function pg_temp.back(p_total bigint, p_ref text) returns jsonb language sql as $$
  select app.stripe_event_apply(jsonb_build_object('id', 'evt_back_' || p_ref || '_' || p_total, 'type', 'charge.refunded', 'amount_cents', p_total, 'payment_intent', p_ref)) $$;
create function pg_temp.mails(p_number text, p_template text) returns bigint language sql as $$
  select count(*) from zil.email_jobs where template = p_template and coalesce(vars ->> 'quote_number', vars ->> 'order_number') = p_number $$;
-- the site's list Still to pay: the orders of app.customer_orders that owe something
create function pg_temp.owed(p_customer uuid, p_tenant uuid) returns jsonb language sql as $$
  select coalesce(jsonb_agg(x order by x ->> 'created_at'), '[]') from jsonb_array_elements(app.customer_orders(p_customer, null, p_tenant)) x where (x ->> 'owed_cents')::bigint > 0 $$;
create function pg_temp.sent(p_token text) returns boolean language sql as $$ select app.order_progress(p_token) ->> 'etransfer_sent_at' is not null $$;
create function pg_temp.refunds(p_order uuid) returns text language sql as $$ select string_agg(title, ' | ') from app.todo where source = 'price_refund:' || p_order and done_at is null $$;

do $$
declare
  sal uuid := test.mk_staff('Olga', 'sales'); fin uuid := test.mk_staff('Fern', 'finance'); adm uuid := test.mk_staff('Ada', 'admin'); pro uuid := test.mk_staff('Pim', 'production');
  zt uuid := (select id from zil.tenants where is_zillions); st uuid; l uuid; qid uuid; tok text; q zil.quotes; o zil.orders; j jsonb; v_cust uuid; v_total bigint; v_items uuid[]; c1 uuid; c2 uuid; n bigint; q2 uuid; o2 zil.orders; v_first bigint;
  v_lines jsonb := '[{"description": "Heavy hoodie, left chest logo", "print_method": "embroidery", "quantity": 50, "unit_cents": 3200, "setup_cents": 9000}, {"description": "Tote bag, one colour", "print_method": "screen_print", "quantity": 100, "unit_cents": 650}]';
  v_addr jsonb := '{"line1": "100 Example St", "city": "Toronto", "province": "ON", "postal_code": "M5V 2T6"}';
begin
  -- ---- a quote that is out changes in place ------------------------------------------------------------------------------
  l := (app.lead_create('{"kind": "quote", "name": "Oona Example", "email": "oona@example.test", "detail": {"product_type": "hoodie", "quantity": 50, "method": "embroidery"}}') ->> 'id')::uuid;
  qid := (app.door(sal, 'aal2', 'staff_do', 'quote_save', jsonb_build_object('lead', l, 'lines', v_lines)) ->> 'id')::uuid;
  perform app.door(sal, 'aal2', 'staff_do', 'quote_send', jsonb_build_object('id', qid));
  select * into q from zil.quotes where id = qid; tok := q.token;
  perform app.quote_by_token(tok);
  perform app.size_list_make(jsonb_build_object('quote_token', tok, 'line_no', 1));
  update zil.size_lists set used_at = now(), used_sizes = '{"M": 100}', status = 'closed' where quote_id = qid;
  -- the hoodies get dearer, a cap is added first and the totes move to the third place
  j := app.door(sal, 'aal2', 'staff_do', 'quote_save', jsonb_build_object('id', qid, 'note', 'The heavier hoodie, as you asked.', 'lines', '[{"description": "Cap", "print_method": "embroidery", "quantity": 10, "unit_cents": 2000, "was": ""}]'::jsonb
    || jsonb_build_array(v_lines -> 0 || '{"unit_cents": 3500, "was": 0}'::jsonb, v_lines -> 1 || '{"was": 1}'::jsonb)));
  select * into q from zil.quotes where id = qid;
  perform test.ok('a sent quote changes in place: next version, same link, still open', q.version = 2 and q.token = tok and q.status = 'sent' and q.viewed_at is null and q.expires_at > now());
  perform test.eq('only the changed line has another price', (q.lines -> 2 ->> 'line_total_cents')::bigint, 65000::bigint);
  perform test.eq('the size list stays with its line', (select line_no || ':' || (used_sizes ->> 'M') from zil.size_lists where quote_id = qid), '2:100');
  perform test.ok('one email says what changed, with the staff message', pg_temp.mails(q.number, 'customer_quote_changed') = 1
    and (select vars ->> 'old_total' = '$2,340.00' and vars ->> 'total_before_tax' = '$2,690.00' and vars ->> 'note' = 'The heavier hoodie, as you asked.' from zil.email_jobs where template = 'customer_quote_changed' and vars ->> 'quote_number' = q.number));
  perform test.eq('nobody is told that the quote was withdrawn', pg_temp.mails(q.number, 'customer_quote_withdrawn'), 0::bigint);
  perform test.throws('an older version is never approved', format('select app.quote_approve(%L, %L)', tok, jsonb_build_object('shipping_address', v_addr, 'version', 1)), 'changed this quote');

  -- the quiet edit: no email at all, the history says so, and staff can send it later
  n := (select count(*) from zil.email_jobs);
  perform app.door(sal, 'aal2', 'staff_do', 'quote_save', jsonb_build_object('id', qid, 'lines', q.lines, 'discount_cents', 9000, 'note', q.note, 'tell', 'off'));
  perform test.eq('a quiet change sends no email', (select count(*) from zil.email_jobs), n);
  perform test.ok('the history says it was not emailed', exists (select 1 from zil.lead_notes where lead_id = l and note like '%changed%Not emailed to the customer.'));
  perform test.ok('staff see that the customer does not know', (app.door(sal, 'aal2', 'staff_read', 'quote', jsonb_build_object('id', qid)) ->> 'untold')::boolean);
  update zil.quotes set sent_at = now() - interval '12 days', expires_at = now() + interval '2 days' where id = qid;
  perform app.quotes_tick();
  perform test.eq('no reminder carries a price that was not told', pg_temp.mails(q.number, 'customer_quote_reminder'), 0::bigint);
  perform app.door(sal, 'aal2', 'staff_do', 'quote_send', jsonb_build_object('id', qid));
  perform test.ok('sending it later is the email of the change', pg_temp.mails(q.number, 'customer_quote_changed') = 2 and not (app.door(sal, 'aal2', 'staff_read', 'quote', jsonb_build_object('id', qid)) ->> 'untold')::boolean);
  perform test.throws('Production cannot change a quote', format('select app.door(%L, ''aal2'', ''staff_do'', ''quote_save'', %L)', pro, jsonb_build_object('id', qid, 'lines', v_lines)), 'Sales, Support and Admin');

  -- ---- no dead ends: an expired quote is asked for again in one tap ----------------------------------------------------------
  update zil.quotes set expires_at = now() - interval '1 minute' where id = qid;
  perform test.ok('the customer asks for an expired quote again', (app.quote_ask_again(tok) ->> 'ok')::boolean and (app.quote_ask_again(tok) ->> 'ok')::boolean);
  perform test.ok('two taps are one To do and one alert, for the maker', (select count(*) = 1 and bool_and(assignee_staff_id = sal) from app.todo where source = 'quote_again:' || qid) and (select count(*) from app.alert where code = 'quote_again' and staff_id = sal) = 1);
  perform test.ok('the page knows it was asked', (app.quote_by_token(tok) ->> 'asked_again')::boolean);
  perform app.door(sal, 'aal2', 'staff_do', 'quote_send', jsonb_build_object('id', qid));
  select * into q from zil.quotes where id = qid;
  perform test.ok('staff send it again as it is: open on the same link, with a new last day', q.status = 'sent' and q.token = tok and q.expires_at > now() + interval '10 days');
  perform test.ok('which closes the To do', not exists (select 1 from app.todo where source = 'quote_again:' || qid and done_at is null));
  perform test.ok('an open quote needs no asking', not (app.quote_ask_again(tok) ->> 'ok')::boolean);
  perform app.quote_decline(tok, 'Too many pieces.');
  perform app.door(sal, 'aal2', 'staff_do', 'quote_save', jsonb_build_object('id', qid, 'lines', v_lines));
  perform test.ok('a declined quote is changed and sent in one step', (select status = 'sent' and decline_reason is null and order_id is null from zil.quotes where id = qid));

  -- ---- approved and not paid: the order follows the quote -------------------------------------------------------------------
  j := app.quote_approve(tok, jsonb_build_object('shipping_address', v_addr, 'version', (select version from zil.quotes where id = qid)));
  select * into o from zil.orders where id = (j ->> 'id')::uuid; v_cust := o.customer_id;
  perform test.eq('an approved quote that is not paid is owed', (select string_agg(x ->> 'number' || ' ' || (x ->> 'owed_cents'), ',') from jsonb_array_elements(pg_temp.owed(v_cust, zt)) x), o.number || ' ' || o.total_cents);
  perform app.order_set_session(o.id, 'int_owed_old');
  v_items := (select array_agg(id order by created_at, id) from zil.order_items where order_id = o.id);
  update zil.order_items set specs = specs || '{"kept": true}' where id = v_items[2];
  select * into q from zil.quotes where id = qid;
  perform app.door(sal, 'aal2', 'staff_do', 'quote_save', jsonb_build_object('id', qid, 'lines', jsonb_build_array(v_lines -> 1 || '{"was": 1, "quantity": 120}'::jsonb)));
  select * into o from zil.orders where id = o.id;
  perform test.ok('its order takes the new lines and keeps the line that stayed', (select count(*) = 1 and bool_and(id = v_items[2] and quantity = 120 and specs ? 'kept') from zil.order_items where order_id = o.id));
  perform test.ok('the sums still add up', o.subtotal_cents = 78000 and o.total_cents = o.subtotal_cents - o.discount_cents + o.shipping_cents + o.tax_cents and o.tax_cents = round(78000 * 0.13));
  perform test.eq('one email about the changed order', pg_temp.mails(o.number, 'customer_order_price_changed'), 1::bigint);
  perform test.eq('the old card form is closed, not kept', (select x ->> 'keep' = 'false' or (x ->> 'due_cents')::bigint = o.total_cents from jsonb_array_elements(app.card_forms_due(o.id)) x where x ->> 'intent_id' = 'int_owed_old'), true);
  perform pg_temp.pay(o.id, 264420, 'int_owed_old');
  perform test.ok('money for the old amount does not pay the order: Finance gives it back', (select status = 'new' and paid_cents = 0 from zil.orders where id = o.id) and exists (select 1 from zil.extra_payments where stripe_ref = 'int_owed_old' and reason = 'amount'));

  -- ---- a price that changes on the order ------------------------------------------------------------------------------------
  v_first := o.total_cents;
  perform pg_temp.pay(o.id, o.total_cents, 'int_owed_1');
  perform test.eq('nothing is owed once it is paid', pg_temp.owed(v_cust, zt), '[]'::jsonb);
  perform test.throws('after money came in the quote stays as it was agreed', format('select app.door(%L, ''aal2'', ''staff_do'', ''quote_save'', %L)', sal, jsonb_build_object('id', qid, 'lines', v_lines)), 'Change the price on its order');
  perform test.throws('Finance cannot change a price: it gives the refund', format('select app.door(%L, ''aal2'', ''staff_do'', ''order_charge'', %L)', fin, jsonb_build_object('id', o.id, 'do', 'less', 'what', 'Late delivery', 'amount', '10')), 'Sales, Support and Admin');
  perform app.door(sal, 'aal2', 'staff_do', 'order_charge', jsonb_build_object('id', o.id, 'do', 'add', 'what', 'Rush delivery', 'amount', '100.00', 'message', 'You asked for Friday.'));
  select * into o from zil.orders where id = o.id;
  perform test.ok('a charge after payment is a balance with its tax', app.order_due(o) = 11300 and o.status = 'paid' and o.total_cents = v_first + 11300);
  perform test.ok('it is on the customer''s list, with its words', (select x ->> 'owed_cents' = '11300' and x -> 'charges' -> 0 ->> 'what' = 'Rush delivery' from jsonb_array_elements(pg_temp.owed(v_cust, zt)) x));
  perform test.ok('one email: what changed, the new total, what is left, the message', (select count(*) = 1 from zil.email_jobs where template = 'customer_order_price_changed' and vars ->> 'order_number' = o.number and vars ->> 'left' = '$113.00' and vars ->> 'total' = app.money(o.total_cents)
    and vars ->> 'old_total' = app.money(v_first) and vars ->> 'note' = 'You asked for Friday.' and vars ->> 'what' like 'Rush delivery%'));
  perform test.eq('the invoice owes the same', (app.order_invoice(o) ->> 'balance_cents')::bigint, 11300::bigint);
  perform test.eq('and lists the charge', app.order_invoice(o) -> 'items' -> 1 ->> 'name', 'Rush delivery');
  perform test.eq('and the invoices desk', (select x ->> 'balance_cents' from jsonb_array_elements(app.door(fin, 'aal2', 'staff_read', 'invoices', '{"show": "owing"}') -> 'rows') x where x ->> 'id' = o.id::text), '11300');
  perform app.order_set_session(o.id, 'int_owed_2');
  perform test.eq('the card form of the balance is for the balance', (app.order_card(o.id) ->> 'due_cents') || (app.order_card(o.id) ->> 'intent_id'), '11300int_owed_2');
  perform pg_temp.pay(o.id, 11200, 'int_owed_short');
  perform test.ok('another amount does not settle the balance', app.order_due((select x from zil.orders x where x.id = o.id)) = 11300 and exists (select 1 from zil.extra_payments where stripe_ref = 'int_owed_short'));
  perform pg_temp.pay(o.id, 11300, 'int_owed_2');
  j := app.stripe_event_apply(jsonb_build_object('id', 'evt_owed_again', 'type', 'payment_intent.succeeded', 'reference', o.id, 'amount_cents', 11300, 'session_id', 'int_owed_2', 'payment_intent', 'int_owed_2'));
  select * into o from zil.orders where id = o.id;
  perform test.ok('the balance is paid once, also when the event comes twice', o.paid_cents = o.total_cents and app.order_due(o) = 0 and j ->> 'reason' = 'already_paid' and (select sum(amount_cents) from zil.payments where order_id = o.id and kind = 'payment') = o.paid_cents);
  perform test.eq('with its own receipt', (select vars ->> 'received' from zil.email_jobs where template = 'customer_payment_receipt' and vars ->> 'order_number' = o.number and vars ? 'received'), '$113.00');
  perform pg_temp.pay(o.id, 11300, 'int_owed_3');
  perform test.ok('a second payment goes back to the customer', (select reason = 'double' from zil.extra_payments where stripe_ref = 'int_owed_3'));

  -- cheaper: one refund for Finance that follows the price
  n := o.total_cents;
  perform app.door(sal, 'aal2', 'staff_do', 'order_charge', jsonb_build_object('id', o.id, 'do', 'less', 'what', 'Two bags short', 'amount', '20', 'tell', 'off'));
  perform test.eq('money taken off waits as one refund', pg_temp.refunds(o.id), 'Refund $22.60 on order ' || o.number || ': its price went down');
  perform test.ok('and nothing was refunded', not exists (select 1 from zil.payments where order_id = o.id and kind = 'refund'));
  perform app.door(sal, 'aal2', 'staff_do', 'order_charge', jsonb_build_object('id', o.id, 'do', 'less', 'what', 'A dirty print', 'amount', '30', 'tell', 'off'));
  perform test.eq('the same refund follows', pg_temp.refunds(o.id), 'Refund $56.50 on order ' || o.number || ': its price went down');
  perform test.eq('no email while it is off', pg_temp.mails(o.number, 'customer_order_price_changed'), 2::bigint);
  perform test.ok('the order says what comes back and that the customer does not know', (select x ->> 'credit_cents' = '5650' and (x ->> 'untold')::boolean from (select app.door(sal, 'aal2', 'staff_read', 'order', jsonb_build_object('id', o.id)) x) y));
  perform app.door(sal, 'aal2', 'staff_do', 'order_charge', jsonb_build_object('id', o.id, 'do', 'tell', 'message', 'Sorry for the bags.'));
  perform test.ok('the later email covers both changes', (select vars ->> 'old_total' = app.money(n) and vars ->> 'credit' = '$56.50' and vars ->> 'note' = 'Sorry for the bags.' from zil.email_jobs where template = 'customer_order_price_changed' and vars ->> 'order_number' = o.number order by created_at desc, id limit 1)
    or exists (select 1 from zil.email_jobs where template = 'customer_order_price_changed' and vars ->> 'credit' = '$56.50' and vars ->> 'old_total' = app.money(n)));
  perform test.throws('and is sent once', format('select app.door(%L, ''aal2'', ''staff_do'', ''order_charge'', %L)', sal, jsonb_build_object('id', o.id, 'do', 'tell')), 'knows the price already');
  c1 := (select id from zil.order_charges where order_id = o.id and description = 'Two bags short');
  perform app.door(sal, 'aal2', 'staff_do', 'order_charge', jsonb_build_object('id', o.id, 'do', 'remove', 'charge', c1, 'tell', 'off'));
  perform test.eq('taking a change back moves the refund up and down', pg_temp.refunds(o.id), 'Refund $33.90 on order ' || o.number || ': its price went down');
  perform pg_temp.back(2000, 'int_owed_2');
  perform test.eq('a part refund leaves the rest', pg_temp.refunds(o.id), 'Refund $13.90 on order ' || o.number || ': its price went down');
  perform pg_temp.back(1390, 'int_owed_1');
  select * into o from zil.orders where id = o.id;
  perform test.ok('a refund of another card payment is counted apart, and the To do closes', pg_temp.refunds(o.id) is null and o.refunded_cents = 3390 and o.credited_cents = 3390 and app.order_owed(o) = 0 and app.order_credit(o) = 0);
  perform test.eq('the same refund told again adds nothing', pg_temp.back(1390, 'int_owed_1') ->> 'reason', 'seen');
  -- the price up again after the refund: the customer owes exactly what went back
  c2 := (select id from zil.order_charges where order_id = o.id and description = 'A dirty print');
  perform app.door(sal, 'aal2', 'staff_do', 'order_charge', jsonb_build_object('id', o.id, 'do', 'remove', 'charge', c2, 'tell', 'off'));
  select * into o from zil.orders where id = o.id;
  perform test.ok('the old price again gives exactly the old total', o.total_cents = n and app.order_due(o) = 3390);
  perform test.throws('more than the balance is not recorded', format('select app.door(%L, ''aal2'', ''staff_do'', ''order_payment'', %L)', fin, jsonb_build_object('id', o.id, 'do', 'payment', 'amount', '40', 'reference', 'CAowed1', 'accepted', 'on')), 'The order owes $33.90');
  perform app.order_etransfer_sent(o.token);
  perform test.ok('a balance can be announced as sent, once', pg_temp.sent(o.token) and (select count(*) from app.todo where source = 'etransfer_in:' || o.id and done_at is null and title like '%$33.90%') = 1);
  update zil.order_events set at = at - interval '1 hour' where order_id = o.id and kind = 'etransfer_sent';   -- one test is one moment
  perform app.door(fin, 'aal2', 'staff_do', 'order_payment', jsonb_build_object('id', o.id, 'do', 'payment', 'amount', '20', 'reference', 'CAowed2', 'accepted', 'on'));
  perform test.ok('a part by e-Transfer leaves the rest open', (pg_temp.owed(v_cust, zt) -> 0 ->> 'owed_cents') = '1390' and not pg_temp.sent(o.token));
  perform app.door(fin, 'aal2', 'staff_do', 'order_payment', jsonb_build_object('id', o.id, 'do', 'payment', 'amount', '13.90', 'reference', 'CAowed3', 'accepted', 'on'));
  perform test.throws('and nothing more is taken after it', format('select app.door(%L, ''aal2'', ''staff_do'', ''order_payment'', %L)', fin, jsonb_build_object('id', o.id, 'do', 'payment', 'amount', '1', 'reference', 'CAowed4', 'accepted', 'on')), 'already paid');

  -- a goodwill refund is never a debt; a problem refund and a price refund stay apart
  select * into o from zil.orders where id = o.id;
  perform pg_temp.back(3500, 'int_owed_1');
  perform test.eq('a refund that no price change asked for is not owed again', app.order_due((select x from zil.orders x where x.id = o.id)), 0::bigint);
  perform app.door(sal, 'aal2', 'staff_do', 'order_charge', jsonb_build_object('id', o.id, 'do', 'less', 'what', 'Late by a day', 'amount', '100', 'tell', 'off'));
  insert into zil.order_claims (number, order_id, customer_id, kind, note, status, refund_cents) select 'P-owed', o.id, o.customer_id, 'misprint', 'Ink on the sleeve of two bags.', 'refund_pending', 4000;
  perform pg_temp.back(7500, 'int_owed_1');
  perform test.ok('the refund of a problem report closes the report, not the price refund', (select status = 'resolved' from zil.order_claims where number = 'P-owed') and pg_temp.refunds(o.id) = 'Refund $113.00 on order ' || o.number || ': its price went down');
  perform test.throws('an order keeps a price', format('select app.door(%L, ''aal2'', ''staff_do'', ''order_charge'', %L)', sal, jsonb_build_object('id', o.id, 'do', 'less', 'what', 'Everything', 'amount', '9000')), 'cancel the order');
  update zil.settings set value = value || '{"in_production_pct": 50}' where key = 'refunds';
  -- cancelled in production: the waiting difference whole, half of the rest, one To do
  update zil.orders set status = 'in_production' where id = o.id;
  select * into o from zil.orders where id = o.id;
  update zil.orders set status = 'cancelled' where id = o.id;
  perform test.ok('a cancelled order has one refund with both parts', pg_temp.refunds(o.id) is null and (select title from app.todo where source = 'order_refund:' || o.id and done_at is null)
    = 'Refund ' || app.money(11300 + round((o.paid_cents - o.refunded_cents - 11300) * 0.5)::bigint) || ' on cancelled order ' || o.number);
  perform test.throws('a closed order keeps its price', format('select app.door(%L, ''aal2'', ''staff_do'', ''order_charge'', %L)', sal, jsonb_build_object('id', o.id, 'do', 'add', 'what', 'More', 'amount', '5')), 'closed');
  perform test.throws('approving its quote says the order was cancelled', format('select app.quote_approve(%L, %L)', tok, jsonb_build_object('shipping_address', v_addr)), 'was cancelled');
  perform test.ok('and the customer can ask for it again', (app.quote_ask_again(tok) ->> 'ok')::boolean);
  perform app.door(sal, 'aal2', 'staff_do', 'quote_send', jsonb_build_object('id', qid));
  perform test.ok('sent again, it makes a new order', (app.quote_approve(tok, jsonb_build_object('shipping_address', v_addr)) ->> 'id')::uuid <> o.id);

  -- ---- a part paid order that a lower price settles -------------------------------------------------------------------------
  select x.* into o2 from zil.orders x join zil.quotes y on y.order_id = x.id where y.id = qid;
  perform app.door(fin, 'aal2', 'staff_do', 'order_payment', jsonb_build_object('id', o2.id, 'do', 'payment', 'amount', to_char(o2.total_cents / 100.0 - 50, 'FM9990.00'), 'reference', 'CAowed5', 'accepted', 'on'));
  perform test.eq('the rest after a part payment is on the list', (pg_temp.owed(v_cust, zt) -> 0 ->> 'owed_cents'), '5000');
  n := (select count(*) from zil.email_jobs where to_address = (select email from zil.customers where id = v_cust));
  update zil.orders set created_at = created_at - interval '5 days', expected_from = current_date, expected_to = current_date + 2 where id = o2.id;
  perform app.door(sal, 'aal2', 'staff_do', 'order_charge', jsonb_build_object('id', o2.id, 'do', 'less', 'what', 'Shorter print run', 'amount', '60', 'tell', 'off'));
  select * into o2 from zil.orders where id = o2.id;
  perform test.ok('it is paid, the rest waits as a refund, and no email went to the customer', o2.status = 'paid' and pg_temp.refunds(o2.id) like 'Refund $17.80%' and (select count(*) from zil.email_jobs where to_address = (select email from zil.customers where id = v_cust)) = n);
  perform test.ok('the delivery days moved by the days it waited', o2.expected_from >= current_date + 4 and o2.expected_to >= current_date + 6);
  update zil.orders set expected_from = current_date - 9, expected_to = current_date - 5 where id = o2.id returning * into o2;
  perform test.ok('no email names a delivery day that is past', app.order_email_vars(o2) ->> 'expected_to' is null and app.order_email_vars(o2) ->> 'expected_from' is null);

  -- ---- who sees what, and the rows of before --------------------------------------------------------------------------------
  insert into zil.tenants (slug, name, contact_email, is_zillions, is_active) values ('owed-shop', 'Owed Shop', 'owed-shop@example.test', false, true) returning id into st;
  insert into zil.orders (number, token, tenant_id, customer_id, customer_name, shipping_address, province, subtotal_cents, shipping_cents, tax_cents, total_cents, status, paid_at, paid_cents)
  values ('Z-OWED1', encode(public.gen_random_bytes(24), 'hex'), st, v_cust, 'Oona Example', v_addr, 'ON', 10000, 0, 1300, 11300, 'new', null, 5000) returning * into o;
  perform test.ok('a debt in a store shows in that store only', jsonb_array_length(pg_temp.owed(v_cust, st)) = 1 and not exists (select 1 from jsonb_array_elements(pg_temp.owed(v_cust, zt)) x where x ->> 'number' = 'Z-OWED1'));
  perform test.ok('and so do its orders', jsonb_array_length(app.customer_orders(v_cust, null, st)) = 1 and not exists (select 1 from jsonb_array_elements(app.customer_orders(v_cust, null, zt)) x where x ->> 'number' = 'Z-OWED1'));
  perform test.eq('another customer sees nothing', pg_temp.owed(gen_random_uuid(), st), '[]'::jsonb);
  perform test.throws('the price of a store''s order is changed on its quote', format('select app.door(%L, ''aal2'', ''staff_do'', ''order_charge'', %L)', adm, jsonb_build_object('id', o.id, 'do', 'add', 'what', 'Extra', 'amount', '5')), 'store sold this order');
  update zil.orders set status = 'paid', paid_at = now() where id = o.id returning * into o;
  perform test.ok('an old paid order that was short is not suddenly a debt', app.order_due(o) = 0 and pg_temp.owed(v_cust, st) = '[]'::jsonb and app.order_owed(o) = 6300);
  update zil.orders set status = 'paid', paid_cents = 20000 where id = o.id returning * into o;
  perform test.eq('nor an old overpaid order suddenly a refund', app.order_credit(o), 0::bigint);
  insert into zil.orders (number, token, tenant_id, customer_id, customer_name, shipping_address, province, subtotal_cents, shipping_cents, tax_cents, total_cents)
  values ('Z-OWED2', encode(public.gen_random_bytes(24), 'hex'), zt, v_cust, 'Oona Example', v_addr, 'ON', 10000, 0, 1300, 11300) returning * into o;
  perform test.ok('an order that waits for its payment is on the list, once and in full', (select count(*) = 1 and bool_and(x ->> 'owed_cents' = '11300') from jsonb_array_elements(pg_temp.owed(v_cust, zt)) x where x ->> 'number' = 'Z-OWED2'));
  perform app.order_etransfer_tell(o.id);

  -- a partner earns on what was added once it is paid
  insert into zil.partners (code, name, email, commission_pct, status, portal_sha256) values ('owedclub', 'Owed Club', 'owedclub@example.test', 10, 'active', md5('owedclub') || md5('owed')) returning id into q2;
  update zil.orders set partner_id = q2 where id = o.id;
  perform pg_temp.pay(o.id, 11300, 'int_owed_p');
  perform app.door(sal, 'aal2', 'staff_do', 'order_charge', jsonb_build_object('id', o.id, 'do', 'add', 'what', 'Gift boxes', 'amount', '50', 'tell', 'off'));
  perform test.eq('not before the money is in', (select amount_cents from zil.partner_commissions where order_id = o.id), 1000::bigint);
  perform pg_temp.pay(o.id, 5650, 'int_owed_p2');
  perform test.eq('the partner earns on the added charge', (select amount_cents from zil.partner_commissions where order_id = o.id), 1500::bigint);

  perform app.ledger_sweep(100000);
  perform test.eq('the books take every payment and refund, balanced', (select count(*) from zil.payments y where not exists (select 1 from zil.journal k where k.source_key in ('pay:' || y.id, 'refund:' || y.id))), 0::bigint);
  perform test.eq('the fee check finds nothing wrong with a changed price', (select count(*) from jsonb_array_elements(app.fee_audit(current_date) -> 'problems') x where x ->> 'ref' in (select o3.number from zil.orders o3 join zil.order_charges c on c.order_id = o3.id)), 0::bigint);
end $$;

-- the findings of the review, and the store an order, an update and a widget belong to
create function pg_temp.mk(p_n text, p_customer uuid, p_tenant uuid, p_product text, p_sub bigint, p_partner uuid default null, p_age interval default '0') returns zil.orders language plpgsql as $$
declare o zil.orders;
begin
  insert into zil.orders (number, token, tenant_id, customer_id, customer_name, shipping_address, province, subtotal_cents, shipping_cents, tax_cents, total_cents, partner_id, created_at)
  values (p_n, encode(public.gen_random_bytes(24), 'hex'), p_tenant, p_customer, 'Rita Example', '{"line1": "100 Example St", "city": "Toronto", "province": "ON", "postal_code": "M5V 2T6"}', 'ON', p_sub, 0, round(p_sub * 0.13), p_sub + round(p_sub * 0.13), p_partner, now() - p_age) returning * into o;
  insert into zil.order_items (order_id, product_name, color, sizes, quantity, print_method, locations, specs, garment_unit_cents, decoration_unit_cents, setup_cents, unit_cents, line_total_cents)
  values (o.id, p_product, 'Black', '{"M": 10}', 10, 'dtf', array['front'], '{}', 0, p_sub / 10, 0, p_sub / 10, p_sub);
  return o;
end $$;
do $$
declare
  sal uuid := test.mk_staff('Sana', 'sales'); fin uuid := test.mk_staff('Finn', 'finance'); zt uuid := (select id from zil.tenants where is_zillions); st uuid := (select id from zil.tenants where slug = 'owed-shop');
  pa uuid; c uuid := app.customer_upsert('rita@example.test', 'Rita Example', null); o zil.orders; o2 zil.orders; n bigint; q zil.quotes; l uuid; j jsonb; v_lines jsonb;
begin
  insert into zil.partners (code, name, email, commission_pct, status, portal_sha256) values ('cutclub', 'Cut Club', 'cutclub@example.test', 10, 'active', md5('cutclub') || md5('cut')) returning id into pa;
  -- 1,000 plus tax, 1,080 came in, 600 comes off: the partner earns 10 percent of 400
  o := pg_temp.mk('Z-9101', c, zt, 'Tee', 100000, pa);
  perform app.door(fin, 'aal2', 'staff_do', 'order_payment', jsonb_build_object('id', o.id, 'do', 'payment', 'amount', '1080', 'reference', 'CAcut1', 'accepted', 'on'));
  perform app.door(sal, 'aal2', 'staff_do', 'order_charge', jsonb_build_object('id', o.id, 'do', 'less', 'what', 'Fewer shirts', 'amount', '600', 'tell', 'off'));
  perform app.door(fin, 'aal2', 'staff_do', 'order_payment', jsonb_build_object('id', o.id, 'do', 'refund', 'amount', '628', 'reference', 'CAcut2'));
  perform test.eq('a price cut comes off a commission once, also on a part paid order', (select amount_cents from zil.partner_commissions where order_id = o.id), 4000::bigint);

  -- the partner was paid: a charge added later gets a commission of its own, and money that only came back does not
  o := pg_temp.mk('Z-9102', c, zt, 'Hoodie', 100000, pa);
  perform pg_temp.pay(o.id, 113000, 'int_cut_1');
  update zil.partner_commissions set status = 'paid', paid_at = now() where order_id = o.id;
  perform app.door(sal, 'aal2', 'staff_do', 'order_charge', jsonb_build_object('id', o.id, 'do', 'add', 'what', 'Back print', 'amount', '500', 'tell', 'off'));
  perform pg_temp.pay(o.id, 56500, 'int_cut_2');
  perform test.eq('a charge after the partner was paid is a new commission', (select string_agg(status || ' ' || amount_cents, ', ' order by amount_cents desc) from zil.partner_commissions where order_id = o.id), 'paid 10000, pending 5000');
  perform test.eq('and still one order in the partner''s count', (app.partner_json((select x from zil.partners x where x.id = pa)) ->> 'orders')::bigint, 2::bigint);
  o := pg_temp.mk('Z-9103', c, zt, 'Cap', 100000, pa);
  perform pg_temp.pay(o.id, 113000, 'int_cut_3');
  update zil.partner_commissions set status = 'paid', paid_at = now() where order_id = o.id;
  perform app.door(sal, 'aal2', 'staff_do', 'order_charge', jsonb_build_object('id', o.id, 'do', 'less', 'what', 'Late', 'amount', '100', 'tell', 'off'));
  perform pg_temp.back(11300, 'int_cut_3');
  perform app.door(sal, 'aal2', 'staff_do', 'order_charge', jsonb_build_object('id', o.id, 'do', 'add', 'what', 'Not late after all', 'amount', '100', 'tell', 'off'));
  perform pg_temp.pay(o.id, 11300, 'int_cut_4');
  perform test.eq('the partner is not paid twice for money that went back and came in again', (select count(*) from zil.partner_commissions where order_id = o.id), 1::bigint);

  -- after the partner was paid, more and then less again earns nothing more, however often
  o := pg_temp.mk('Z-9110', c, zt, 'Apron', 100000, pa);
  perform pg_temp.pay(o.id, 113000, 'int_rest_1');
  update zil.partner_commissions set status = 'paid', paid_at = now() where order_id = o.id;
  for i in 1..3 loop
    perform app.door(sal, 'aal2', 'staff_do', 'order_charge', jsonb_build_object('id', o.id, 'do', 'add', 'what', 'More', 'amount', '500', 'tell', 'off'));
    perform pg_temp.pay(o.id, 56500, 'int_rest_1' || i);
    perform app.door(sal, 'aal2', 'staff_do', 'order_charge', jsonb_build_object('id', o.id, 'do', 'less', 'what', 'Fewer', 'amount', '500', 'tell', 'off'));
    perform pg_temp.back(56500, 'int_rest_1' || i);
  end loop;
  perform test.eq('a charge that was given back leaves no second commission', (select string_agg(status || ' ' || amount_cents, ', ' order by amount_cents desc) from zil.partner_commissions where order_id = o.id), 'paid 10000, pending 0');
  -- 600 off and refunded, the partner paid 40 on 400, then 500 more: 90 in all
  o := pg_temp.mk('Z-9111', c, zt, 'Scarf', 100000, pa);
  perform pg_temp.pay(o.id, 113000, 'int_rest_2');
  perform app.door(sal, 'aal2', 'staff_do', 'order_charge', jsonb_build_object('id', o.id, 'do', 'less', 'what', 'Fewer', 'amount', '600', 'tell', 'off'));
  perform pg_temp.back(67800, 'int_rest_2');
  update zil.partner_commissions set status = 'paid', paid_at = now() where order_id = o.id;
  perform app.door(sal, 'aal2', 'staff_do', 'order_charge', jsonb_build_object('id', o.id, 'do', 'add', 'what', 'More', 'amount', '500', 'tell', 'off'));
  perform pg_temp.pay(o.id, 56500, 'int_rest_3');
  perform test.eq('a charge after a price cut the partner was paid on is a new commission', (select string_agg(status || ' ' || amount_cents, ', ' order by amount_cents desc) from zil.partner_commissions where order_id = o.id), 'pending 5000, paid 4000');

  -- a closed order sends no email about a price
  o := pg_temp.mk('Z-9104', c, zt, 'Mug', 10000);
  perform pg_temp.pay(o.id, 11300, 'int_cut_5');
  perform app.door(sal, 'aal2', 'staff_do', 'order_charge', jsonb_build_object('id', o.id, 'do', 'add', 'what', 'Gift box', 'amount', '5', 'tell', 'off'));
  update zil.orders set status = 'cancelled' where id = o.id;
  perform test.throws('the price of a cancelled order is not emailed', format('select app.door(%L, ''aal2'', ''staff_do'', ''order_charge'', %L)', sal, jsonb_build_object('id', o.id, 'do', 'tell')), 'closed');

  -- the customer said the e-Transfer was sent, then the price went up: Finance reads both amounts
  o := pg_temp.mk('Z-9105', c, zt, 'Flag', 10000);
  perform app.order_etransfer_sent(o.token);
  perform app.door(sal, 'aal2', 'staff_do', 'order_charge', jsonb_build_object('id', o.id, 'do', 'add', 'what', 'A pole', 'amount', '20', 'tell', 'off'));
  perform app.door(sal, 'aal2', 'staff_do', 'order_charge', jsonb_build_object('id', o.id, 'do', 'add', 'what', 'Rush', 'amount', '30', 'tell', 'off'));
  perform test.ok('the To do of an e-Transfer says what is owed after the price changed, once', (select title like '%$113.00%' and detail like 'The price changed since: $169.50 is owed now.%' and detail not like '%$135.60%' from app.todo where source = 'etransfer_in:' || o.id and done_at is null));

  -- an unpaid order that was placed again
  o := pg_temp.mk('Z-9106', c, zt, 'Banner', 10000, null, '3 hours');
  perform test.ok('an unpaid order is on the list', exists (select 1 from jsonb_array_elements(pg_temp.owed(c, zt)) x where x ->> 'number' = 'Z-9106'));
  o2 := pg_temp.mk('Z-9107', c, zt, 'Banner', 10000, null, '2 hours');
  perform test.ok('placed again, only the last one is', (select string_agg(x ->> 'number', ',') from jsonb_array_elements(pg_temp.owed(c, zt)) x where x ->> 'number' in ('Z-9106', 'Z-9107')) = 'Z-9107');
  perform test.eq('the page of the first one still opens', app.customer_orders(c, 'Z-9106', zt) -> 0 ->> 'number', 'Z-9106');
  perform app.orders_unpaid_remind();
  perform test.ok('and only the last one gets a reminder', pg_temp.mails('Z-9106', 'customer_continue_order') = 0 and pg_temp.mails('Z-9107', 'customer_continue_order') = 1);
  update zil.orders set status = 'cancelled' where id = o2.id;
  perform test.ok('the later one cancelled, the first one counts again', not app.order_replaced((select x from zil.orders x where x.id = o.id)));
  perform app.order_etransfer_sent(o.token);
  perform pg_temp.mk('Z-9108', c, zt, 'Banner', 10000);
  perform test.ok('an order whose e-Transfer is on its way is never left out', not app.order_replaced((select x from zil.orders x where x.id = o.id)));

  -- only the same order again: another total, colour, size, print or artwork is another order
  o := pg_temp.mk('Z-9112', c, zt, 'Poster', 10000, null, '3 hours'); o2 := pg_temp.mk('Z-9113', c, zt, 'Poster', 10000, null, '2 hours');
  update zil.order_items set design_key = 'designs/a.png' where order_id in (o.id, o2.id);
  perform test.ok('the same artwork again is the same order', app.order_replaced(o));
  foreach j in array array['{"design_key": "designs/b.png"}', '{"design_key": null}', '{"color": "White"}', '{"sizes": {"L": 10}}', '{"print_method": "embroidery"}', '{"locations": ["back"]}', '{"specs": {"print_size": "large"}}']::jsonb[] loop
    update zil.order_items i set design_key = r.design_key, color = r.color, sizes = r.sizes, print_method = r.print_method, locations = r.locations, specs = r.specs from zil.order_items y, jsonb_populate_record(y, j) r where i.order_id = o2.id and y.id = i.id;
    perform test.ok('not the same order: ' || j::text, not app.order_replaced(o));
    update zil.order_items i set design_key = y.design_key, color = y.color, sizes = y.sizes, print_method = y.print_method, locations = y.locations, specs = y.specs from zil.order_items y where i.order_id = o2.id and y.order_id = o.id;
  end loop;
  update zil.orders set total_cents = total_cents + 1500, shipping_cents = 1500 where id = o2.id;
  perform test.ok('nor with another total', not app.order_replaced(o));
  update zil.orders set total_cents = total_cents - 1500, shipping_cents = 0 where id = o2.id;
  delete from zil.order_items where order_id in (o.id, o2.id);
  perform test.ok('nor when nothing says what is in it', not app.order_replaced(o));

  -- Finance looks for every e-Transfer that was not seen, also when the customer gets no email
  o := pg_temp.mk('Z-9114', c, zt, 'Sticker', 10000); o2 := pg_temp.mk('Z-9115', c, zt, 'Sticker', 10000);
  perform app.order_etransfer_tell(o.id);
  update zil.orders set created_at = now() - interval '3 days' where id = o.id;
  perform test.ok('it counts as placed again', app.order_replaced((select x from zil.orders x where x.id = o.id)));
  o2 := pg_temp.mk('Z-9116', c, zt, 'Magnet', 10000);
  perform app.order_etransfer_tell(o2.id);
  perform app.door(sal, 'aal2', 'staff_do', 'order_charge', jsonb_build_object('id', o2.id, 'do', 'add', 'what', 'Rush', 'amount', '10', 'tell', 'off'));
  update zil.orders set created_at = now() - interval '3 days' where id = o2.id;
  perform app.orders_unpaid_remind();
  perform test.eq('an order placed again and one with an untold price still get their To do', (select string_agg(title, ' | ' order by title) from app.todo where source in ('etransfer_in:' || o.id, 'etransfer_in:' || o2.id) and done_at is null),
    'Look for an e-Transfer of $113.00 for order Z-9114 | Look for an e-Transfer of $124.30 for order Z-9116');
  perform test.eq('and their customer no reminder', pg_temp.mails('Z-9114', 'customer_etransfer_reminder') + pg_temp.mails('Z-9116', 'customer_etransfer_reminder'), 0::bigint);

  -- one person in two stores
  o := pg_temp.mk('Z-9109', c, st, 'Store tee', 20000);
  insert into zil.customer_notice (customer_id, template, title, body, link) values (c, 'customer_order_price_changed', 'Price', 'Store order', '/account/orders/Z-9109'), (c, 'customer_order_price_changed', 'Price', 'Zillions order', '/account/orders/Z-9107'),
    (c, 'customer_order_price_changed', 'News', 'About no order', '/account/rewards');
  perform test.ok('an update about a store''s order shows in that store only', not exists (select 1 from jsonb_array_elements(app.customer_notices(c, 100, zt) -> 'rows') x where x ->> 'body' = 'Store order')
    and (select count(*) from jsonb_array_elements(app.customer_notices(c, 100, st) -> 'rows') x where x ->> 'body' in ('Store order', 'Zillions order', 'About no order')) = 2);
  n := (app.customer_notices(c, 100, st) ->> 'unread')::bigint;
  perform app.customer_notices_read(c, zt);
  perform test.ok('reading them in one store leaves the other store''s unread', (app.customer_notices(c, 100, zt) ->> 'unread') = '0' and not (select read_at is not null from zil.customer_notice where customer_id = c and body = 'Store order') and n > 0);
  update zil.orders set status = 'paid', paid_at = now(), paid_cents = total_cents where id = o.id;
  perform test.ok('the widget of the app shows no store order', not exists (select 1 from jsonb_array_elements(app.glance_facts('customer:' || c) -> 'orders') x where x ->> 'number' = 'Z-9109'));

  -- the quote's items change after the proof was approved
  l := (app.lead_create('{"kind": "quote", "name": "Pru Example", "email": "pru@example.test", "detail": {"product_type": "hoodie", "quantity": 50, "method": "embroidery"}}') ->> 'id')::uuid;
  v_lines := '[{"description": "Tee, front print", "print_method": "dtf", "quantity": 50, "unit_cents": 1000}]';
  j := app.door(sal, 'aal2', 'staff_do', 'quote_save', jsonb_build_object('lead', l, 'lines', v_lines));
  perform app.door(sal, 'aal2', 'staff_do', 'quote_send', jsonb_build_object('id', j ->> 'id'));
  select * into q from zil.quotes where id = (j ->> 'id')::uuid;
  o.id := (app.quote_approve(q.token, '{"shipping_address": {"line1": "100 Example St", "city": "Toronto", "province": "ON", "postal_code": "M5V 2T6"}}') ->> 'id')::uuid;
  insert into zil.order_proofs (order_id, version, document_id, status, decided_at) values (o.id, 1, app.document_add(jsonb_build_object('kind', 'proof', 'subject', 'order:' || o.id, 'party_id', c, 'storage_key', 'proofs/2026/12/' || gen_random_uuid() || '.png', 'sha256', repeat('a', 64), 'bytes', 10, 'content_type', 'image/png', 'filename', 'p.png')), 'approved', now());
  perform app.door(sal, 'aal2', 'staff_do', 'quote_save', jsonb_build_object('id', q.id, 'lines', jsonb_build_array(v_lines -> 0 || '{"unit_cents": 1100, "quantity": 60, "was": 0}'::jsonb), 'tell', 'off'));
  perform test.eq('another price or more pieces leave the approved proof', (select status from zil.order_proofs where order_id = o.id), 'approved');
  perform app.door(sal, 'aal2', 'staff_do', 'quote_save', jsonb_build_object('id', q.id, 'lines', jsonb_build_array(v_lines -> 0 || '{"description": "Tee, front and back print", "was": 0}'::jsonb), 'tell', 'off'));
  perform test.eq('another item asks for a new proof', (select status from zil.order_proofs where order_id = o.id), 'replaced');
end $$;
select test.eq('no browser role reads the charges', (select count(*) from information_schema.role_table_grants where table_schema = 'zil' and table_name = 'order_charges' and grantee in ('anon', 'authenticated', 'PUBLIC')), 0::bigint);
update zil.settings set value = value || '{"discount_max_pct": 30}' where key = 'quote';
