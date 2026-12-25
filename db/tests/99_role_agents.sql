-- REQ-050: an agent for every staff role. First the kit's own check (every tool of every agent, in its role), then the Zillions cases.
select test.suite('99 role agents');
select set_config('agents.roles', 'admin,sales,support,production,finance', false);
-- one record of each kind with the id of the samples in docs/agents, so a read shows it and the preview of a write really runs
insert into app.lead (id, kind, name, email, phone, status) values ('00000000-0000-4000-8000-00000000a9e1', 'quote', 'Sam Sample', 'sample-agent@example.test', '+14165550101', 'new');
insert into app.chat_conversation (id, name) values ('00000000-0000-4000-8000-00000000a9e1', 'Sam Sample');
insert into zil.customers (id, email, name) values ('00000000-0000-4000-8000-00000000a9e1', 'sample-agent@example.test', 'Sam Sample');
insert into zil.orders (id, number, token, tenant_id, customer_id, customer_name, shipping_address, province, subtotal_cents, shipping_cents, tax_cents, total_cents, discount_cents, status, paid_cents, paid_at)
  select '00000000-0000-4000-8000-00000000a9e1', 'ZAG-01', md5('ZAG-01'), id, '00000000-0000-4000-8000-00000000a9e1', 'Sam Sample', '{"line1":"1 Test St","city":"Toronto","postal_code":"M5V 2T6","province":"ON"}', 'ON', 6000, 0, 0, 6000, 0, 'paid', 6000, now() from zil.tenants where is_zillions;
insert into zil.order_items (id, order_id, product_name, color, sizes, quantity, print_method, locations, specs, garment_unit_cents, decoration_unit_cents, setup_cents, unit_cents, line_total_cents)
  values ('00000000-0000-4000-8000-00000000a9e1', '00000000-0000-4000-8000-00000000a9e1', 'T-shirt', 'Black', '{"M":4}', 4, 'dtf', '{front}', '{}', 800, 700, 0, 1500, 6000);
insert into zil.print_shops (id, slug, name, status, email, address, capabilities, service_provinces, capacity_per_day, is_test) values ('00000000-0000-4000-8000-00000000a9e1', 'sample-press', 'Sample Press', 'applied', 'sample-press@example.test', '{}', '{dtf}', '{ON}', 50, true);
insert into zil.fulfilment_jobs (id, number, order_id, order_item_id, quantity, status, issue) values ('00000000-0000-4000-8000-00000000a9e1', 'J-SAMPLE', '00000000-0000-4000-8000-00000000a9e1', '00000000-0000-4000-8000-00000000a9e1', 4, 'routed', 'other');
insert into zil.order_claims (id, number, order_id, kind, note) values ('00000000-0000-4000-8000-00000000a9e1', 'C-SAMPLE', '00000000-0000-4000-8000-00000000a9e1', 'other', 'One shirt came folded wrong.');
insert into zil.order_reviews (id, order_id, rating, name) values ('00000000-0000-4000-8000-00000000a9e1', '00000000-0000-4000-8000-00000000a9e1', 5, 'Sam S.');
insert into zil.quotes (id, number, token, lead_id, tenant_id, customer_name, email, lines, subtotal_cents)
  select '00000000-0000-4000-8000-00000000a9e1', 'Q-SAMPLE', repeat(md5('q'), 2), '00000000-0000-4000-8000-00000000a9e1', id, 'Sam Sample', 'sample-agent@example.test', '[{"description":"T-shirt","print_method":"dtf","quantity":4,"unit_cents":1500,"setup_cents":0,"line_total_cents":6000}]', 6000 from zil.tenants where is_zillions;
insert into app.payment_dispute (dispute_id, status, amount_cents, reason, evidence_due_at) values ('dp_sample', 'won', 100, 'general', now() - interval '1 day');
\ir ../../node_modules/@almash/kit/src/sql/checks/role-agents.sql

-- the price an agent quotes is the site's: expected values from src/lib/pricing/engine.ts calculateLineItemPrice
select test.eq('price of ' || (c ->> 'm') || ' ' || (c ->> 's'), (select array[r ->> 'unit_cents', r ->> 'line_total_cents'] from app._agent_price(c -> 'p', c ->> 's') r), array[c ->> 'unit', c ->> 'total'])
  from jsonb_array_elements('[
    {"m":"screen print","s":"rush","p":{"garment":"hoodie","method":"screen_print","quantity":24,"colours":4},"unit":3400,"total":121800},
    {"m":"screen print, two places","s":"standard","p":{"garment":"hoodie","method":"screen_print","quantity":60,"places":2,"colours":4},"unit":4000,"total":320000},
    {"m":"embroidery","s":"rush","p":{"garment":"hoodie","method":"embroidery","quantity":24,"stitches":12500,"thread_colours":5},"unit":6808,"total":188392},
    {"m":"dtf","s":"rush","p":{"garment":"hoodie","method":"dtf","quantity":24,"size":"medium","colours":3},"unit":3718,"total":89232},
    {"m":"dtf, half a cent","s":"economy","p":{"garment":"t-shirt","method":"dtf","quantity":24,"size":"large","colours":5},"unit":2652,"total":63648},
    {"m":"dtg","s":"rush","p":{"garment":"hoodie","method":"dtg","quantity":24,"size":"small","shade":"light"},"unit":4120,"total":98880}]'::jsonb) c;
select test.throws('a garment without a price is refused', $$select app._agent_price('{"garment":"umbrella","method":"dtf","quantity":5}')$$, 'no set price');

-- the accounts: trained and switched on for this test only
insert into app.academy_attempt (staff_id, section_id, correct, total, score_bps, passed, answers)
  select r.staff_id, s.section_id, 1, 1, 10000, true, '[0]' from app.agent_role r join (select distinct p.roles, ps.section_id from app.academy_path p join app.academy_path_section ps on ps.path_code = p.code) s on r.role = any (s.roles);
select test.throws('an agent without its academy cannot be switched on', $$delete from app.academy_attempt where staff_id = (select staff_id from app.agent_role where role = 'sales'); select app._agent_switch('sales', true)$$, 'not passed its academy');
select app._agent_switch(role, true) from app.agent_role;
select test.mk_staff('ag_admin', 'admin');
select test.mk_staff('ag_sales', 'sales');

create function pg_temp.op(p_role text, p_op text, p_args jsonb default '{}') returns jsonb language sql as $$ select app.agent_op(md5(p_role) || md5(p_role), p_op, p_args) $$;
create function pg_temp.sweep() returns void language plpgsql as $$ begin update app.agent_setting set swept_at = null; perform pg_temp.op('sales', 'sweep'); end $$;
create temp table cur (role text primary key, item jsonb);
-- takes items until the one with this ref; the others go back untouched, as cancelled
create function pg_temp.take(p_role text, p_ref text) returns text language plpgsql as $$
declare v jsonb;
begin
  update app.agent_item set status = 'cancelled' where role = p_role and status = 'queued' and source_ref not like p_ref;
  v := pg_temp.op(p_role, 'next') -> 'item';
  insert into cur values (p_role, v) on conflict (role) do update set item = excluded.item;
  return v ->> 'source';
end $$;
create function pg_temp.use(p_role text, p_tool text, p_args jsonb, p_confirm boolean default false) returns jsonb language sql as $$
  select pg_temp.op(p_role, 'call', jsonb_build_object('id', (select item ->> 'id' from cur where role = p_role), 'tool', p_tool, 'args', p_args, 'confirm', p_confirm)) $$;
-- a write as the runner does it: the preview, then the same call confirmed
create function pg_temp.write(p_role text, p_tool text, p_args jsonb) returns jsonb language plpgsql as $$
declare v jsonb := pg_temp.use(p_role, p_tool, p_args);
begin if v ? 'refused' then return v; end if; return pg_temp.use(p_role, p_tool, p_args, true); end $$;
create function pg_temp.finish(p_role text, p_result text default 'done') returns text language sql as $$
  select pg_temp.op(p_role, 'finish', jsonb_build_object('id', (select item ->> 'id' from cur where role = p_role), 'result', p_result, 'summary', 'Checked and written up.')) ->> 'status' $$;
create function pg_temp.roles_for(p_ref text) returns text language sql as $$
  select string_agg(r.role, ',' order by r.role) from app.agent_role r where exists (select 1 from app._agent_work(r.role) w where w.ref like p_ref) $$;

-- ---------------------------------------------------------------- what waits, one per source, each for one role
insert into app.chat_conversation (id, name, email, last_visitor_at) values (test.id('ag:chat'), 'Vera Visitor', 'vera-agent@example.test', now() - interval '15 minutes');
insert into app.chat_message (conversation_id, sender, body, at) values (test.id('ag:chat'), 'visitor', 'What does shipping cost to Halifax?', now() - interval '15 minutes');
insert into app.lead (id, kind, name, email, message, status, created_at, tenant_id) values
  (test.id('ag:quote'), 'quote', 'Quinn Quote', 'quinn-agent@example.test', '24 black hoodies with a two colour front print', 'new', now() - interval '30 minutes', null),
  (test.id('ag:contact'), 'contact', 'Cora Contact', 'cora-agent@example.test', 'Do you print on tote bags?', 'new', now() - interval '30 minutes', null),
  (test.id('ag:partner'), 'partner', 'Paul Partner', 'paul-agent@example.test', 'Our club would like to work with you', 'new', now() - interval '30 minutes', null),
  (test.id('ag:fresh'), 'quote', 'Fran Fresh', 'fran-agent@example.test', 'Just now', 'new', now(), null),
  (test.id('ag:old'), 'quote', 'Olga Old', 'olga-agent@example.test', 'Long ago', 'new', now() - interval '20 days', null);
insert into app.lead (id, kind, name, email, message, status, created_at, owner_id) values (test.id('ag:owned'), 'quote', 'Otto Owned', 'otto-agent@example.test', 'Hello', 'new', now() - interval '30 minutes', test.id('staff:ag_admin'));
insert into zil.print_shops (id, slug, name, status, contact_name, email, address, capabilities, service_provinces, capacity_per_day, created_at)
  values (test.id('ag:shop'), 'agent-press', 'Agent Press', 'applied', 'Sam Shop', 'sam-agent@example.test', '{}', '{dtf}', '{ON}', 50, now() - interval '1 hour');
insert into zil.print_shops (id, slug, name, status, email, address, capabilities, service_provinces, capacity_per_day, created_at, is_test)
  values (test.id('ag:testshop'), 'agent-test-press', 'Agent Test Press', 'applied', 'try-agent@example.test', '{}', '{dtf}', '{ON}', 50, now() - interval '1 hour', true);
select test.eq('a live chat waits for Support only', pg_temp.roles_for('chat:' || test.id('ag:chat') || '@%'), 'support');
select test.eq('a quote request waits for Sales only', pg_temp.roles_for('lead:' || test.id('ag:quote') || '@%'), 'sales');
select test.eq('a partner request waits for Sales only', pg_temp.roles_for('lead:' || test.id('ag:partner') || '@%'), 'sales');
select test.eq('a contact message waits for Support only', pg_temp.roles_for('lead:' || test.id('ag:contact') || '@%'), 'support');
select test.eq('a print shop application waits for Admin only', pg_temp.roles_for('shop:' || test.id('ag:shop') || '@%'), 'admin');
select test.eq('a lead of a minute ago, an old one and one with an owner wait for nobody', pg_temp.roles_for('lead:' || x || '@%'), null) from unnest(array[test.id('ag:fresh'), test.id('ag:old'), test.id('ag:owned')]) x;
select test.eq('a test shop waits for nobody', pg_temp.roles_for('shop:' || test.id('ag:testshop') || '@%'), null);

-- To dos: a print job with a problem, a card dispute; money, access and a person's own never
do $$
declare o jsonb; pid uuid := (select id from zil.products where sanmar_style = 'DT6000'); v_total bigint;
begin
  o := app.order_create(jsonb_build_object('name', 'Orla Order', 'email', 'orla-agent@example.test', 'speed_tier', 'standard', 'shipping_address', '{"line1":"5 Test Ave","city":"Ottawa","province":"ON","postal_code":"K1A 0B1"}'::jsonb,
    'items', jsonb_build_array(jsonb_build_object('product_id', pid, 'color', 'Black', 'sizes', '{"M":12}'::jsonb, 'quantity', 12, 'print_method', 'dtg', 'locations', '["front"]'::jsonb,
      'garment_unit_cents', 800, 'decoration_unit_cents', 700, 'unit_cents', 1500, 'setup_cents', 0, 'line_total_cents', 18000))));
  v_total := (o ->> 'total_cents')::bigint;
  perform app.stripe_event_apply(jsonb_build_object('id', 'evt_ag_1', 'type', 'checkout.session.completed', 'reference', o ->> 'id', 'amount_cents', v_total));
  perform set_config('ag.order', o ->> 'id', false); perform set_config('ag.number', o ->> 'number', false);
  perform set_config('ag.job', (select id::text from zil.fulfilment_jobs where order_id = (o ->> 'id')::uuid), false);
end $$;
update app.todo set done_at = now() where source like 'job:%' and done_at is null;
select app.job_flag(current_setting('ag.job')::uuid, 'blanks_short', 'Two medium shirts are missing', 'shop');
insert into app.payment_dispute (dispute_id, status, amount_cents, reason, evidence_due_at) values ('dp_agent', 'needs_response', 18000, 'product_not_received', now() + interval '6 days 12 hours');
select app.disputes_tick();
insert into app.todo (title, priority, source, role) values ('Refund an order', 1, 'claim_refund:agent', 'finance'), ('Send a payout', 1, 'payout:agent', 'finance'), ('Restore access', 1, 'restore:agent', 'admin'), ('Delete an account', 1, 'deletion:agent', 'support');
update app.todo set created_at = now() - interval '1 hour' where done_at is null;
select test.eq('a job problem waits for Production only', pg_temp.roles_for((select id::text from app.todo where source like 'job:' || current_setting('ag.job') || ':%' and done_at is null)), 'production');
select test.eq('a card dispute waits for Finance only', pg_temp.roles_for((select id::text from app.todo where source like 'dispute:dp_agent:%')), 'finance');
select test.eq('refunds, payouts, access and deletions wait for no agent', (select string_agg(source, ',') from app.todo t where pg_temp.roles_for(t.id::text) is not null and source ~ '^(claim_refund|payout|restore|deletion)'), null);
update app.todo set assignee_staff_id = test.id('staff:ag_admin') where source like 'dispute:dp_agent:%';
select test.eq('a To do somebody took waits for no agent', pg_temp.roles_for((select id::text from app.todo where source like 'dispute:dp_agent:%')), null);
update app.todo set assignee_staff_id = null where source like 'dispute:dp_agent:%';

select pg_temp.sweep();
-- ---------------------------------------------------------------- Support answers the chat
select test.eq('Support takes the chat', pg_temp.take('support', 'chat:' || test.id('ag:chat') || '@%'), 'inbox');
select test.ok('a reply needs the chat read first', pg_temp.use('support', 'chat_reply', jsonb_build_object('id', test.id('ag:chat'), 'message', 'Thanks for asking. We ship to Halifax.')) ->> 'message' like 'Check our records first: read chat%');
select test.ok('Support reads the chat', pg_temp.use('support', 'chat', jsonb_build_object('id', test.id('ag:chat')))::text like '%Halifax%');
select test.ok('a chat it did not read gets no message', pg_temp.use('support', 'chat_reply', jsonb_build_object('id', '00000000-0000-4000-8000-00000000a9e1', 'message', 'Thanks for asking. We answer here.')) ->> 'message' like 'You have not read%');
select test.ok('an amount needs a record too', pg_temp.use('support', 'chat_reply', jsonb_build_object('id', test.id('ag:chat'), 'message', 'Shipping to Halifax is $25.00.')) ->> 'message' like 'Check our records first: read record%');
select test.eq('the shop facts give the shipping cost', pg_temp.use('support', 'shop_facts', '{}') #> '{result,shipping,flat_cents}', app.setting('shipping') -> 'flat_cents');
select test.ok('a promise of a discount code is refused', pg_temp.use('support', 'chat_reply', jsonb_build_object('id', test.id('ag:chat'), 'message', 'Use this promo code for your order.')) ->> 'message' like 'This business never says that%');
select test.ok('the preview changes nothing', pg_temp.use('support', 'chat_reply', jsonb_build_object('id', test.id('ag:chat'), 'message', 'Shipping to Halifax is $25.00.')) ? 'preview' and not exists (select 1 from app.chat_message where conversation_id = test.id('ag:chat') and sender = 'staff'));
select test.ok('confirmed, it is sent', pg_temp.use('support', 'chat_reply', jsonb_build_object('id', test.id('ag:chat'), 'message', 'Shipping to Halifax is $25.00.'), true) #>> '{result,emailed}' = 'true');
select test.eq('the visitor sees it from the team', (select x ->> 'staff' from jsonb_array_elements(app.chat_messages_json(test.id('ag:chat'), 0, false)) x where x ->> 'body' = 'Shipping to Halifax is $25.00.'), 'Team');
select test.eq('the visitor who left gets it by email', (select count(*) from zil.email_jobs where template = 'customer_chat_reply' and to_address = 'vera-agent@example.test'), 1::bigint);
select test.ok('the chat stays free for a person', (select assigned_to is null and status = 'ai' from app.chat_conversation where id = test.id('ag:chat')));
select test.ok('a second answer in the same run is refused', pg_temp.use('support', 'chat_reply', jsonb_build_object('id', test.id('ag:chat'), 'message', 'One more thing for you.')) ->> 'message' like 'You already answered%');
select test.eq('Support finishes', pg_temp.finish('support'), 'done');
select test.eq('an answered chat waits for nobody', pg_temp.roles_for('chat:' || test.id('ag:chat') || '@%'), null);

-- ---------------------------------------------------------------- Sales quotes the request
select test.eq('Sales takes the quote request', pg_temp.take('sales', 'lead:' || test.id('ag:quote') || '@%'), 'inbox');
select test.ok('Sales reads the lead', pg_temp.use('sales', 'lead', jsonb_build_object('id', test.id('ag:quote'))) #>> '{result,name}' = 'Quinn Quote');
select test.eq('a lead of a colleague is not theirs to read', pg_temp.use('sales', 'lead', jsonb_build_object('id', test.id('ag:owned'))) -> 'result', 'null'::jsonb);
select test.ok('nor to write to', pg_temp.use('sales', 'lead_note', jsonb_build_object('id', test.id('ag:owned'), 'note', 'Hello there')) ->> 'message' = 'That lead does not exist.');
select test.ok('a tool of another role is refused', pg_temp.use('sales', 'chat_reply', jsonb_build_object('id', test.id('ag:chat'), 'message', 'Hello from Sales.')) ->> 'message' like 'That tool is not one of yours%');
create temp table ag_q as select pg_temp.write('sales', 'quote_make', jsonb_build_object('lead', test.id('ag:quote'), 'lines', '[{"description":"Black hoodie, two colour front print","garment":"hoodie","method":"screen_print","quantity":24,"colours":2}]'::jsonb)) as r;
select test.eq('the quote carries the site''s price', (select r #>> '{result,total_cents}' from ag_q), (select app._agent_price('{"garment":"hoodie","method":"screen_print","quantity":24,"colours":2}') ->> 'line_total_cents'));
select test.ok('the lead stays with the team', (select owner_id is null from app.lead where id = test.id('ag:quote')) and (select created_by is null and status = 'draft' from zil.quotes where lead_id = test.id('ag:quote')));
select test.ok('Sales reads the quote', pg_temp.use('sales', 'quote', jsonb_build_object('id', (select r #>> '{result,id}' from ag_q))) ? 'result');
select test.ok('and sends it', pg_temp.write('sales', 'quote_send', jsonb_build_object('id', (select r #>> '{result,id}' from ag_q))) #>> '{result,ok}' = 'true');
select test.eq('the customer gets the quote', (select count(*) from zil.email_jobs where template = 'customer_quote_ready' and to_address = 'quinn-agent@example.test'), 1::bigint);
select test.eq('Sales finishes', pg_temp.finish('sales'), 'done');
select test.eq('an answered request waits for nobody', pg_temp.roles_for('lead:' || test.id('ag:quote') || '@%'), null);

-- ---------------------------------------------------------------- Support answers the contact message by email
update app.agent_item set status = 'queued' where source_ref like 'lead:' || test.id('ag:contact') || '@%';
select pg_temp.take('support', 'lead:' || test.id('ag:contact') || '@%');
select pg_temp.use('support', 'lead', jsonb_build_object('id', test.id('ag:contact')));
select test.ok('a contact message is answered', pg_temp.write('support', 'lead_message', jsonb_build_object('id', test.id('ag:contact'), 'message', 'Yes, we print on tote bags. How many do you need?')) #>> '{result,ok}' = 'true');
select test.eq('the answer goes out in our design', (select vars ->> 'about' from zil.email_jobs where template = 'customer_message' and to_address = 'cora-agent@example.test'), 'your request');
select test.ok('the lead is contacted and keeps the words', (select status = 'contacted' and owner_id is null from app.lead where id = test.id('ag:contact')) and exists (select 1 from zil.lead_notes where lead_id = test.id('ag:contact') and note like 'Emailed: Yes, we print on tote bags%'));
select pg_temp.finish('support');
select test.eq('and waits for nobody', pg_temp.roles_for('lead:' || test.id('ag:contact') || '@%'), null);

-- ---------------------------------------------------------------- Production clears a job problem
select test.eq('Production takes the job problem', pg_temp.take('production', (select id::text from app.todo where source like 'job:' || current_setting('ag.job') || ':%' and done_at is null)), 'todo');
select test.ok('the To do names the job', pg_temp.use('production', 'todo', jsonb_build_object('id', (select id from app.todo where source like 'job:' || current_setting('ag.job') || ':%' and done_at is null))) #>> '{result,record_id}' = current_setting('ag.job'));
select test.ok('it reads the job', pg_temp.use('production', 'job', jsonb_build_object('id', current_setting('ag.job'))) #>> '{result,issue}' = 'blanks_short');
select test.ok('it cannot close the To do around the job', pg_temp.use('production', 'todo_done', jsonb_build_object('id', (select id from app.todo where source like 'job:' || current_setting('ag.job') || ':%' and done_at is null), 'note', 'Done.')) ->> 'message' like 'This To do closes by itself%');
select test.ok('it clears the problem', pg_temp.write('production', 'job_clear', jsonb_build_object('id', current_setting('ag.job'), 'note', 'The missing shirts arrived.')) #>> '{result,ok}' = 'true');
select test.ok('the problem and its To do are closed', (select issue is null from zil.fulfilment_jobs where id = current_setting('ag.job')::uuid) and not exists (select 1 from app.todo where source like 'job:' || current_setting('ag.job') || ':%' and done_at is null));
select test.eq('Production finishes', pg_temp.finish('production'), 'done');

-- ---------------------------------------------------------------- Finance prepares the dispute
select test.eq('Finance takes the dispute', pg_temp.take('finance', (select id::text from app.todo where source like 'dispute:dp_agent:%')), 'todo');
select pg_temp.use('finance', 'todo', jsonb_build_object('id', (select id from app.todo where source like 'dispute:dp_agent:%')));
select test.ok('Finance opens the dispute', not pg_temp.use('finance', 'dispute', '{"id":"dp_agent"}') ? 'refused');
select test.ok('a payout To do is out of reach', pg_temp.use('finance', 'todo_done', jsonb_build_object('id', (select id from app.todo where source = 'payout:agent'), 'note', 'Paid.')) ->> 'message' like 'This To do is about money%');
select test.ok('Finance writes what it found', pg_temp.write('finance', 'todo_note', jsonb_build_object('id', (select id from app.todo where source like 'dispute:dp_agent:%'), 'note', 'Tracking is missing. Ask the print shop for it.')) #>> '{result,ok}' = 'true');
select test.ok('the To do stays open with the note', (select done_at is null and detail like '%Tracking is missing.%' from app.todo where source like 'dispute:dp_agent:%'));
select test.eq('Finance finishes', pg_temp.finish('finance'), 'done');

-- ---------------------------------------------------------------- Admin only prepares
select test.eq('Admin takes the application', pg_temp.take('admin', 'shop:' || test.id('ag:shop') || '@%'), 'inbox');
select test.ok('Admin reads the shop', pg_temp.use('admin', 'shop', jsonb_build_object('id', test.id('ag:shop'))) #>> '{result,name}' = 'Agent Press');
select test.ok('and previews the question', pg_temp.use('admin', 'shop_ask', jsonb_build_object('id', test.id('ag:shop'), 'note', 'Please tell us how many days you need for 100 shirts.')) ? 'preview');
select test.ok('a confirm is refused', pg_temp.use('admin', 'shop_ask', jsonb_build_object('id', test.id('ag:shop'), 'note', 'Please tell us how many days you need for 100 shirts.'), true) ->> 'message' like 'This agent can only preview%');
select test.eq('nothing went to the shop', (select count(*) from zil.email_jobs where to_address = 'sam-agent@example.test' and template = 'shop_info_requested'), 0::bigint);
select test.eq('Admin hands back', pg_temp.finish('admin', 'hand_back'), 'handed_back');
select test.eq('and a person gets one To do', (select count(*) from app.todo where source = 'agent_handback:admin:shop:' || test.id('ag:shop') and done_at is null), 1::bigint);
update app.todo set created_at = now() - interval '1 hour' where source like 'agent_handback:%';
select test.eq('which no agent takes', (select string_agg(id::text, ',') from app.todo where source like 'agent_handback:%' and pg_temp.roles_for(id::text) is not null), null);

-- ---------------------------------------------------------------- the daily check
update zil.quotes set sent_at = now() - interval '4 days', expires_at = now() + interval '10 days' where lead_id = test.id('ag:quote');
update app.lead set last_contact_at = now() - interval '4 days' where id = test.id('ag:quote');
select test.ok('a quote with no answer for 3 days makes the daily check of Sales', (select detail like '%' || test.id('ag:quote') || '%' from app._agent_work('sales') where source = 'routine'));
update app.lead set last_contact_at = now() where id = test.id('ag:quote');
select test.eq('after a follow-up there is nothing to check', (select count(*) from app._agent_work('sales') where source = 'routine' and detail like '%' || test.id('ag:quote') || '%'), 0::bigint);

-- ---------------------------------------------------------------- an agent is not a colleague
select app.leads_unassigned_alert();
select test.ok('a new lead alerts people', exists (select 1 from app.alert where code = 'lead_unassigned' and staff_id = test.id('staff:ag_sales')));
select test.eq('no alert is ever written for an agent', (select count(*) from app.alert a where app._agent_is(a.staff_id)), 0::bigint);
select test.eq('no email is ever queued for an agent', app.email_enqueue('staff_suspended', 'agent-sales@agents.invalid', '{}', 'staff'), null::uuid);
update app.staff set created_at = now() - interval '30 days' where app._agent_is(id);
select app.staff_idle_job();
select test.eq('an agent is not suspended for not opening the portal', (select count(*) from app.staff where app._agent_is(id) and suspended_at is not null), 0::bigint);
select test.throws('a lead is not given to an agent', format('select app.door(%L, ''aal2'', ''staff_do'', ''lead_assign'', %L)', test.id('staff:ag_admin'), jsonb_build_object('id', test.id('ag:partner'), 'owner', (select staff_id from app.agent_role where role = 'sales'))), 'not an active staff member');
select test.throws('nor a To do from the hub', format('select app.internal_action(%L, %L)', jsonb_build_object('action', 'todo.assign', 'target', jsonb_build_object('id', gen_random_uuid()), 'params', jsonb_build_object('staff_id', (select staff_id from app.agent_role where role = 'sales'))), test.id('staff:ag_admin')), 'assign a person');
select test.eq('no agent is in a staff list or count', (select string_agg(x, ',') from (values ('list', app.staff_list()), ('hub', app.internal_staff(200)), ('access', app.staff_access_view()), ('academy', app.learn_admin(test.id('staff:ag_admin')) -> 'progress')) v(x, j) where exists (select 1 from app.agent_role r where v.j::text like '%' || r.staff_id || '%')), null);
select test.ok('self-healing never reports as an agent', not app._agent_is(app.heal_reporter()));

-- ---------------------------------------------------------------- the page and the server's access
select test.eq('Sales see their own agent only', (select string_agg(x ->> 'role', ',') from jsonb_array_elements(app.agent_overview(test.id('staff:ag_sales')) -> 'roles') x), 'sales');
select test.eq('an Admin sees all five', jsonb_array_length(app.agent_overview(test.id('staff:ag_admin')) -> 'roles'), 5);
select test.throws('Sales cannot switch an agent', format('select app.agent_desk_do(%L, ''switch'', ''{"role":"sales","on":false}'')', test.id('staff:ag_sales')), 'administrators');
select test.eq('the server role calls only the runner and the page', (select string_agg(p.proname, ',' order by p.proname) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app' and p.proname ~ '^_?agent_' and has_function_privilege('service_role', p.oid, 'execute')), 'agent_desk_do,agent_op,agent_overview');
select app._agent_switch(role, false) from app.agent_role;
