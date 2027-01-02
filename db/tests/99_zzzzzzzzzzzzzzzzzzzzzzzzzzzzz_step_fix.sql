-- 0240 (REQ-001): a step of an order or a print job taken back, set in silence, or given its right day. A reason always; a message never.
select test.suite('step fix');
select test.mk_staff('Sf Prod', 'production'), test.mk_staff('Sf Sales', 'sales'), test.mk_staff('Sf Fin', 'finance');
update zil.print_shops set status = 'paused' where status = 'active';
insert into zil.print_shops (slug, name, email, status, capabilities, address, province, agreement_signed_at, capacity_per_day) values ('steps99', 'Steps Press', 'steps99@example.test', 'active', '{dtg}', '{"line1":"1 Press St","city":"Hamilton","province":"ON","postal_code":"L8P 1A1"}', 'ON', now(), 5000);
insert into zil.print_shop_rates (shop_id, method, unit_cents, setup_cents) select id, 'dtg', 400, 0 from zil.print_shops where slug = 'steps99';
create function pg_temp.ord(p_mail text) returns uuid language plpgsql as $$
declare k uuid := (app.order_create(jsonb_build_object('name', 'Stan Steps', 'email', p_mail || '@example.test', 'speed_tier', 'standard', 'shipping_address', '{"line1":"9 Pay St","city":"Ottawa","province":"ON","postal_code":"K1A 0B1"}'::jsonb,
    'items', jsonb_build_array(jsonb_build_object('product_id', (select id from zil.products where sanmar_style = 'PC61'), 'color', 'White', 'sizes', '{"M":10}'::jsonb, 'quantity', 10, 'print_method', 'dtg', 'locations', '["front"]'::jsonb, 'specs', '{"print_size":"medium"}'::jsonb,
      'garment_unit_cents', 800, 'decoration_unit_cents', 700, 'unit_cents', 1500, 'setup_cents', 0, 'line_total_cents', 15000)))) ->> 'id')::uuid;
begin
  perform app.stripe_event_apply(jsonb_build_object('id', 'evt_sf_' || p_mail, 'type', 'checkout.session.completed', 'reference', k, 'amount_cents', (select total_cents from zil.orders where id = k)));
  update zil.orders set paid_at = now() - interval '20 days' where id = k;
  return k;
end $$;
create function pg_temp.fix(p jsonb, p_who text default 'Sf Prod') returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', 'ops_do', 'step_fix', p) $$;
create function pg_temp.st(k uuid) returns text language sql as $$ select status from zil.orders where id = k $$;
create function pg_temp.mail() returns bigint language sql as $$ select count(*) from zil.email_jobs $$;
create temp table s as select pg_temp.ord('sf1') a, pg_temp.ord('sf2') b;
alter table s add j uuid; update s set j = (select id from zil.fulfilment_jobs where order_id = a) where true;
-- its blanks may be on their way already, when a provider exists
select test.eq('the job has its press', (select p.slug from zil.fulfilment_jobs f join zil.print_shops p on p.id = f.shop_id, s where f.id = j), 'steps99');

-- who, why, when
select test.throws('Sales does not', format($$ select pg_temp.fix(%L, 'Sf Sales') $$, jsonb_build_object('order', a, 'to', 'paid', 'reason', 'A long reason')), 'Production') from s;
select test.throws('Finance does not', format($$ select pg_temp.fix(%L, 'Sf Fin') $$, jsonb_build_object('job', j, 'to', 'printing', 'reason', 'A long reason')), 'Production') from s;
select test.throws('a reason is needed', format($$ select pg_temp.fix(%L) $$, jsonb_build_object('job', j, 'to', 'printing', 'reason', ' ')), 'Write why') from s;
select test.throws('no day to come', format($$ select pg_temp.fix(%L) $$, jsonb_build_object('job', j, 'to', 'blanks_received', 'on', app.today() + 1, 'reason', 'A long reason')), 'not here yet') from s;
select test.throws('no day before the payment', format($$ select pg_temp.fix(%L) $$, jsonb_build_object('job', j, 'to', 'blanks_received', 'on', app.today() - 40, 'reason', 'A long reason')), 'before the order was paid') from s;
select test.throws('the customer''s approval is never skipped', format($$ select pg_temp.fix(%L) $$, jsonb_build_object('order', b, 'to', 'in_production', 'reason', 'A long reason')), 'approve it before production') from s;
select test.throws('an order with jobs follows them', format($$ select pg_temp.fix(%L) $$, jsonb_build_object('order', a, 'to', 'shipped', 'reason', 'A long reason')), 'Put it right on the job') from s;

-- a job shipped by mistake
update zil.orders set status = 'in_production' where id in (select a from s);
insert into zil.order_events (order_id, kind, from_status, to_status) select a, 'status', 'paid', 'in_production' from s;
select app.job_step(j, 'shipped', 'staff', '{"carrier": "Test Post", "tracking": "TP1", "waive": "photos by email"}') from s;
select test.eq('shipped, told and a payout of 10 x $4.00 + $25.00 shipping', (select pg_temp.st(a) || ' ' || (select count(*) from zil.email_jobs where dedupe_key = 'customer_order_shipped:' || a) || ' ' || (select amount_cents || ' ' || y.status from app.payout y join zil.fulfilment_jobs f on f.payout_id = y.id where f.id = j) from s), 'shipped 1 6500 pending');
create temp table m as select pg_temp.mail() n;
select test.ok('the answer says that nobody was told and what waits', (select pg_temp.fix(jsonb_build_object('job', j, 'to', 'printed', 'reason', 'Marked on the wrong job')) ->> 'message' like 'Saved. Nobody was told. The payout of $65.00 waits%' from s));
select test.eq('the job, the order and the payout are back', (select f.status || ' ' || pg_temp.st(a) || ' ' || y.status || ' ' || (f.tracking is null) || ' ' || ((select tracking from zil.orders where id = a) is null) from s, zil.fulfilment_jobs f join app.payout y on y.id = f.payout_id where f.id = j), 'printed in_production held true true');
select test.eq('not one email', pg_temp.mail(), (select n from m));
select test.eq('the customer''s page has no shipped day any more', (select app.order_progress((select token from zil.orders where id = a)) ->> 'shipped_at' from s), null::text);
select test.eq('the reason is in both histories', (select (select count(*) from zil.order_events where order_id = a and note like '%Marked on the wrong job%') || ' ' || (select count(*) from zil.fulfilment_events where job_id = j and note like '%Marked on the wrong job%') from s), '1 1');
select test.throws('with a payout it goes back to printing at most', format($$ select pg_temp.fix(%L) $$, jsonb_build_object('job', j, 'to', 'blanks_ordered', 'reason', 'A long reason')), 'printing at most') from s;
select app.job_step(j, 'shipped', 'staff', '{"carrier": "Test Post", "tracking": "TP2", "waive": "photos by email"}') from s;
select test.eq('when it really ships the customer is told again, and the one payout goes on', (select pg_temp.st(a) || ' ' || (select count(*) from zil.email_jobs where template = 'customer_order_shipped' and vars ->> 'tracking' like '%TP2%') || ' ' || (select count(*) || ' ' || min(status) || ' ' || sum(amount_cents) from app.payout where reference = (select number from zil.fulfilment_jobs where id = j)) from s), 'shipped 1 1 pending 6500');

-- the right day
delete from m where true; insert into m select pg_temp.mail();
select pg_temp.fix(jsonb_build_object('job', j, 'to', 'shipped', 'on', app.today() - 5, 'reason', 'It left last week')) from s;
select test.eq('the job and the order say that day', (select ((shipped_at at time zone 'America/Toronto')::date = app.today() - 5) || ' ' || (((app.order_progress((select token from zil.orders where id = a)) ->> 'shipped_at')::timestamptz at time zone 'America/Toronto')::date = app.today() - 5) from zil.fulfilment_jobs, s where id = j), 'true true');
select test.throws('not delivered before it shipped', format($$ select pg_temp.fix(%L) $$, jsonb_build_object('job', j, 'to', 'delivered', 'on', app.today() - 9, 'reason', 'A long reason')), 'before the job shipped') from s;
select test.eq('and that try changed nothing', (select pg_temp.st(a) from s), 'shipped');
select pg_temp.fix(jsonb_build_object('job', j, 'to', 'delivered', 'on', app.today() - 2, 'reason', 'The carrier says so')) from s;
select test.eq('delivered in silence, on that day, with its points', (select pg_temp.st(a) || ' ' || ((delivered_at at time zone 'America/Toronto')::date = app.today() - 2) || ' ' || (pg_temp.mail() = (select n from m)) from zil.fulfilment_jobs, s where id = j), 'delivered true true');
select test.throws('the same step with no day is nothing', format($$ select pg_temp.fix(%L) $$, jsonb_build_object('job', j, 'to', 'delivered', 'reason', 'A long reason')), 'already') from s;
update app.payout set status = 'sending' where id = (select payout_id from zil.fulfilment_jobs, s where id = j);
select test.throws('a payout that went out keeps the job shipped', format($$ select pg_temp.fix(%L) $$, jsonb_build_object('job', j, 'to', 'printed', 'reason', 'A long reason')), 'payout of this job went out') from s;
select pg_temp.fix(jsonb_build_object('job', j, 'to', 'shipped', 'reason', 'The parcel is still on its way')) from s;
select test.eq('delivered taken back', (select pg_temp.st(a) || ' ' || status || ' ' || (delivered_at is null) from zil.fulfilment_jobs, s where id = j), 'shipped shipped true');

-- jumping to delivered still makes the payout of the press; an order with no job moves by itself
update zil.orders set status = 'in_production' where id in (select b from s);
insert into zil.order_events (order_id, kind, from_status, to_status) select b, 'status', 'paid', 'in_production' from s;
select pg_temp.fix(jsonb_build_object('job', (select id from zil.fulfilment_jobs where order_id = b), 'to', 'delivered', 'on', app.today() - 3, 'carrier', 'Test Post', 'tracking', 'TP3', 'reason', 'The press told us by phone')) from s;
select test.eq('one payout, both days, no email to the customer', (select pg_temp.st(b) || ' ' || (f.payout_id is not null) || ' ' || ((f.shipped_at at time zone 'America/Toronto')::date = app.today() - 3) || ' ' || (select count(*) from zil.email_jobs where template in ('customer_order_shipped', 'customer_order_delivered') and vars ->> 'order_number' = (select number from zil.orders where id = b)) from s, zil.fulfilment_jobs f where f.order_id = b), 'delivered true true 0');
create temp table c as select pg_temp.ord('sf3') k;
delete from zil.fulfilment_events where job_id in (select id from zil.fulfilment_jobs, c where order_id = k);
update zil.fulfilment_jobs set status = 'cancelled' where order_id = (select k from c);
update zil.orders set status = 'in_production' where id = (select k from c);
select pg_temp.fix(jsonb_build_object('order', k, 'to', 'delivered', 'on', app.today() - 1, 'reason', 'Picked up by hand')) from c;
select test.eq('an order with no job', (select pg_temp.st(k) || ' ' || (app.order_progress((select token from zil.orders where id = k)) ->> 'delivered_at' is not null) from c), 'delivered true');
select pg_temp.fix(jsonb_build_object('order', k, 'to', 'paid', 'reason', 'All of it was wrong')) from c;
select test.eq('and back to paid: no job is routed and nothing is sent', (select pg_temp.st(k) || ' ' || (select count(*) from zil.fulfilment_jobs where order_id = k and status <> 'cancelled') from c), 'paid 0');
update zil.orders set status = 'cancelled' where id = (select k from c);
select test.throws('a cancelled order has no step', format($$ select pg_temp.fix(%L) $$, jsonb_build_object('order', k, 'to', 'paid', 'reason', 'A long reason')), 'not cancelled') from c;
select test.throws('the guard still holds outside', format($$ update zil.orders set status = 'paid' where id = %L $$, a), 'cannot go from') from s;

-- a charge that eats the whole payout of 65.00 is taken once, however often the job ships
create temp table e as select pg_temp.ord('sf4') k, pg_temp.ord('sf5') w, pg_temp.ord('sf6') h;
update zil.orders set status = 'in_production' where id in (select unnest(array[k, w, h]) from e);
create function pg_temp.d2(p jsonb) returns jsonb language sql as $$ select app.door(test.id('staff:Sf Prod'), 'aal2', 'ops_do', 'fulfilment_act', p) $$;
create function pg_temp.jb(k uuid) returns zil.fulfilment_jobs language sql as $$ select f from zil.fulfilment_jobs f where order_id = k $$;
create function pg_temp.ship(k uuid) returns void language sql as $$ select app.job_step((pg_temp.jb(k)).id, 'shipped', 'staff', '{"carrier": "Test Post", "tracking": "TP9", "waive": "photos by email"}') $$;
create function pg_temp.chg(p_why text) returns zil.shop_charges language sql as $$ select c from zil.shop_charges c where reason = p_why $$;
insert into zil.shop_charges (shop_id, reason, amount_cents, evidence_state, override_reason) select id, 'Sf a lost parcel', 10000, 'override', 'Agreed in writing' from zil.print_shops where slug = 'steps99';
select pg_temp.ship(k) from e;
select test.eq('the charge of 100.00 takes the 65.00 of this job, so there is no payout', (select (pg_temp.chg('Sf a lost parcel')).taken_cents || ' ' || ((pg_temp.jb(k)).payout_id is null) from e), '6500 true');
select pg_temp.fix(jsonb_build_object('job', (pg_temp.jb(k)).id, 'to', 'printed', 'reason', 'It did not ship')) from e;
select test.throws('it goes back to printing at most, as with a payout', format($$ select pg_temp.fix(%L) $$, jsonb_build_object('job', (pg_temp.jb(k)).id, 'to', 'blanks_received', 'reason', 'A long reason')), 'printing at most') from e;
select pg_temp.ship(k) from e;
select test.eq('shipped again: nothing more is taken and nothing is paid', (select (pg_temp.chg('Sf a lost parcel')).taken_cents || ' ' || ((pg_temp.jb(k)).payout_id is null) from e), '6500 true');
-- with the rest of the charge gone the job is still not paid: its 65.00 went to the charge
update zil.shop_charges set status = 'waived' where reason = 'Sf a lost parcel';
select pg_temp.fix(jsonb_build_object('job', (pg_temp.jb(k)).id, 'to', 'printed', 'reason', 'It did not ship')) from e;
select pg_temp.ship(k) from e;
select test.ok('nor is the shop paid in full the second time', (select (pg_temp.jb(k)).payout_id is null from e));

-- 15.00 of the 65.00 covers a charge; the payout of 50.00 waits its days again when the job really ships
insert into zil.shop_charges (shop_id, reason, amount_cents, evidence_state, override_reason) select id, 'Sf a late job', 1500, 'override', 'Agreed in writing' from zil.print_shops where slug = 'steps99';
select pg_temp.ship(w) from e;
update app.payout set eligible_at = now() - interval '1 day' where id = (select (pg_temp.jb(w)).payout_id from e);
select pg_temp.fix(jsonb_build_object('job', (pg_temp.jb(w)).id, 'to', 'printed', 'reason', 'It did not ship')) from e;
select pg_temp.ship(w) from e;
select test.eq('the same 50.00, and not due for seven days', (select y.amount_cents || ' ' || y.status || ' ' || (y.eligible_at > now() + interval '6 days') from app.payout y, e where y.id = (pg_temp.jb(w)).payout_id), '5000 pending true');
select test.eq('the shop reads the new day', (select count(*) || ' ' || max(vars ->> 'when') from zil.email_jobs, e where dedupe_key = 'shop_payout_queued:' || (pg_temp.jb(w)).id), '1 ' || to_char(app.today() + 7, 'FMMonth FMDD'));

-- taken back, and then the order is cancelled: no payout is left to send, and the charge is open again
select pg_temp.fix(jsonb_build_object('job', (pg_temp.jb(w)).id, 'to', 'printed', 'reason', 'It did not ship')) from e;
update zil.orders set status = 'cancelled' where id = (select w from e);
select test.eq('the payout is cancelled with the job', (select y.status || ' ' || (pg_temp.jb(w)).status from app.payout y, e where y.id = (pg_temp.jb(w)).payout_id), 'canceled cancelled');
select test.eq('the charge it covered is open again', (select (c).status || ' ' || (c).taken_cents || ' ' || ((c).paid_at is null) from pg_temp.chg('Sf a late job') c), 'open 0 true');
select pg_temp.ship(h) from e;
select pg_temp.fix(jsonb_build_object('job', (pg_temp.jb(h)).id, 'to', 'printed', 'reason', 'It did not ship')) from e;
select pg_temp.d2(jsonb_build_object('id', (pg_temp.jb(h)).id, 'do', 'cancel')) from e;
select test.eq('a job that Production cancels loses it too', (select y.status from app.payout y, e where y.id = (pg_temp.jb(h)).payout_id), 'canceled');
update zil.print_shops set status = 'paused' where slug = 'steps99';
