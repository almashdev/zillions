select test.suite('22 investors and the company model');
do $$
declare
  adm uuid := test.mk_staff('Ada Investor', 'admin'); fin uuid := test.mk_staff('Fin Investor', 'finance'); sal uuid := test.mk_staff('Sal Investor', 'sales');
  r jsonb; vid uuid; iid uuid; req uuid; v_tok text := 'investor_sign_token_0123456789abcdef'; v_key text := repeat('d', 64); i zil.investments; v_n integer;
begin
  -- off by default: nothing works and the page shows nothing
  perform test.ok('investors are off by default', not app.investors_on());
  perform test.throws('no investor while the switch is off', format('select app.door(%L, ''aal2'', ''admin_do'', ''investor_save'', %L)', adm,
    jsonb_build_object('name', 'Ivo Invest', 'email', 'ivo@example.test', 'portal_sha256', v_key)), 'Investors are off');
  update zil.settings set value = value || '{"enabled": true}' where key = 'investors';

  perform test.throws('Finance cannot add an investor', format('select app.door(%L, ''aal2'', ''admin_do'', ''investor_save'', %L)', fin,
    jsonb_build_object('name', 'Ivo Invest', 'email', 'ivo@example.test', 'portal_sha256', v_key)), 'administrators');
  r := app.door(adm, 'aal2', 'admin_do', 'investor_save', jsonb_build_object('name', 'Ivo Invest', 'email', 'Ivo@Example.test', 'portal_sha256', app.sha256_hex('ivo-portal-key-0123456789'),
    'portal_token', 'ivo-portal-key-0123456789'));
  vid := (r ->> 'id')::uuid;
  perform test.ok('the welcome email carries the page link', exists (select 1 from zil.email_jobs where template = 'investor_welcome' and vars ->> 'portal_token' = 'ivo-portal-key-0123456789'));
  perform test.ok('only the hash is kept', (select portal_sha256 from zil.investors where id = vid) = app.sha256_hex('ivo-portal-key-0123456789'));
  perform test.throws('one investor per email', format('select app.door(%L, ''aal2'', ''admin_do'', ''investor_save'', %L)', adm,
    jsonb_build_object('name', 'Ivo Again', 'email', 'ivo@example.test', 'portal_sha256', v_key)), 'already on the register');
  perform test.throws('the smallest investment', format('select app.door(%L, ''aal2'', ''admin_do'', ''investment_add'', %L)', adm,
    jsonb_build_object('investor_id', vid, 'amount', '100')), 'smallest investment');
  r := app.door(adm, 'aal2', 'admin_do', 'investment_add', jsonb_build_object('investor_id', vid, 'amount', '20000'));
  iid := (r ->> 'id')::uuid;
  select * into i from zil.investments where id = iid;
  perform test.ok('the terms come from the settings', i.yearly_bps = 1500 and i.lockup_months = 6 and i.payment_day = 15 and i.reinvest_months = 0 and i.status = 'draft');
  perform test.ok('the agreement shows the amount and the rate', (app.investment_agreement_fields(iid) #>> '{fields,amount}') like '%20,000%' and (app.investment_agreement_fields(iid) #>> '{fields,yearly_pct}') = '15%');

  -- the agreement link and the signature
  req := app.sign_request_create(adm, jsonb_build_object('token_sha256', app.sha256_hex(v_tok), 'kind', 'investment_agreement', 'subject', 'investment:' || iid, 'party_id', vid,
    'signer_name', 'Ivo Invest', 'signer_email', 'ivo@example.test', 'content_sha256', repeat('a', 64)));
  perform test.throws('a link of another subject is refused', format('select app.door(%L, ''aal2'', ''admin_do'', ''investment_agreement_link'', %L)', adm,
    jsonb_build_object('id', iid, 'sign_request_id', req, 'token', 'wrong-token')), 'does not belong');
  perform app.door(adm, 'aal2', 'admin_do', 'investment_agreement_link', jsonb_build_object('id', iid, 'sign_request_id', req, 'token', v_tok));
  perform test.eq('sent', (select status from zil.investments where id = iid), 'sent');
  perform test.ok('the investor is emailed the sign link', exists (select 1 from zil.email_jobs where template = 'investor_agreement' and vars ->> 'sign_token' = v_tok));
  update app.sign_request set status = 'signed', closed_at = now() where id = req;
  perform test.eq('signed', (select status from zil.investments where id = iid), 'signed');
  perform test.ok('Finance gets a To-do to record the money', exists (select 1 from app.todo where source = 'investment:' || iid and done_at is null and role = 'finance'));

  -- the money received starts the lockup
  perform test.throws('Sales cannot record the money', format('select app.door(%L, ''aal2'', ''staff_do'', ''investment_received'', %L)', sal,
    jsonb_build_object('id', iid, 'received_on', '2026-01-01', 'reference', 'WIRE-1')), 'Finance and Admin');
  perform app.door(fin, 'aal2', 'staff_do', 'investment_received', jsonb_build_object('id', iid, 'received_on', '2026-01-10', 'reference', 'WIRE-1'));
  select * into i from zil.investments where id = iid;
  perform test.ok('active, lockup to July 10', i.status = 'active' and i.lockup_end = '2026-07-10' and not exists (select 1 from app.todo where source = 'investment:' || iid and done_at is null));

  -- Returns: July is a part month (22 of 31 days), August a full month: 2,000,000 x 1500 / 120000 = 25,000 cents
  v_n := app.investor_accrue('2026-08-01');
  perform test.eq('two Return months', v_n, 2);
  perform test.eq('July pro-rated', (select return_cents from zil.investor_returns where investment_id = iid and month = '2026-07-01'), round(2000000::numeric * 1500 * 22 / (120000 * 31.0))::bigint);
  perform test.eq('August in full', (select return_cents from zil.investor_returns where investment_id = iid and month = '2026-08-01'), 25000::bigint);
  perform test.eq('paid on the 15th of the next month', (select payment_date from zil.investor_returns where investment_id = iid and month = '2026-08-01'), '2026-09-15'::date);
  perform test.eq('running again adds nothing', app.investor_accrue('2026-08-01'), 0);
  perform test.throws('a payment needs its reference', format('select app.door(%L, ''aal2'', ''staff_do'', ''investor_return_pay'', %L)', fin,
    jsonb_build_object('investment_id', iid, 'month', '2026-08-01', 'reference', '')), 'reference');
  perform app.door(fin, 'aal2', 'staff_do', 'investor_return_pay', jsonb_build_object('investment_id', iid, 'month', '2026-08-01', 'reference', 'ETR-88'));
  perform test.ok('paid once', (select paid_at is not null from zil.investor_returns where investment_id = iid and month = '2026-08-01'));
  perform test.throws('not paid twice', format('select app.door(%L, ''aal2'', ''staff_do'', ''investor_return_pay'', %L)', fin,
    jsonb_build_object('investment_id', iid, 'month', '2026-08-01', 'reference', 'ETR-89')), 'not waiting');

  -- a reinvested investment earns on the larger amount
  r := app.door(adm, 'aal2', 'admin_do', 'investment_add', jsonb_build_object('investor_id', vid, 'amount', '10000', 'returns', 'reinvest', 'lockup_months', '0'));
  update zil.investments set status = 'active', invested_on = '2026-03-01', lockup_end = '2026-03-01' where id = (r ->> 'id')::uuid;
  perform app.investor_accrue('2026-04-01');
  perform test.eq('April earns on March plus its Return', (select opening_cents from zil.investor_returns where investment_id = (r ->> 'id')::uuid and month = '2026-04-01'), 1000000 + 12500::bigint);

  -- the investor's page and statement by key, and nothing once the switch is off
  r := app.investor_portal(app.sha256_hex('ivo-portal-key-0123456789'));
  perform test.ok('the page lists both investments', jsonb_array_length(r -> 'investments') = 2 and r -> 'notes' is null);
  perform test.ok('the page carries the live model', jsonb_typeof(r #> '{model,actuals}') = 'array');
  r := app.investor_statement(app.sha256_hex('ivo-portal-key-0123456789'), 2026);
  perform test.ok('the statement totals the year', exists (select 1 from jsonb_array_elements(r -> 'investments') x where x ->> 'number' = i.number and (x ->> 'paid_cents')::bigint = 25000));
  perform test.ok('a wrong key shows nothing', app.investor_portal(repeat('0', 64)) is null);

  -- the company model
  perform test.throws('Sales cannot read the model', format('select app.door(%L, ''aal2'', ''staff_read'', ''finance_model'', ''{}'')', sal), 'Finance and Admin');
  r := app.door(fin, 'aal2', 'staff_read', 'finance_model', '{}');
  perform test.ok('the model has this month', exists (select 1 from jsonb_array_elements(r -> 'actuals') x where (x ->> 'month')::date = date_trunc('month', now() at time zone 'America/Toronto')::date and not (x ->> 'complete')::boolean));
  perform test.throws('Finance cannot change the assumptions', format('select app.door(%L, ''aal2'', ''admin_do'', ''finance_model_save'', %L)', fin, '{"inputs":{"ordersGrowth":0.1}}'), 'administrators');
  perform app.door(adm, 'aal2', 'admin_do', 'finance_model_save', '{"inputs":{"ordersGrowth":0.1}}');
  perform test.eq('assumptions saved', (app.setting('finance_model') #>> '{inputs,ordersGrowth}'), '0.1');
  perform test.throws('assumptions must be an object', format('select app.door(%L, ''aal2'', ''admin_do'', ''finance_model_save'', %L)', adm, '{"inputs":[1]}'), 'could not be read');

  update zil.settings set value = value || '{"enabled": false}' where key = 'investors';
  perform test.ok('the page closes with the switch', app.investor_portal(app.sha256_hex('ivo-portal-key-0123456789')) is null);
  perform test.eq('the job only stores search traction while off', app.investors_job() ->> 'on', 'false');
  perform test.ok('search traction has this month', exists (select 1 from zil.search_traction where month = date_trunc('month', now() at time zone 'America/Toronto')::date));
end $$;
