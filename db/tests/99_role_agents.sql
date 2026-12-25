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
select test.ok('a chat it did not read gets no message', pg_temp.use('support', 'chat_reply', jsonb_build_object('id', '00000000-0000-4000-8000-00000000a9e1', 'message', 'Thanks for asking. We answer here.')) ->> 'message' like 'This item is not about%');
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
select test.eq('a lead of a colleague is not theirs to read', pg_temp.use('sales', 'lead', jsonb_build_object('id', test.id('ag:owned'))) #>> '{result,found}', 'false');
select test.ok('nor to write to', pg_temp.use('sales', 'lead_note', jsonb_build_object('id', test.id('ag:owned'), 'note', 'Hello there')) ->> 'message' like 'You have not read this record%');
select test.ok('a tool of another role is refused', pg_temp.use('sales', 'chat_reply', jsonb_build_object('id', test.id('ag:chat'), 'message', 'Hello from Sales.')) ->> 'message' like 'That tool is not one of yours%');
create temp table ag_q as select pg_temp.write('sales', 'quote_make', jsonb_build_object('lead', test.id('ag:quote'), 'lines', '[{"garment":"hoodie","garment_colour":"black","method":"screen_print","quantity":24,"colours":2,"print_on":["front"]}]'::jsonb)) as r;
select test.eq('the quote carries the site''s price', (select r #>> '{result,total_cents}' from ag_q), (select app._agent_price('{"garment":"hoodie","method":"screen_print","quantity":24,"colours":2}') ->> 'line_total_cents'));
select test.eq('and the site''s own words', (select r #>> '{result,lines,0,description}' from ag_q), 'Black hoodie, screen print, 2 ink colours, on front');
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
select test.ok('a problem the job still shows is not cleared', pg_temp.use('production', 'job_clear', jsonb_build_object('id', current_setting('ag.job'), 'note', 'The missing shirts arrived.')) ->> 'message' like 'The job does not show%');
select app.job_event(current_setting('ag.job')::uuid, 'step:blanks_received', 'shop', 'All here');
select test.ok('it clears the problem', pg_temp.write('production', 'job_clear', jsonb_build_object('id', current_setting('ag.job'), 'note', 'The missing shirts arrived.')) #>> '{result,ok}' = 'true');
select test.ok('the problem and its To do are closed', (select issue is null from zil.fulfilment_jobs where id = current_setting('ag.job')::uuid) and not exists (select 1 from app.todo where source like 'job:' || current_setting('ag.job') || ':%' and done_at is null));
select test.ok('what the shop reads is checked as a message', pg_temp.use('production', 'job_issue', jsonb_build_object('id', current_setting('ag.job'), 'kind', 'other', 'note', 'Call 416 555 0100 about it')) ->> 'message' like 'A message never carries%');
select test.ok('an agent does not say by itself that blanks arrived', pg_temp.use('production', 'job_blanks_in', jsonb_build_object('id', current_setting('ag.job'), 'note', 'They are here')) ->> 'message' ~ '(already answered|Only when a person)');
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
-- ---------------------------------------------------------------- the stricter rules (0106)
create function pg_temp.give(p_role text, p_source text, p_ref text, p_title text, p_detail text default null) returns void language plpgsql as $$
declare v jsonb;
begin
  update app.agent_item set status = 'cancelled' where role = p_role and status in ('queued', 'running');
  insert into app.agent_item (role, source, source_ref, title, detail, status, claimed_at) values (p_role, p_source, p_ref, p_title, p_detail, 'running', now()) returning jsonb_build_object('id', id, 'source', source) into v;
  insert into cur values (p_role, v) on conflict (role) do update set item = excluded.item;
end $$;
create function pg_temp.said(v jsonb) returns text language sql as $$ select coalesce(v ->> 'message', v ->> 'refused', 'went through') $$;
select test.ok('no engine function of the first version is left', (select pg_get_functiondef('app._agent_call(app.agent_role,app.agent_item,text,jsonb,boolean)'::regprocedure) ~ '_agent_opens' and pg_get_functiondef('app.agent_op(text,text,jsonb)'::regprocedure) ~ 'date_trunc\(''month''' ));
select test.eq('a message links to our own site only', (select sites from app.agent_setting), array['zillions.ink']);
select app._agent_seed(jsonb_build_object('roles', (select jsonb_agg(jsonb_build_object('role', role, 'label', label, 'brief', brief, 'preview_only', preview_only, 'tools', (select jsonb_agg(to_jsonb(t) - 'role') from app.agent_tool t where t.role = r.role))) from app.agent_role r),
  'rules', (select rules from app.agent_setting), 'banned', (select banned from app.agent_setting)));
select test.eq('and a new seed keeps that', (select sites from app.agent_setting), array['zillions.ink']);

-- a chat opens only the records of the person in it. Vera has an order of her own; the order of Orla is not hers
insert into zil.customers (id, email, name, phone) values (test.id('ag:vera'), 'vera-agent@example.test', 'Vera Visitor', '+14165550177');
insert into zil.orders (id, number, token, tenant_id, customer_id, customer_name, shipping_address, province, subtotal_cents, shipping_cents, tax_cents, total_cents, discount_cents, status, paid_cents, paid_at)
  select test.id('ag:veraorder'), 'ZAG-02', md5('ZAG-02'), id, test.id('ag:vera'), 'Vera Visitor', '{"line1":"9 Secret Lane","city":"Halifax","postal_code":"B3H 1A1","province":"NS"}', 'NS', 6000, 0, 0, 6000, 0, 'paid', 6000, now() from zil.tenants where is_zillions;
insert into app.chat_message (conversation_id, sender, body, at) values (test.id('ag:chat'), 'visitor', 'And where is my order?', now() - interval '15 minutes');
select pg_temp.give('support', 'inbox', 'chat:' || test.id('ag:chat') || '@777', 'Live chat waits for an answer', 'Chat id ' || test.id('ag:chat') || ': open it with chat.');
select pg_temp.use('support', 'chat', jsonb_build_object('id', test.id('ag:chat')));
select test.eq('a chat finds only the orders of its own person', (select string_agg(x ->> 'number', ',') from jsonb_array_elements(pg_temp.use('support', 'find_order', '{"q":"ZAG-0"}') #> '{result,orders}') x), 'ZAG-02');
select test.eq('and not by the number of another order', pg_temp.use('support', 'find_order', jsonb_build_object('q', current_setting('ag.number'))) #> '{result,orders}', '[]'::jsonb);
select test.eq('another order is not opened, nor one that does not exist, in the same words', array[pg_temp.use('support', 'order', jsonb_build_object('id', current_setting('ag.order'))) -> 'result', pg_temp.use('support', 'order', '{"id":"11111111-1111-4111-8111-111111111111"}') -> 'result'], array[app._agent_not_theirs(), app._agent_not_theirs()]);
select test.eq('nor its jobs, the lead or the report of somebody else', (select count(*) from unnest(array['order_jobs', 'lead', 'claim']) t where pg_temp.use('support', t, jsonb_build_object('id', case t when 'order_jobs' then current_setting('ag.order') when 'lead' then test.id('ag:contact')::text else '00000000-0000-4000-8000-00000000a9e1' end)) #>> '{result,found}' = 'false'), 3::bigint);
select test.eq('a customer list shows this person only', (select string_agg(x ->> 'email', ',') from jsonb_array_elements(pg_temp.use('support', 'find_customer', '{"q":"example.test","limit":50}') #> '{result,rows}') x), 'vera-agent@example.test');
select test.eq('the chat list too', (select string_agg(distinct x ->> 'id', ',') from jsonb_array_elements(pg_temp.use('support', 'chats', '{}') #> '{result,chats}') x), test.id('ag:chat')::text);
select test.ok('lists of other people are closed', pg_temp.said(pg_temp.use('support', t, '{}')) like 'This list shows other people%') from unnest(array['new_reviews', 'data_checks']) t;
select test.ok('a note on an order it could not open is refused', pg_temp.use('support', 'order_note', jsonb_build_object('id', current_setting('ag.order'), 'note', 'Hello')) ? 'refused');
create temp table ag_o as select pg_temp.use('support', 'order', jsonb_build_object('id', test.id('ag:veraorder'))) as r;
select test.eq('her own order opens', (select r #>> '{result,number}' from ag_o), 'ZAG-02');
select test.ok('without its private key, address, email or phone', (select r::text !~ '(token|Secret Lane|vera-agent|4165550177)' and strpos(r::text, md5('ZAG-02')) = 0 from ag_o));
select test.ok('a private link is not sent', pg_temp.said(pg_temp.use('support', 'chat_reply', jsonb_build_object('id', test.id('ag:chat'), 'message', 'Open https://zillions.ink/order/' || md5('ZAG-02')))) like '%private key%');
select test.ok('a link to another site is not sent', pg_temp.said(pg_temp.use('support', 'chat_reply', jsonb_build_object('id', test.id('ag:chat'), 'message', 'Open ' || b || ' and pay there'))) like 'A message links only%') from unnest(array['https://zillions-pay.example/x', 'zillions.ink.evil.test', 'http://203.0.113.5/pay', 'https:\\203.0.113.5\pay', U&'\043F\043B\0430\0442\0430.\0440\0444']) b;
select test.ok('a message by email to the same person about another record is refused in a chat', pg_temp.said(pg_temp.use('support', 'order_message', jsonb_build_object('id', test.id('ag:veraorder'), 'message', 'Your order is here.'))) like 'This item is not about%');
select test.ok('the answer with our own link goes out', pg_temp.write('support', 'chat_reply', jsonb_build_object('id', test.id('ag:chat'), 'message', 'Your order is paid. Read more at https://zillions.ink/help')) #>> '{result,ok}' = 'true');
update app.chat_conversation set status = 'closed' where id = test.id('ag:chat');
select pg_temp.give('support', 'inbox', 'chat:' || test.id('ag:chat') || '@778', 'Live chat waits for an answer', 'Chat id ' || test.id('ag:chat'));
select pg_temp.use('support', 'chat', jsonb_build_object('id', test.id('ag:chat')));
select test.eq('a closed chat gets no answer', pg_temp.said(pg_temp.use('support', 'chat_reply', jsonb_build_object('id', test.id('ag:chat'), 'message', 'Hello again to you.'))), 'This chat is closed.');

-- a problem report opens the order of the customer who reported it, and no other
insert into app.todo (title, source, role, object_id) values ('A customer reported a problem', 'claim:00000000-0000-4000-8000-00000000a9e1', 'support', '00000000-0000-4000-8000-00000000a9e1');
select pg_temp.give('support', 'todo', (select id::text from app.todo where source = 'claim:00000000-0000-4000-8000-00000000a9e1'), 'A customer reported a problem', 'To do id ' || (select id from app.todo where source = 'claim:00000000-0000-4000-8000-00000000a9e1') || ' Record: 00000000-0000-4000-8000-00000000a9e1.');
select test.ok('the To do and the report open', pg_temp.use('support', 'todo', jsonb_build_object('id', (select id from app.todo where source = 'claim:00000000-0000-4000-8000-00000000a9e1'))) #>> '{result,about}' = 'claim' and pg_temp.use('support', 'claim', '{"id":"00000000-0000-4000-8000-00000000a9e1"}') #>> '{result,number}' = 'C-SAMPLE');
select test.eq('another order stays closed', pg_temp.use('support', 'order', jsonb_build_object('id', current_setting('ag.order'))) -> 'result', app._agent_not_theirs());
select test.eq('the reported order opens', pg_temp.use('support', 'order', '{"id":"00000000-0000-4000-8000-00000000a9e1"}') #>> '{result,number}', 'ZAG-01');
select test.ok('a note for the person who decides', pg_temp.write('support', 'claim_note', '{"id":"00000000-0000-4000-8000-00000000a9e1","note":"One of four shirts. The proof matches."}') #>> '{result,ok}' = 'true');
select app.email_suppress('sample-agent@example.test', 'unsubscribe');
select test.ok('nobody who opted out gets a question', pg_temp.said(pg_temp.use('support', 'order_message', '{"id":"00000000-0000-4000-8000-00000000a9e1","message":"How many shirts are folded wrong?"}')) like 'This person asked us to stop%');
delete from app.email_suppression where address = 'sample-agent@example.test';
select test.ok('the customer of the report gets one', pg_temp.write('support', 'order_message', '{"id":"00000000-0000-4000-8000-00000000a9e1","message":"How many shirts are folded wrong?"}') #>> '{result,ok}' = 'true');

-- reviews and reminders
insert into zil.order_reviews (id, order_id, rating, name, comment) values (test.id('ag:review'), test.id('ag:veraorder'), 5, 'Vera V.', 'Great shirts, call me at 416 555 0177');
select pg_temp.give('support', 'routine', 'daily@test', 'Daily check');
select pg_temp.use('support', 'new_reviews', '{}');
select test.ok('a review with a number is for a person', pg_temp.said(pg_temp.use('support', 'review_publish', jsonb_build_object('id', test.id('ag:review')))) like 'This review holds%');
select test.ok('an honest one goes on the site', pg_temp.write('support', 'review_publish', '{"id":"00000000-0000-4000-8000-00000000a9e1"}') #>> '{result,ok}' = 'true');
update zil.order_reviews set status = 'hidden', comment = null where id = test.id('ag:review');
select test.eq('one that a person hid stays hidden', pg_temp.said(pg_temp.use('support', 'review_publish', jsonb_build_object('id', test.id('ag:review')))), 'A person decided on this review already.');

-- quotes: the site writes them, the agent sends only its own
insert into app.lead (id, kind, name, email, message, status, created_at) values
  (test.id('ag:q2'), 'quote', 'Quincy Two', 'quincy-agent@example.test', '24 shirts', 'new', now() - interval '30 minutes'), (test.id('ag:q3'), 'quote', 'Quora Three', 'quora-agent@example.test', '24 shirts', 'new', now() - interval '30 minutes');
create function pg_temp.line(p jsonb default '{}') returns jsonb language sql as $$ select jsonb_build_array('{"garment":"t-shirt","garment_colour":"navy","method":"dtg","quantity":24,"print_on":["front","back"],"size":"small"}'::jsonb || p) $$;
select pg_temp.give('sales', 'inbox', 'lead:' || test.id('ag:q2') || '@1', 'A quote request waits', 'Lead id ' || test.id('ag:q2'));
select pg_temp.use('sales', 'lead', jsonb_build_object('id', test.id('ag:q2')));
select test.ok('a line takes no words of the agent', pg_temp.said(pg_temp.use('sales', 'quote_make', jsonb_build_object('lead', test.id('ag:q2'), 'lines', pg_temp.line('{"description":"500 hoodies"}')))) like 'A line does not take: description%');
select test.ok('nor a colour of its own', pg_temp.said(pg_temp.use('sales', 'quote_make', jsonb_build_object('lead', test.id('ag:q2'), 'lines', pg_temp.line('{"garment_colour":"black, 500 pieces"}')))) like 'Choose the garment colour%');
select test.ok('nor a place', pg_temp.said(pg_temp.use('sales', 'quote_make', jsonb_build_object('lead', test.id('ag:q2'), 'lines', pg_temp.line('{"print_on":["see evil.test"]}')))) like 'Say where we print%');
select test.ok('a big order is for a person', pg_temp.said(pg_temp.use('sales', 'quote_make', jsonb_build_object('lead', test.id('ag:q2'), 'lines', pg_temp.line('{"quantity":501}')))) like 'More than 500%');
select test.ok('a quote for another person is refused', pg_temp.use('sales', 'quote_make', jsonb_build_object('lead', test.id('ag:q3'), 'lines', pg_temp.line())) ? 'refused');
create temp table ag_q2 as select pg_temp.write('sales', 'quote_make', jsonb_build_object('lead', test.id('ag:q2'), 'lines', pg_temp.line())) -> 'result' as r;
select test.eq('the words and the price come from the same choices', (select array[r #>> '{lines,0,description}', r #>> '{lines,0,quantity}', r ->> 'total_cents'] from ag_q2),
  array['Navy T-shirt, DTG print, size small, on front and back', '24', app._agent_price('{"garment":"t-shirt","method":"dtg","quantity":24,"places":2,"size":"small","shade":"colored"}') ->> 'line_total_cents']);
select pg_temp.use('sales', 'quote', jsonb_build_object('id', (select r ->> 'id' from ag_q2)));
update zil.quotes set discount_cents = 500 where id = (select (r ->> 'id')::uuid from ag_q2);
select test.ok('a quote that somebody changed is sent by a person', pg_temp.said(pg_temp.use('sales', 'quote_send', jsonb_build_object('id', (select r ->> 'id' from ag_q2)))) like 'Somebody changed this quote%');
update zil.quotes set discount_cents = 0 where id = (select (r ->> 'id')::uuid from ag_q2);
select pg_temp.finish('sales');
select pg_temp.give('sales', 'staff', null, 'Send the quote', 'Lead id ' || test.id('ag:q2') || ', lead id ' || test.id('ag:q3'));
select pg_temp.use('sales', 'lead', jsonb_build_object('id', x)), pg_temp.use('sales', 'lead_quotes', jsonb_build_object('lead', x)) from unnest(array[test.id('ag:q2'), test.id('ag:q3')]) x;
select pg_temp.use('sales', 'quote', jsonb_build_object('id', (select r ->> 'id' from ag_q2)));
select test.ok('a draft of an earlier run is not sent', pg_temp.said(pg_temp.use('sales', 'quote_send', jsonb_build_object('id', (select r ->> 'id' from ag_q2)))) like 'You send only a quote you made in this run%');
select test.ok('but an agent''s quote can be closed', pg_temp.write('sales', 'quote_close', jsonb_build_object('id', (select r ->> 'id' from ag_q2), 'reason', 'They want other sizes.')) #>> '{result,ok}' = 'true');
create temp table ag_draft as select app.quote_save(jsonb_build_object('lead', test.id('ag:q3'), 'lines', '[{"description":"Not finished","print_method":"dtf","quantity":4,"unit_cents":100,"setup_cents":0}]'::jsonb), test.id('staff:ag_sales')) ->> 'id' as id;
update app.lead set owner_id = null where id = test.id('ag:q3');
select pg_temp.use('sales', 'quote', jsonb_build_object('id', (select id from ag_draft)));
select test.ok('the draft of a colleague is neither sent nor closed', pg_temp.said(pg_temp.use('sales', 'quote_send', jsonb_build_object('id', (select id from ag_draft)))) like 'You send only%' and pg_temp.said(pg_temp.use('sales', 'quote_close', jsonb_build_object('id', (select id from ag_draft), 'reason', 'Old'))) like 'A person made this quote%');
select test.eq('it is still a draft', (select status from zil.quotes where id = (select id::uuid from ag_draft)), 'draft');

-- opt-outs, final states, three people at most
select app.email_suppress('quora-agent@example.test', 'unsubscribe');
select test.ok('a follow-up to somebody who unsubscribed is refused', pg_temp.said(pg_temp.use('sales', 'lead_message', jsonb_build_object('id', test.id('ag:q3'), 'message', 'Do you have a question for us?'))) like 'This person asked us to stop%');
insert into app.lead (id, kind, name, email, status, created_at) select test.id('ag:m' || g), 'quote', 'Mia ' || g, 'mia' || g || '-agent@example.test', 'contacted', now() from generate_series(1, 4) g;
select pg_temp.use('sales', 'leads', '{"status":"contacted","limit":50}');
select test.ok('a list opens nobody', pg_temp.said(pg_temp.use('sales', 'lead_message', jsonb_build_object('id', test.id('ag:m1'), 'message', 'Do you have a question for us?'))) like 'This item is not about%');
select pg_temp.use('sales', 'lead', jsonb_build_object('id', test.id('ag:m' || g))) from generate_series(1, 4) g;
select test.eq('three people get a message, the fourth waits for a person', (select string_agg(coalesce(pg_temp.write('sales', 'lead_message', jsonb_build_object('id', test.id('ag:m' || g), 'message', 'Do you have a question for us?')) #>> '{result,ok}', 'no'), ',' order by g) from generate_series(1, 4) g), 'true,true,true,no');
select pg_temp.give('sales', 'inbox', 'lead:' || test.id('ag:q3') || '@1', 'A quote request waits', 'Lead id ' || test.id('ag:q3'));
select pg_temp.use('sales', 'lead', jsonb_build_object('id', test.id('ag:q3')));
select test.ok('an answer to their own request still goes', pg_temp.write('sales', 'lead_message', jsonb_build_object('id', test.id('ag:q3'), 'message', 'Which colour do you want the shirts in?')) #>> '{result,ok}' = 'true');
select pg_temp.give('sales', 'staff', null, 'Look at these leads');
update app.lead set phone = '416 555 0188' where id = test.id('ag:m1');
insert into app.contact_consent (phone, brand_id, channel, status, basis) values ('+14165550188', 'zillions', 'text', 'withdrawn', 'express');
select pg_temp.use('sales', 'lead', jsonb_build_object('id', test.id('ag:m' || g))) from generate_series(1, 2) g;
select test.ok('a number that said stop gets no text', pg_temp.said(pg_temp.use('sales', 'lead_text', jsonb_build_object('lead', test.id('ag:m1'), 'body', 'Which colour do you want?'))) like 'This number asked us to stop%');
delete from app.contact_consent where phone = '+14165550188';
select test.ok('another one does', pg_temp.write('sales', 'lead_text', jsonb_build_object('lead', test.id('ag:m1'), 'body', 'Which colour do you want?')) #>> '{result,ok}' = 'true');
select test.ok('an open lead is marked lost', pg_temp.write('sales', 'lead_lost', jsonb_build_object('id', test.id('ag:m2'))) #>> '{result,ok}' = 'true');
select test.eq('a closed one does not change again', pg_temp.said(pg_temp.use('sales', 'lead_spam', jsonb_build_object('id', test.id('ag:m2')))), 'This lead is closed.');

-- To dos: only plain ones, nobody's, and never about money
insert into app.todo (id, title, role) values (test.id('ag:t1'), 'Call the paper supplier back', 'finance'), (test.id('ag:t2'), 'Approve the payout of this week', 'finance'), (test.id('ag:t3'), 'Sort the receipts', 'finance');
update app.todo set assignee_staff_id = test.id('staff:ag_admin') where id = test.id('ag:t3');
insert into app.todo (title, source, role) values ('An order went wrong', 'auto:refund_wait', 'finance');
select pg_temp.give('finance', 'staff', null, 'Close what is done and add the paper: $1,049.95 with 120.79 HST');
select pg_temp.use('finance', 'todo', jsonb_build_object('id', test.id('ag:t' || g))) from generate_series(1, 3) g;
select test.ok('an id in capitals is not read as another record', pg_temp.said(pg_temp.use('finance', 'todo_done', jsonb_build_object('id', (select upper(id::text) from app.todo where source = 'auto:refund_wait'), 'note', 'Done.'))) like 'Write the id exactly%');
select test.eq('a To do is closed when it is plain and free', (select string_agg(case when pg_temp.write('finance', 'todo_done', jsonb_build_object('id', test.id('ag:t' || g), 'note', 'Done.')) ? 'result' then 'yes' else 'no' end, ',' order by g) from generate_series(1, 3) g), 'yes,no,no');
-- a cost only in the person's own numbers
create function pg_temp.cost(p jsonb) returns text language sql as $$ select pg_temp.said(pg_temp.use('finance', 'expense_add', jsonb_build_object('spent_on', to_char(now() - interval '2 days', 'YYYY-MM-DD'), 'category', (select min(slug) from zil.expense_categories), 'vendor', 'Paper House') || p)) $$;
select test.ok('an amount nobody wrote is refused', pg_temp.cost('{"amount":"1049.90"}') like 'Use the amount%' and pg_temp.cost('{"amount":"1049.95","tax":"99"}') like 'Use the amount%');
select test.ok('the one in the request is taken', pg_temp.cost('{"amount":"1049.95","tax":"120.79"}') like 'Nothing changed yet%');
select pg_temp.use('finance', 'shops', '{"status":"applied"}');   -- its first statement: shop_statements has nothing to show yet
select test.ok('a statement of next month is refused', pg_temp.said(pg_temp.use('finance', 'shop_statement_make', jsonb_build_object('shop_id', test.id('ag:shop'), 'month', to_char(now() + interval '40 days', 'YYYY-MM-01')))) like 'Only this month%');
select test.ok('one of this month is made', pg_temp.write('finance', 'shop_statement_make', jsonb_build_object('shop_id', test.id('ag:shop'), 'month', to_char(now() at time zone 'America/Toronto', 'YYYY-MM-01'))) #>> '{result,ok}' = 'true');

-- print jobs: the person says that blanks arrived, and only while they are on their way
update zil.fulfilment_jobs set status = 'routed', issue = null, issue_note = null, shop_id = test.id('ag:shop') where id = current_setting('ag.job')::uuid;
select pg_temp.give('production', 'routine', 'daily@test', 'Daily check');
select pg_temp.use('production', 'job', jsonb_build_object('id', current_setting('ag.job')));
select test.ok('not in the daily check', pg_temp.said(pg_temp.use('production', 'job_blanks_in', jsonb_build_object('id', current_setting('ag.job'), 'note', 'They arrived.'))) like 'Only when a person%');
select test.ok('a job goes only to a shop that can take it', pg_temp.said(pg_temp.use('production', 'job_route', jsonb_build_object('id', current_setting('ag.job'), 'shop_id', test.id('ag:shop')))) ~ '(That shop cannot|You have not read)');
select pg_temp.use('production', 'shop', jsonb_build_object('id', test.id('ag:shop')));
select test.ok('nor to one we do not work with', pg_temp.said(pg_temp.use('production', 'job_route', jsonb_build_object('id', current_setting('ag.job'), 'shop_id', test.id('ag:shop')))) like 'That shop cannot%');
select test.ok('which gets no message either', pg_temp.said(pg_temp.use('production', 'shop_message', jsonb_build_object('id', test.id('ag:shop'), 'message', 'When does this job ship?'))) like 'This print shop does not work with us%');
update zil.print_shops set status = 'active' where id = test.id('ag:shop');
select test.ok('a shop of ours does', pg_temp.write('production', 'shop_message', jsonb_build_object('id', test.id('ag:shop'), 'message', 'When does this job ship?')) #>> '{result,ok}' = 'true');
select pg_temp.give('production', 'staff', null, 'The blanks of this job arrived', current_setting('ag.job'));
select pg_temp.use('production', 'job', jsonb_build_object('id', current_setting('ag.job')));
select test.ok('no blanks were ordered yet', pg_temp.said(pg_temp.use('production', 'job_blanks_in', jsonb_build_object('id', current_setting('ag.job'), 'note', 'They arrived.'))) like 'No blanks are on their way%');
update zil.fulfilment_jobs set status = 'blanks_ordered' where id = current_setting('ag.job')::uuid;
select test.ok('once ordered, they are marked', pg_temp.write('production', 'job_blanks_in', jsonb_build_object('id', current_setting('ag.job'), 'note', 'They arrived.')) #>> '{result,status}' = 'blanks_received');
select pg_temp.give('production', 'staff', null, 'Two shirts of this job are torn', current_setting('ag.job'));
select pg_temp.use('production', 'job', jsonb_build_object('id', current_setting('ag.job')));
select test.ok('a problem is recorded', pg_temp.write('production', 'job_issue', jsonb_build_object('id', current_setting('ag.job'), 'kind', 'damaged', 'note', 'Two shirts are torn.')) #>> '{result,ok}' = 'true');
select pg_temp.give('production', 'staff', null, 'Clear this problem', current_setting('ag.job'));
select pg_temp.use('production', 'job', jsonb_build_object('id', current_setting('ag.job')));
select test.ok('and cleared by a person, not by an agent', pg_temp.said(pg_temp.use('production', 'job_clear', jsonb_build_object('id', current_setting('ag.job'), 'note', 'All good now.'))) like 'The job does not show%');
select pg_temp.use('production', 'order', jsonb_build_object('id', current_setting('ag.order')));
select test.ok('no production without an approved proof', pg_temp.said(pg_temp.use('production', 'order_to_production', jsonb_build_object('id', current_setting('ag.order'), 'note', 'Ready'))) like 'Send a proof%');
-- the same writes on the normal path
update zil.settings set value = value || '{"required_before_production": false}' where key = 'proof';
select test.ok('with the proof settled the order moves on', pg_temp.write('production', 'order_to_production', jsonb_build_object('id', current_setting('ag.order'), 'note', 'Ready')) #>> '{result,status}' = 'in_production');
update zil.settings set value = value || '{"required_before_production": true}' where key = 'proof';
select test.ok('an order never moves back', pg_temp.use('production', 'order_to_production', jsonb_build_object('id', current_setting('ag.order'), 'note', 'Ready again')) ? 'refused');
update zil.fulfilment_jobs set status = 'routed', issue = null where id = current_setting('ag.job')::uuid;
update zil.blank_purchase_orders set status = 'cancelled' where job_id = current_setting('ag.job')::uuid;
update zil.print_shops set capabilities = '{dtf,dtg}' where id = test.id('ag:shop');
select pg_temp.use('production', 'shop', jsonb_build_object('id', test.id('ag:shop')));
select test.eq('a job goes to a shop that can take it', pg_temp.write('production', 'job_route', jsonb_build_object('id', current_setting('ag.job'), 'shop_id', test.id('ag:shop'))) #>> '{result,shop_id}', test.id('ag:shop')::text);
select test.ok('staff notes', pg_temp.write('production', 'order_note', jsonb_build_object('id', current_setting('ag.order'), 'note', 'The shop has the job.')) #>> '{result,ok}' = 'true');
select test.ok('and a To do for another role', pg_temp.write('production', 'todo_make', '{"title":"Call the customer back","detail":"About the size list","role":"support"}') #>> '{result,ok}' = 'true');
select pg_temp.give('support', 'routine', 'daily@test2', 'Daily check');
select pg_temp.use('support', 'data_checks', '{}');
select app.email_suppress('sample-agent@example.test', 'unsubscribe');
select test.ok('no reminder to somebody who opted out', pg_temp.said(pg_temp.use('support', 'remind_order', '{"id":"00000000-0000-4000-8000-00000000a9e1"}')) like 'This person asked us to stop%');
delete from app.email_suppression where address = 'sample-agent@example.test';
select test.ok('the others get theirs', pg_temp.write('support', 'remind_order', '{"id":"00000000-0000-4000-8000-00000000a9e1"}') #>> '{result,ok}' = 'true');
select pg_temp.give('support', 'inbox', 'lead:' || test.id('ag:m3') || '@1', 'A contact message waits', 'Lead id ' || test.id('ag:m3'));
select pg_temp.use('support', 'lead', jsonb_build_object('id', test.id('ag:m3')));
select test.ok('an advert is marked as spam', pg_temp.write('support', 'lead_spam', jsonb_build_object('id', test.id('ag:m3'))) #>> '{result,ok}' = 'true');
select pg_temp.give('sales', 'staff', null, 'Write up this lead and chat', test.id('ag:m4') || ' ' || test.id('ag:chat'));
select pg_temp.use('sales', 'lead', jsonb_build_object('id', test.id('ag:m4'))), pg_temp.use('sales', 'chat', jsonb_build_object('id', test.id('ag:chat')));
select test.ok('notes on both', pg_temp.write('sales', 'lead_note', jsonb_build_object('id', test.id('ag:m4'), 'note', 'Wants a call.')) #>> '{result,ok}' = 'true' and pg_temp.write('sales', 'chat_note', jsonb_build_object('id', test.id('ag:chat'), 'note', 'Same person.')) #>> '{result,ok}' = 'true');
select app._agent_switch(role, false) from app.agent_role;
