-- 0174 a typed discount above 30 percent of a quote or an order needs an Admin (REQ-112)
select test.suite('99 price guard');
do $$
declare
  sal uuid := test.mk_staff('Gus', 'sales'); adm uuid := test.mk_staff('Gina', 'admin'); l uuid; qid uuid; tok text; o zil.orders; v_save text; n bigint;
  v_lines jsonb := '[{"description": "Tote bag, one colour", "print_method": "screen_print", "quantity": 100, "unit_cents": 1000}]';
begin
  l := (app.lead_create('{"kind": "quote", "name": "Gale Example", "email": "gale@example.test", "detail": {"product_type": "tote", "quantity": 100, "method": "screen_print"}}') ->> 'id')::uuid;
  v_save := 'select app.door(%L, ''aal2'', ''staff_do'', ''quote_save'', %L)';
  perform test.throws('800 typed for 80 on a new quote: Sales cannot', format(v_save, sal, jsonb_build_object('lead', l, 'lines', v_lines, 'discount_cents', 80000)), 'an Admin gives it');
  qid := (app.door(sal, 'aal2', 'staff_do', 'quote_save', jsonb_build_object('lead', l, 'lines', v_lines, 'discount_cents', 30000)) ->> 'id')::uuid;
  perform test.eq('30 percent is still theirs', (select discount_cents from zil.quotes where id = qid)::bigint, 30000::bigint);
  perform test.throws('one cent more is not', format(v_save, sal, jsonb_build_object('id', qid, 'lines', v_lines, 'discount_cents', 30001)), 'an Admin gives it');
  perform test.throws('nor is a smaller quote under the same discount', format(v_save, sal, jsonb_build_object('id', qid, 'lines', jsonb_set(v_lines, '{0,quantity}', '50'), 'discount_cents', 30000)), 'an Admin gives it');
  perform test.throws('above the whole quote is refused for an Admin too', format(v_save, adm, jsonb_build_object('id', qid, 'lines', v_lines, 'discount_cents', 100001)), 'more than the quote');
  perform app.door(adm, 'aal2', 'staff_do', 'quote_save', jsonb_build_object('id', qid, 'lines', v_lines, 'discount_cents', 40000));
  perform app.door(sal, 'aal2', 'staff_do', 'quote_save', jsonb_build_object('id', qid, 'lines', v_lines, 'discount_cents', 40000, 'note', 'With the logo you sent.'));
  perform test.eq('a discount an Admin gave stays when Sales save the quote', (select discount_cents from zil.quotes where id = qid)::bigint, 40000::bigint);
  perform app.door(sal, 'aal2', 'staff_do', 'quote_save', jsonb_build_object('id', qid, 'lines', v_lines, 'discount_cents', 10000));
  perform app.door(sal, 'aal2', 'staff_do', 'quote_send', jsonb_build_object('id', qid));
  n := (select count(*) from zil.email_jobs);
  perform test.throws('the same on a quote that is out', format(v_save, sal, jsonb_build_object('id', qid, 'lines', v_lines, 'discount_cents', 80000)), 'an Admin gives it');
  perform test.eq('and the customer hears nothing', (select count(*) from zil.email_jobs), n);
  perform test.throws('0.10 typed for 10 on a line of a sent quote', format(v_save, sal, jsonb_build_object('id', qid, 'lines', jsonb_set(v_lines, '{0,unit_cents}', '10'), 'discount_cents', 0)), 'an Admin gives it');
  perform test.throws('a cut on the line and the discount count together', format(v_save, sal, jsonb_build_object('id', qid, 'lines', jsonb_set(v_lines, '{0,unit_cents}', '750'), 'discount_cents', 10000)), 'an Admin gives it');
  -- two lines of one name: nothing of theirs changed
  perform app.door(adm, 'aal2', 'staff_do', 'quote_save', jsonb_build_object('id', qid, 'lines', v_lines || jsonb_set(v_lines, '{0,unit_cents}', '300'), 'discount_cents', 0));
  perform app.door(sal, 'aal2', 'staff_do', 'quote_save', jsonb_build_object('id', qid, 'lines', v_lines || jsonb_set(v_lines, '{0,unit_cents}', '300'), 'discount_cents', 0, 'note', 'Two bags'));
  perform test.throws('one of two lines of the same name typed too low', format(v_save, sal, jsonb_build_object('id', qid, 'lines', jsonb_set(v_lines, '{0,unit_cents}', '10') || jsonb_set(v_lines, '{0,unit_cents}', '300'), 'discount_cents', 0)), 'an Admin gives it');
  perform app.door(sal, 'aal2', 'staff_do', 'quote_save', jsonb_build_object('id', qid, 'lines', v_lines, 'discount_cents', 10000));

  select token into tok from zil.quotes where id = qid;
  perform app.quote_approve(tok, '{"shipping_address": {"line1": "100 Example St", "city": "Toronto", "province": "ON", "postal_code": "M5V 2T6"}}');
  select x.* into o from zil.orders x join zil.quotes q on q.order_id = x.id where q.id = qid;
  perform test.throws('an order: 500 typed for 50', format('select app.door(%L, ''aal2'', ''staff_do'', ''order_charge'', %L)', sal, jsonb_build_object('id', o.id, 'do', 'less', 'what', 'Late by a day', 'amount', '500')), 'an Admin gives it');
  perform app.door(sal, 'aal2', 'staff_do', 'order_charge', jsonb_build_object('id', o.id, 'do', 'less', 'what', 'Late by a day', 'amount', '150', 'tell', 'off'));
  perform test.throws('the discount of the quote and the one before count too', format('select app.door(%L, ''aal2'', ''staff_do'', ''order_charge'', %L)', sal, jsonb_build_object('id', o.id, 'do', 'less', 'what', 'A dirty print', 'amount', '60')), 'an Admin gives it');
  perform app.door(adm, 'aal2', 'staff_do', 'order_charge', jsonb_build_object('id', o.id, 'do', 'less', 'what', 'A dirty print', 'amount', '60', 'tell', 'off'));
  perform test.eq('an Admin gives more', (select count(*) from zil.order_charges where order_id = o.id and amount_cents < 0), 2::bigint);
  perform app.door(adm, 'aal2', 'admin_do', 'setting_set', jsonb_build_object('key', 'quote', 'value', app.setting('quote') || '{"discount_max_pct": 50}'));
  perform app.door(sal, 'aal2', 'staff_do', 'order_charge', jsonb_build_object('id', o.id, 'do', 'less', 'what', 'Short by three bags', 'amount', '60', 'tell', 'off'));
  perform test.eq('the percent is a setting', (select count(*) from zil.order_charges where order_id = o.id and amount_cents < 0), 3::bigint);
  perform app.door(sal, 'aal2', 'staff_do', 'order_charge', jsonb_build_object('id', o.id, 'do', 'add', 'what', 'More bags', 'amount', '1000', 'tell', 'off'));
  perform app.door(sal, 'aal2', 'staff_do', 'order_charge', jsonb_build_object('id', o.id, 'do', 'less', 'what', 'Bags with a fault', 'amount', '500', 'tell', 'off'));
  perform test.throws('taking the charge back does not leave the large discount', format('select app.door(%L, ''aal2'', ''staff_do'', ''order_charge'', %L)', sal,
    jsonb_build_object('id', o.id, 'do', 'remove', 'charge', (select id from zil.order_charges where order_id = o.id and description = 'More bags'))), 'an Admin gives it');
  perform app.door(adm, 'aal2', 'admin_do', 'setting_set', jsonb_build_object('key', 'quote', 'value', app.setting('quote') || '{"discount_max_pct": 30}'));
  perform test.ok('the check is not open to a browser', not has_function_privilege('anon', 'app.discount_check(bigint, bigint, uuid)', 'execute') and not has_function_privilege('authenticated', 'app.discount_check(bigint, bigint, uuid)', 'execute'));
end $$;
