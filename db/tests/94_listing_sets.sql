-- 0095 (REQ-024): one listing per print service, for print shops and for customers, each with its own tracked link and no claim the site does not make.
select test.suite('listing sets');
select test.mk_staff('ls_s', 'sales'); select test.mk_staff('ls_f', 'finance');
create function pg_temp.l(p_who text, p jsonb) returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', 'staff_do', 'listing_act', p) $$;
select test.throws('Finance cannot write listings', $$select pg_temp.l('ls_f', '{"what":"set","kind":"customer","area":"Testville","channel":"kijiji"}')$$, 'for Sales and Admin');
select test.throws('nor read them', $$select app.door(test.id('staff:ls_f'), 'aal2', 'staff_read', 'listings', '{}')$$, 'for Sales and Admin');
select test.throws('nor approve a post', $$select app.door(test.id('staff:ls_f'), 'aal2', 'staff_do', 'social_act', '{"what":"plan"}')$$, 'for Sales and Admin');
select test.ok('customers: four are written', pg_temp.l('ls_s', '{"what":"set","kind":"customer","area":"Testville","channel":"kijiji"}') ->> 'message' like '4 listings written%');
select test.ok('print shops: four are written', pg_temp.l('ls_s', '{"what":"set","kind":"print_shop","area":"Testville","channel":"indeed"}') ->> 'message' like '4 listings written%');
select test.eq('one for each service, both kinds', (select count(distinct (kind, service)) from zil.listings where area = 'Testville'), 8::bigint);
select test.eq('each has its own tracked link', (select count(distinct code) from zil.listings where area = 'Testville' and position('utm_campaign=' || code in body) > 0), 8::bigint);
select test.eq('no invented claim', (select count(*) from zil.listings where area = 'Testville' and body ~* '12 pieces|same business day|years|guarantee'), 0::bigint);
select test.throws('the same set twice is refused', $$select pg_temp.l('ls_s', '{"what":"set","kind":"customer","area":"testville","channel":"kijiji"}')$$, 'already written');
update zil.listings set status = 'ended' where area = 'Testville' and kind = 'customer' and service = 'dtg';
select test.ok('an ended one is written again, alone', pg_temp.l('ls_s', '{"what":"set","kind":"customer","area":"Testville","channel":"kijiji"}') ->> 'message' like '1 listing written%');
