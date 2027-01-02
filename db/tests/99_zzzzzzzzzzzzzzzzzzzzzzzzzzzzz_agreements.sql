-- The text of an agreement is edited by an Admin; a change of terms or fees is told before it counts (0234).
select test.suite('99 agreements and fees');
select test.mk_staff('adm234', 'admin') as adm, test.mk_staff('pro234', 'production') as pro, test.mk_staff('fin234', 'finance') as fin, test.mk_staff('sal234', 'sales') as sal \gset
create function pg_temp.door(p_staff uuid, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(p_staff, 'aal2', p_call, p_name, p) $$;
-- the shops of other tests stay out of the counts
update zil.print_shops set status = 'ended' where status in ('approved', 'active', 'paused');
insert into zil.customers (email, name) values ('own234@example.test', 'Olive Owner') returning id as cust \gset
insert into zil.print_shops (slug, name, contact_name, email, status, capabilities, address, province, agreement_signed_at) values ('sign234', 'Sign Press', 'Olive Owner', 'own234@example.test', 'active', '{dtg}', '{"line1":"1 Test St","city":"Ottawa"}', 'ON', now() - interval '90 days') returning id as shop \gset
insert into zil.print_shop_members (shop_id, email, role) values (:'shop', 'own234@example.test', 'owner') on conflict do nothing;
insert into zil.print_shops (slug, name, email, status) values ('new234', 'New Press', 'new234@example.test', 'approved') returning id as fresh \gset
create function pg_temp.req(p_shop uuid, p_token text, p_days text) returns uuid language sql as $$
  select app.sign_request_create(null, jsonb_build_object('kind', 'print_shop_agreement', 'subject', 'print_shop:' || p_shop, 'party_id', p_shop, 'signer_name', 'Olive Owner', 'signer_email', 'own234@example.test', 'token_sha256', app.sha256_hex(p_token), 'content_sha256', repeat('a', 64), 'fields', jsonb_build_object('payout_hold_days', p_days))) $$;
select pg_temp.req(:'shop', 'one', '7') as q1 \gset
update app.sign_request set status = 'signed', closed_at = now() - interval '90 days' where id = :'q1';
update zil.print_shops set agreement_signed_at = now() - interval '90 days' where id = :'shop';
create function pg_temp.mails(p_template text, p_to text default 'own234@example.test') returns bigint language sql as $$ select count(*) from zil.email_jobs where template = p_template and to_address = p_to $$;

-- ---------------------------------------------------------------- the draft
select body as old_body, version as old_version from app.agreement_version where kind = 'print_shop_agreement' order by version desc limit 1 \gset
select test.throws('only an Admin sees the texts', format('select pg_temp.door(%L, ''admin_read'', ''agreements'')', :'pro'), 'administrators');
select test.throws('and only an Admin changes one', format('select pg_temp.door(%L, ''admin_do'', ''agreement_act'', ''{"kind":"print_shop_agreement","do":"publish"}'')', :'fin'), 'administrators');
select test.eq('each agreement in use is on the page', (select string_agg(x ->> 'kind', ' ') from jsonb_array_elements(pg_temp.door(:'adm', 'admin_read', 'agreements')) x), 'print_shop_agreement artwork_approval investment_agreement');
select test.eq('every published text has the fields its list names', (select count(*) from app.agreement_version v where app.agreement_fields_wrong(v.kind, v.body) is not null), 0::bigint);
select test.throws('nothing to publish yet', format('select pg_temp.door(%L, ''admin_do'', ''agreement_act'', ''{"kind":"print_shop_agreement","do":"publish"}'')', :'adm'), 'no draft');
create function pg_temp.save(p_adm uuid, p_body text, p_more jsonb default '{}') returns text language sql as $$
  select pg_temp.door(p_adm, 'admin_do', 'agreement_act', jsonb_build_object('kind', 'print_shop_agreement', 'do', 'save', 'title', 'Print shop partner agreement', 'body', p_body, 'summary', 'Ending now takes 30 days of notice.') || p_more) ->> 'message' $$;
create function pg_temp.seal(p_adm uuid) returns text language sql as $$ select pg_temp.door(p_adm, 'admin_read', 'agreement', '{"kind":"print_shop_agreement"}') #>> '{draft,seal}' $$;
create function pg_temp.publish(p_adm uuid, p_seal text) returns jsonb language sql as $$ select pg_temp.door(p_adm, 'admin_do', 'agreement_act', jsonb_build_object('kind', 'print_shop_agreement', 'do', 'publish', 'seal', p_seal)) $$;
select test.eq('a field that is gone is named', pg_temp.save(:'adm', replace(:'old_body', '{{rates}}', 'its rates')), 'Saved as a draft. Before you publish: Put this back in the text: {{rates}} (Its rates).');
select test.throws('and it cannot go out like that', format('select pg_temp.publish(%L, pg_temp.seal(%L))', :'adm', :'adm'), 'Put this back');
select test.eq('a field nobody knows is named', pg_temp.save(:'adm', :'old_body' || '{{shop_phone}}'), 'Saved as a draft. Before you publish: This is no field of this agreement: {{shop_phone}}.');
select test.ok('a field that is not closed is named', pg_temp.save(:'adm', :'old_body' || ' {{rates}') like '%A field is not closed%');
select pg_temp.save(:'adm', :'old_body') is not null;
select test.throws('the same text is no new version', format('select pg_temp.publish(%L, pg_temp.seal(%L))', :'adm', :'adm'), 'same as the published');
select replace(:'old_body', '14 days'' written notice', '30 days'' written notice') || E'\n\n  Two  spaces stay, and "quotes" too.\n' as new_body \gset
select pg_temp.save(:'adm', replace(:'new_body', E'\n', E'\r\n')) is not null;
select test.eq('the text is kept as typed', (select body from app.agreement_draft where kind = 'print_shop_agreement'), :'new_body');
select pg_temp.seal(:'adm') as seen \gset
select pg_temp.save(:'adm', :'new_body', jsonb_build_object('sign_by', app.today() + 3)) is not null;
select test.throws('a draft that changed after it was read is not published', format('select pg_temp.publish(%L, %L)', :'adm', :'seen'), 'changed after');
select test.throws('shops get their days of notice', format('select pg_temp.publish(%L, pg_temp.seal(%L))', :'adm', :'adm'), 'at least 14 days');
select pg_temp.save(:'adm', :'new_body', jsonb_build_object('sign_by', app.today() + 20, 'summary', 'Short')) is not null;
select test.throws('each shop reads what changed', format('select pg_temp.publish(%L, pg_temp.seal(%L))', :'adm', :'adm'), 'Say what changed');
select pg_temp.save(:'adm', :'new_body', jsonb_build_object('sign_by', app.today() + 20)) is not null;
select pg_temp.req(:'shop', 'two', '7') as q_old \gset

-- ---------------------------------------------------------------- published
select pg_temp.publish(:'adm', pg_temp.seal(:'adm')) as pub \gset
select test.eq('one shop signed before, so one is asked', concat_ws(' ', :'pub'::jsonb ->> 'shops', (:'pub'::jsonb ->> 'version')::int - :old_version, pg_temp.mails('shop_agreement_new'), pg_temp.mails('shop_agreement_new', 'new234@example.test')), '1 1 1 0');
select test.throws('pressed again there is nothing to publish', format('select pg_temp.publish(%L, %L)', :'adm', 'x'), 'no draft');
select test.eq('the old version did not change', (select body from app.agreement_version where kind = 'print_shop_agreement' and version = :old_version), :'old_body');
select test.eq('what the shop signed stays the old version', (app.shop_agreement_state(:'shop') #>> '{signed,version}')::int, :old_version);
select test.eq('an open link to the old text is closed', (select status from app.sign_request where id = :'q_old'), 'void');
select test.eq('the shop reads what waits and when', (select concat_ws('|', x ->> 'why', x ->> 'sign_by', x ->> 'late') from (select app.shop_home(:'cust') #> '{agreement,waiting}' as x) y), 'Ending now takes 30 days of notice.|' || (app.today() + 20) || '|false');
select test.eq('it stays active and takes jobs', (select status from zil.print_shops where id = :'shop'), 'active');
select app.shop_resign_tick(app.today()) is not null;
select test.eq('no reminder on the same day', pg_temp.mails('shop_agreement_new'), 1::bigint);
select app.shop_resign_tick(app.today() + 13) is not null; select app.shop_resign_tick(app.today() + 13) is not null;
select test.eq('one a week before, once', pg_temp.mails('shop_agreement_new'), 2::bigint);
select app.shop_resign_tick(app.today() + 19) is not null; select app.shop_resign_tick(app.today() + 20) is not null;
select test.eq('one the day before, none on the day', pg_temp.mails('shop_agreement_new'), 3::bigint);
select test.eq('no To do before the day is over', (select count(*) from app.todo where source = 'shop_resign:' || :'shop' and done_at is null), 0::bigint);
select app.shop_resign_tick(app.today() + 21) is not null;
-- Production calls and ticks it: it asks again after a week, not the next morning
update app.todo set done_at = (app.today() + 21)::timestamp + interval '12 hours' where source = 'shop_resign:' || :'shop';
select app.shop_resign_tick(app.today() + d) from generate_series(22, 27) d;
select test.eq('ticked: quiet for a week', (select count(*) from app.todo where source = 'shop_resign:' || :'shop'), 1::bigint);
select app.shop_resign_tick(app.today() + d) from generate_series(28, 60) d;
select test.eq('then once more', (select count(*) from app.todo where source = 'shop_resign:' || :'shop'), 2::bigint);
select test.eq('three more after it, then no more', pg_temp.mails('shop_agreement_new'), 6::bigint);
select test.eq('Production calls, once', (select string_agg(role || ': ' || title, ';') from app.todo where source = 'shop_resign:' || :'shop' and done_at is null), 'production: Call Sign Press: the new agreement is not signed');
select test.eq('and it is still active', (select status from zil.print_shops where id = :'shop'), 'active');
select pg_temp.req(:'shop', 'three', '7') as q2 \gset
update app.sign_request set status = 'signed', closed_at = now() where id = :'q2';
select test.eq('it signs: nothing waits, the To do closes', concat_ws('|', app.shop_agreement_state(:'shop') ->> 'waiting', (select count(*) from app.todo where source = 'shop_resign:' || :'shop' and done_at is null), (app.shop_agreement_state(:'shop') #>> '{signed,version}')::int - :old_version), '0|1');
select test.throws('Sales does not open the signed agreement', format('select pg_temp.door(%L, ''staff_read'', ''print_shop_agreement_copy'', %L)', :'sal', jsonb_build_object('id', :'shop')), 'Admin, Production and Finance');
select test.eq('a new shop signs the new text without being asked twice', (select count(*) from zil.shop_resign where shop_id = :'fresh'), 0::bigint);

-- ---------------------------------------------------------------- the platform fee
insert into zil.tenants (slug, name, print_shop_id, platform_fee_pct, is_zillions, contact_email) values ('fee234', 'Sign Store', :'shop', 10, false, 'own234@example.test') returning id as store \gset
update zil.tenants set platform_fee_pct = 9 where not is_zillions and id <> :'store';
create function pg_temp.fee(p_staff uuid, p jsonb) returns jsonb language sql as $$ select pg_temp.door(p_staff, 'admin_do', 'shop_fee_act', p) $$;
select test.throws('the settings page sends you to the plan', format('select pg_temp.door(%L, ''admin_do'', ''setting_set'', %L)', :'adm', jsonb_build_object('key', 'white_label', 'value', app.setting('white_label') || '{"platform_fee_pct": 12}')), 'Agreements and fees');
select test.throws('for the days to a payout too', format('select pg_temp.door(%L, ''admin_do'', ''setting_set'', %L)', :'adm', jsonb_build_object('key', 'fulfilment', 'value', app.setting('fulfilment') || '{"payout_hold_days": 10}')), 'Agreements and fees');
select test.ok('another value of the same group is saved as before', (pg_temp.door(:'adm', 'admin_do', 'setting_set', jsonb_build_object('key', 'white_label', 'value', app.setting('white_label') || '{"domain_grace_days": 7}')) ->> 'ok')::boolean);
-- two orders paid before the change: one with a job already, one that waits
create function pg_temp.sale(p_store uuid, p_number text, p_paid timestamptz) returns uuid language plpgsql as $$
declare v uuid; i uuid;
begin
  insert into zil.orders (number, token, tenant_id, customer_id, customer_name, status, subtotal_cents, shipping_cents, tax_cents, total_cents, paid_cents, shipping_address, province, created_at, paid_at)
  values (p_number, md5(p_number) || md5(p_number), p_store, (select id from zil.customers where email = 'own234@example.test'), 'Olive Owner', 'paid', 10000, 0, 0, 10000, 10000, '{}', 'ON', p_paid, p_paid) returning id into v;
  insert into zil.order_items (order_id, product_id, product_name, color, sizes, quantity, print_method, locations, garment_unit_cents, decoration_unit_cents, unit_cents, line_total_cents)
  values (v, (select id from zil.products order by created_at, id limit 1), 'Tee', 'Black', '{"M":10}', 10, 'dtg', '{front}', 500, 500, 1000, 10000) returning id into i;
  return i;
end $$;
create function pg_temp.cut(p_item uuid) returns bigint language plpgsql as $$ begin perform app.job_route(p_item, (select id from zil.print_shops where slug = 'sign234')); return (select platform_fee_cents from zil.fulfilment_jobs where order_item_id = p_item); end $$;
select pg_temp.sale(:'store', 'FEE-234-1', now() - interval '2 days') as sale1 \gset
select pg_temp.sale(:'store', 'FEE-234-2', now() - interval '1 day') as sale2 \gset
select test.eq('a job pays the fee of its day: 10% of 100', pg_temp.cut(:'sale1'), 1000::bigint);
select test.throws('only an Admin plans a fee', format('select pg_temp.fee(%L, ''{"do":"plan","what":"platform_fee","value":"12"}'')', :'fin'), 'administrators');
select test.throws('a higher fee needs its days of notice', format('select pg_temp.fee(%L, %L)', :'adm', jsonb_build_object('do', 'plan', 'what', 'platform_fee', 'value', '12', 'starts_on', app.today() + 13)), '14 days ahead');
select test.throws('a fee that is no number', format('select pg_temp.fee(%L, ''{"do":"plan","what":"platform_fee","value":"ten"}'')', :'adm'), 'Give a number');
select test.throws('the same fee is no change', format('select pg_temp.fee(%L, ''{"do":"plan","what":"platform_fee","value":"10"}'')', :'adm'), 'already');
select pg_temp.fee(:'adm', '{"do":"plan","what":"platform_fee","value":"12.5","note":"Cards cost us more."}') as plan \gset
select test.ok('planned for the first day allowed, one shop told', :'plan'::jsonb ->> 'message' like '12.5% from %. 1 shop is told by email.');
select test.eq('with the old fee, the new one and the day', (select concat_ws('|', vars ->> 'was', vars ->> 'value', vars ->> 'starts_on', vars ->> 'up') from zil.email_jobs where template = 'shop_fee_change' and to_address = 'own234@example.test'), '10%|12.5%|' || to_char(app.today() + 14, 'FMMonth FMDD, YYYY') || '|true');
select test.throws('one change at a time', format('select pg_temp.fee(%L, ''{"do":"plan","what":"platform_fee","value":"13"}'')', :'adm'), 'planned already');
select app.shop_fee_start(); select app.shop_fee_start();
select test.eq('nothing changes before the day, and nobody is told twice', (select platform_fee_pct from zil.tenants where id = :'store') || ' ' || (app.setting('white_label') ->> 'platform_fee_pct') || ' ' || pg_temp.mails('shop_fee_change'), '10.00 10 1');
select test.eq('the shop sees it in its portal', (select x ->> 'value' from jsonb_array_elements(app.shop_home(:'cust') #> '{fees,changes}') x), '12.5%');
update zil.shop_fee_change set starts_on = app.today() where id = (:'plan'::jsonb ->> 'id')::uuid;
select test.eq('on the day it starts', app.shop_fee_start(), 1);
select test.eq('for the store on the standard fee and for new ones, not for the store with its own', concat_ws(' ', trim_scale((select platform_fee_pct from zil.tenants where id = :'store')), app.setting('white_label') ->> 'platform_fee_pct', (select count(*) from zil.tenants where not is_zillions and id <> :'store' and platform_fee_pct <> 9)), '12.5 12.5 0');
select test.eq('once', app.shop_fee_start(), 0);
select test.eq('routed again after the change: still 10%', pg_temp.cut(:'sale1'), 1000::bigint);
select test.eq('paid before it and routed after it: 10% too', pg_temp.cut(:'sale2'), 1000::bigint);
select pg_temp.sale(:'store', 'FEE-234-3', now() + interval '1 minute') as sale3 \gset
select test.eq('a sale after it: 12.5%', pg_temp.cut(:'sale3'), 1250::bigint);
select test.throws('a change that started is not called off', format('select pg_temp.fee(%L, %L)', :'adm', jsonb_build_object('do', 'cancel', 'id', :'plan'::jsonb ->> 'id')), 'started already');
select pg_temp.fee(:'adm', jsonb_build_object('do', 'plan', 'what', 'platform_fee', 'store_id', :'store', 'value', '15')) as own \gset
select pg_temp.fee(:'adm', jsonb_build_object('do', 'cancel', 'id', :'own'::jsonb ->> 'id')) ->> 'message' as off \gset
select test.eq('called off, and the shop is told', :'off' || ' ' || (select count(*) from zil.email_jobs where template = 'shop_fee_change' and to_address = 'own234@example.test' and (vars ->> 'off')::boolean), 'Called off. 1 shop is told. 1');
select test.eq('pressed again nothing goes out', (pg_temp.fee(:'adm', jsonb_build_object('do', 'cancel', 'id', :'own'::jsonb ->> 'id')) ->> 'message') || ' ' || pg_temp.mails('shop_fee_change'), 'It was called off before. 3');
select test.eq('a lower fee on the stores page starts today', (select concat_ws('|', trim_scale((x ->> 'platform_fee_pct')::numeric), x ->> 'message') from (select pg_temp.door(:'adm', 'admin_do', 'store_set', jsonb_build_object('id', :'store', 'platform_fee_pct', '8')) as x) y), '8|8% from today. 1 shop is told by email.');
select test.eq('a lower fee: older sales keep theirs, a sale of today gets the lower one', concat_ws(' ', pg_temp.cut(:'sale1'), pg_temp.cut(:'sale3')), '1000 800');
select test.eq('a higher one waits', (select trim_scale((x ->> 'platform_fee_pct')::numeric) from (select pg_temp.door(:'adm', 'admin_do', 'store_set', jsonb_build_object('id', :'store', 'platform_fee_pct', '11')) as x) y), 8::numeric);

-- ---------------------------------------------------------------- the days to a payout
select test.eq('7 days, as signed', app.shop_hold_days(:'shop'), 7);
select pg_temp.fee(:'adm', '{"do":"plan","what":"payout_days","value":"10"}') as days \gset
update zil.shop_fee_change set starts_on = app.today() where id = (:'days'::jsonb ->> 'id')::uuid;
select app.shop_fee_start() is not null;
select test.eq('a longer wait starts for a shop when it signs for it', concat_ws(' ', app.setting('fulfilment') ->> 'payout_hold_days', app.shop_hold_days(:'shop'), app.shop_hold_days(:'fresh')), '10 7 10');
select test.ok('so it is asked to sign again', app.shop_agreement_state(:'shop') #>> '{waiting,why}' like 'A payout is sent 10 days after%keep the 7 days%');
select pg_temp.req(:'shop', 'four', '10') as q3 \gset
update app.sign_request set status = 'signed', closed_at = now() + interval '1 second' where id = :'q3';
select test.eq('signed: 10 days', app.shop_hold_days(:'shop') || ' ' || coalesce(app.shop_agreement_state(:'shop') ->> 'waiting', 'nothing waits'), '10 nothing waits');
select pg_temp.fee(:'adm', '{"do":"plan","what":"payout_days","value":"7"}') is not null;
select test.eq('a shorter wait starts at once, for all', app.shop_hold_days(:'shop'), 7);
select test.throws('half a day is no day', format('select pg_temp.fee(%L, ''{"do":"plan","what":"payout_days","value":"6.5"}'')', :'adm'), 'whole days');
