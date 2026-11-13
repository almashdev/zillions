select test.suite('09 customers and manual quotes');
do $$
declare r jsonb; adm uuid := test.mk_staff('Ines', 'admin'); sal uuid := test.mk_staff('Saul', 'sales'); qid uuid; n_consent bigint := (select count(*) from app.contact_consent);
begin
  perform test.throws('only an admin imports customers', format('select app.door(%L, ''aal2'', ''admin_do'', ''customers_import'', %L)', sal, '{"rows": [{"email": "a@example.test"}]}'::jsonb), 'administrators');
  perform test.throws('an empty file is refused', format('select app.door(%L, ''aal2'', ''admin_do'', ''customers_import'', %L)', adm, '{"rows": []}'::jsonb), 'no rows');
  r := app.door(adm, 'aal2', 'admin_do', 'customers_import', '{"rows": [{"email": "Imp.One@Example.test", "name": "Imp One", "phone": "(416) 555-0199", "notes": "Trade show 2025"},
    {"email": "imp.two@example.test", "name": "Imp Two"}, {"email": "not-an-email", "name": "Bad Row"}, {"name": "No Email"}]}');
  perform test.eq('new people are made', (r ->> 'created')::int, 2);
  perform test.eq('bad rows are skipped and listed with their row number', r -> 'skipped', '[{"row": 3, "reason": "no valid email address"}, {"row": 4, "reason": "no valid email address"}]'::jsonb);
  perform test.eq('the phone is kept in one form', (select phone from zil.customers where email = 'imp.one@example.test'), '+14165550199');
  perform test.ok('who imported and when is kept', (select imported_at is not null and imported_by = adm from zil.customers where email = 'imp.one@example.test'));
  perform test.eq('imported people are not marketing consent', (select count(*) from app.contact_consent), n_consent);
  r := app.door(adm, 'aal2', 'admin_do', 'customers_import', '{"rows": [{"email": "imp.one@example.test", "name": "", "notes": "Other note"}, {"email": "imp.three@example.test"}]}');
  perform test.eq('a known email is an update', (r ->> 'updated')::int, 1);
  perform test.eq('an update keeps the name and the first note', (select name || '|' || notes from zil.customers where email = 'imp.one@example.test'), 'Imp One|Trade show 2025');
  r := app.door(sal, 'aal2', 'staff_read', 'customers', '{"q": "imp"}');
  perform test.eq('staff search the customers by name or email', jsonb_array_length(r -> 'rows'), 3);
  perform test.eq('and by phone digits', jsonb_array_length(app.door(sal, 'aal2', 'staff_read', 'customers', '{"q": "555-0199"}') -> 'rows'), 1);
  perform test.eq('a wildcard typed in the search is plain text', jsonb_array_length(app.door(sal, 'aal2', 'staff_read', 'customers', '{"q": "%"}') -> 'rows'), 0);
  perform test.ok('the list carries the order count', (r -> 'rows' -> 0) ? 'orders');

  -- a quote for someone who is not a lead yet
  perform test.throws('a quote without a lead needs an email', format('select app.door(%L, ''aal2'', ''staff_do'', ''quote_save'', %L)', sal, '{"name": "Walk In", "lines": [{"description": "Tote bag", "print_method": "dtf", "quantity": 10, "unit_cents": 900}]}'::jsonb), 'email address');
  r := app.door(sal, 'aal2', 'staff_do', 'quote_save', '{"name": "Walk In", "email": "Walk.In@Example.test", "phone": "647 555 0177", "lines": [{"description": "Tote bag", "print_method": "dtf", "quantity": 10, "unit_cents": 900}]}');
  qid := (r ->> 'id')::uuid;
  perform test.ok('the quote is made', qid is not null);
  perform test.eq('with a lead owned by the staff member', (select l.owner_id from zil.quotes q join app.lead l on l.id = q.lead_id where q.id = qid), sal);
  perform test.eq('marked as started by staff', (select l.source || '/' || l.status from zil.quotes q join app.lead l on l.id = q.lead_id where q.id = qid), 'staff/contacted');
  perform test.eq('no new-lead email goes to the team for it', (select count(*) from zil.email_jobs where template = 'staff_quote_request_new' and vars::text like '%Walk In%'), 0::bigint);
  perform app.door(sal, 'aal2', 'staff_do', 'quote_send', jsonb_build_object('id', qid));
  perform test.eq('it is sent to the address typed', (select count(*) from zil.email_jobs where template = 'customer_quote_ready' and to_address = 'walk.in@example.test'), 1::bigint);
end $$;
