-- Five agents in place of one for every staff role (platform REQ-162, REQ-145, REQ-046). The kit's own tests cover the engine. Here: every
-- kind of work our agents had still belongs to exactly one agent, before Skye is on and after; the Admin desk does its plain work itself; who
-- wants to work with us, whose number it is, the prices an answer may name, and the work of growth.
select test.suite('five agents');
update app.agent_item set status = 'failed' where status in ('queued', 'running'); -- what the files before this one left
update app.agent_item set source_ref = source_ref || '-before', created_at = created_at - interval '2 days' where source = 'routine';
select app._agent_setup_make((select jsonb_object_agg(role, md5(role) || md5(role)) from app.agent_role where gone_to is null));
insert into app.academy_attempt (staff_id, section_id, correct, total, score_bps, passed, answers)
  select distinct r.staff_id, ps.section_id, 1, 1, 10000, true, '[]'::jsonb from app.agent_role r join app.academy_path p on app._agent_staff_role(r.role) = any (p.roles) join app.academy_path_section ps on ps.path_code = p.code;
select app._agent_switch(role, role <> 'growth') from app.agent_role where gone_to is null;
update app.agent_role set max_per_day = 500, max_per_hour = 120 where true;
select test.eq('the five, each with one key, and the Admin desk', (select string_agg(concat_ws(' ', team, name, role, gone_to, key_hash is not null), ', ' order by team nulls last) from app.agent_role),
  'customer_service Olivia support t, finance Victoria finance t, growth Skye growth t, operations Gordon production t, sales Felix sales t, admin production f');
select test.ok('no name is shown to customers', not exists (select 1 from app.agent_role where name_shown));
select test.eq('Skye works with an account of Sales', (select s.role from app.staff s join app.agent_role r on r.staff_id = s.id where r.role = 'growth'), 'sales');
create function pg_temp.op(p_role text, p_op text, p_args jsonb default '{}') returns jsonb language sql as $$ select app.agent_op(md5(k) || md5(k), p_op, p_args) from (select case p_role when 'admin' then 'production' else p_role end) x(k) $$;
create function pg_temp.at(p_hour int) returns timestamptz language sql as $$ select ((now() at time zone 'America/Toronto')::date + make_interval(hours => p_hour)) at time zone 'America/Toronto' $$;
create function pg_temp.call(p_role text, p_item uuid, p_tool text, p_args jsonb, p_yes boolean default false) returns jsonb language sql as $$ select pg_temp.op(p_role, 'call', jsonb_build_object('id', p_item, 'tool', p_tool, 'args', p_args, 'confirm', p_yes)) $$;
create function pg_temp.does(p_role text, p_item uuid, p_tool text, p_args jsonb) returns text language plpgsql as $$ -- preview, then confirm, as the runner does
declare v jsonb := pg_temp.call(p_role, p_item, p_tool, p_args); begin
  if v ? 'preview' then v := pg_temp.call(p_role, p_item, p_tool, p_args, true); end if;
  return case when v ? 'result' then 'done' else 'refused: ' || coalesce(v ->> 'message', v::text) end; end $$;
create function pg_temp.item(p_role text, p_source text, p_ref text, p_by uuid default null) returns uuid language sql as $$
  insert into app.agent_item (role, source, source_ref, kind, title, status, claimed_at, asked_by) values (p_role, p_source, p_ref, 'check', 'Five agents check', 'running', now(), p_by) returning id $$;

-- ---- one of each kind of work
create function pg_temp.an_order(p_key text, p_email text, p_phone text, p_status text, p_postal text, p_at timestamptz) returns void language sql as $$
  insert into zil.customers (id, email, name, phone) values (test.id('fz:c:' || p_key), p_email, 'Cam ' || p_key, p_phone);
  insert into zil.orders (id, number, token, tenant_id, customer_id, customer_name, shipping_address, province, subtotal_cents, shipping_cents, tax_cents, total_cents, discount_cents, status, paid_cents, paid_at, created_at)
    select test.id('fz:' || p_key), 'ZFA-' || p_key, md5('ZFA-' || p_key), id, test.id('fz:c:' || p_key), 'Cam ' || p_key, jsonb_build_object('line1', '1 Test St', 'city', 'Toronto', 'postal_code', p_postal, 'province', 'ON'), 'ON', 6000, 0, 0, 6000, 0, p_status,
      case p_status when 'new' then 0 else 6000 end, case when p_status <> 'new' then p_at end, p_at from zil.tenants where is_zillions;
  insert into zil.order_items (id, order_id, product_name, color, sizes, quantity, print_method, locations, specs, garment_unit_cents, decoration_unit_cents, setup_cents, unit_cents, line_total_cents)
    values (test.id('fz:i:' || p_key), test.id('fz:' || p_key), 'T-shirt', 'Black', '{"M":4}', 4, 'dtf', '{front}', '{}', 800, 700, 0, 1500, 6000) $$;
select pg_temp.an_order('paid', 'fz-paid@example.test', '+14165550121', 'paid', '', now() - interval '80 days'), pg_temp.an_order('open', 'fz-open@example.test', '+14165550122', 'new', 'M5V 2T6', now() - interval '2 hours'),
  pg_temp.an_order('came', 'fz-came@example.test', '+14165550123', 'delivered', 'M5V 2T6', now() - interval '20 days');
insert into zil.order_events (order_id, at, kind, from_status, to_status) values (test.id('fz:came'), now() - interval '9 days', 'status', 'shipped', 'delivered');
insert into zil.order_reviews (id, order_id, rating, name, created_at) values (test.id('fz:review'), test.id('fz:paid'), 5, 'Cam P.', now() - interval '90 days');
insert into zil.fulfilment_jobs (id, number, order_id, order_item_id, quantity, status, created_at) values (test.id('fz:job'), 'J-FZ', test.id('fz:paid'), test.id('fz:i:paid'), 4, 'unrouted', now() - interval '80 days');
insert into app.chat_conversation (id, name, email, last_visitor_at) values (test.id('fz:chat'), 'Vi Visitor', 'fz-vi@example.test', now() - interval '20 minutes');
insert into app.chat_message (conversation_id, sender, body, at) values (test.id('fz:chat'), 'ai', 'I do not know that one.', now() - interval '21 minutes'), (test.id('fz:chat'), 'visitor', 'Which print lasts longest on work shirts?', now() - interval '20 minutes');
insert into app.lead (id, kind, name, email, phone, message, status, created_at) values (test.id('fz:quote'), 'quote', 'Quin Quote', 'fz-quin@example.test', '+14165550124', '24 black hoodies with our logo', 'new', now() - interval '30 minutes'),
  (test.id('fz:contact'), 'contact', 'Cora Contact', 'fz-cora@example.test', '+14165550125', 'Do you print on tote bags?', 'new', now() - interval '30 minutes'),
  (test.id('fz:club'), 'partner', 'Paul Partner', 'fz-paul@example.test', '+14165550126', 'I want to buy shirts for our club', 'new', now() - interval '30 minutes'),
  (test.id('fz:idle'), 'quote', 'Ida Idle', 'fz-ida@example.test', null, 'Caps for our team', 'new', now() - interval '3 days');
insert into app.lead (id, kind, name, email, message, status, created_at, last_contact_at) values (test.id('fz:late'), 'quote', 'Fay Follow', 'fz-fay@example.test', '30 caps', 'contacted', pg_temp.at(12) - interval '9 days', pg_temp.at(12) - interval '5 days');
insert into zil.print_shops (id, slug, name, status, contact_name, email, phone, address, capabilities, service_provinces, capacity_per_day, created_at)
  values (test.id('fz:shop'), 'five-press', 'Five Press', 'applied', 'Sam Shop', 'fz-shop@example.test', '416-555-0127', '{}', '{dtf}', '{ON}', 50, now() - interval '1 hour');
set app.todo_strict = 'off'; -- what a person wrote has no kind of its own
insert into app.todo (id, title, priority, source, role, created_at) select test.id('fz:t:' || x.k), 'Five agents ' || x.k, 2, x.src, x.role, now() - interval '1 hour' from (values
  ('claim', 'claim:fz', null, 1), ('job', 'job:fz:1', null, 1), ('dispute', 'dispute:fz:1', null, 1), ('support', null, 'support', 1), ('sales', null, 'sales', 1), ('production', null, 'production', 1), ('finance', null, 'finance', 1), ('admin', null, 'admin', 1)) x(k, src, role, n);
reset app.todo_strict;
insert into app.payment_dispute (dispute_id, status, amount_cents, reason, evidence_due_at) values ('dp_five', 'needs_response', 6000, 'general', now() + interval '6 days');
insert into app.social_plan_post (id, month, channel, day, pillar, format, caption, status) select test.id('fz:post:' || x.st), date_trunc('month', d)::date, x.ch, d, 'product', 'photo', 'A first draft of this post.', x.st from (values ('draft', 'instagram', 1), ('approved', 'facebook', 0)) x(st, ch, n), lateral (select (now() at time zone 'America/Toronto')::date + x.n as d) y;

-- The work of today's agents (the change record, "Who took what"): the desk that has it, the agent that does it while every agent is on, and
-- while Gordon is off
create temp table fz_kinds (ref text, desk text, holder text, without_gordon text);
insert into fz_kinds values ('chat:' || test.id('fz:chat') || '@%', 'support', 'support', 'support'), ('lead:' || test.id('fz:contact') || '@%', 'support', 'support', 'support'), ('review:' || test.id('fz:review'), 'support', 'support', 'support'), ('order:' || test.id('fz:paid') || '@check-%', 'support', 'support', 'support'),
  ('lead:' || test.id('fz:quote') || '@%', 'sales', 'sales', 'sales'), ('lead:' || test.id('fz:club') || '@%', 'sales', 'production', 'sales'), ('job:' || test.id('fz:job'), 'production', 'production', 'production'), ('proofs@%', 'production', 'production', 'production'),
  ('shop:' || test.id('fz:shop') || '@%', 'admin', 'production', 'production'), (test.id('fz:t:claim')::text, 'support', 'support', 'support'), (test.id('fz:t:job')::text, 'production', 'production', 'production'), (test.id('fz:t:dispute')::text, 'finance', 'finance', 'finance'),
  (test.id('fz:t:support')::text, 'support', 'support', 'support'), (test.id('fz:t:sales')::text, 'sales', 'sales', 'sales'), (test.id('fz:t:production')::text, 'production', 'production', 'production'), (test.id('fz:t:finance')::text, 'finance', 'finance', 'finance'), (test.id('fz:t:admin')::text, 'admin', 'production', 'production');
create function pg_temp.has(p_ref text) returns text language sql as $$ -- each agent that gets it, once for each time
  select string_agg(coalesce(r.gone_to, r.role), ',' order by r.role) from app.agent_role r cross join lateral app._agent_work_for(r.role) w where w.ref like p_ref $$;
select test.eq('before the change, each kind of work had the desk on the list', (select string_agg(k.ref || ': ' || coalesce(x.desks, 'nobody'), ', ') from fz_kinds k cross join lateral (select string_agg(r.role, ',') as desks from app.agent_role r cross join lateral app._agent_work(r.role) w where w.ref like k.ref) x where x.desks is distinct from k.desk), null);
select test.eq('before Skye is on, each has exactly one agent', (select string_agg(ref || ': ' || coalesce(pg_temp.has(ref), 'nobody'), ', ') from fz_kinds where pg_temp.has(ref) is distinct from holder), null);
select app._agent_switch('growth', true);
select test.eq('with all five on too', (select string_agg(ref || ': ' || coalesce(pg_temp.has(ref), 'nobody'), ', ') from fz_kinds where pg_temp.has(ref) is distinct from holder), null);
select app._agent_switch('production', false);
select test.eq('a club that writes while Gordon is off waits for Felix', (select string_agg(ref || ': ' || coalesce(pg_temp.has(ref), 'nobody'), ', ') from fz_kinds where pg_temp.has(ref) is distinct from without_gordon), null);
select app._agent_switch('production', true);
select test.eq('the daily checks: finance, and the Admin desk', (select string_agg(r.role, ',' order by r.role) from app.agent_role r cross join lateral app._agent_work_for(r.role) w where w.ref like 'daily@%'), 'admin,finance');
select test.eq('a lead that did not answer: Felix', (select string_agg(r.role, ',') from app.agent_role r cross join lateral app._agent_follow_work(r.role, pg_temp.at(12)) w where w.detail like '%' || test.id('fz:late') || '%'), 'sales');

-- ---- who wants to work with us is no customer, whatever they typed
select test.eq('the form says who they are', (select string_agg(coalesce(app._agent_supply(l), 'a customer'), ', ' order by l.kind) from app.lead l where l.id in (test.id('fz:club'), test.id('fz:quote'))), 'a club, a school or a company that wants to send people to us for a share, a customer');
select test.ok('and the item tells Gordon', (select w.detail like 'They want to work with us: a club%' from app._agent_work_for('production') w where w.ref like 'lead:' || test.id('fz:club') || '@%'));
select pg_temp.item('production', 'inbox', 'lead:' || test.id('fz:club') || '@1') as i \gset
select pg_temp.call('production', :'i', 'lead', jsonb_build_object('id', test.id('fz:club')));
select test.eq('who can answer them', pg_temp.does('production', :'i', 'lead_message', jsonb_build_object('id', test.id('fz:club'), 'message', 'Good to hear from your club. How many members do you have, and who do we write to about the share?')), 'done');
select pg_temp.op('production', 'finish', jsonb_build_object('id', :'i', 'result', 'done', 'summary', 'Answered and asked for the next step.'));

-- ---- Olivia passes a visitor who wants a price to Felix, before she writes
select pg_temp.item('support', 'inbox', 'chat:' || test.id('fz:chat') || '@1') as i \gset
select test.ok('the chat goes to Felix', pg_temp.call('support', :'i', 'pass_to', '{"to": "sales", "why": "They want a price for work shirts and have ordered nothing yet."}') ? 'passed');
select id as j from app.agent_item where role = 'sales' and split_part(source_ref, '@', 1) = 'chat:' || test.id('fz:chat') and status = 'queued' \gset
update app.agent_item set status = 'running', claimed_at = now() where id = :'j';
select pg_temp.call('sales', :'j', 'chat', jsonb_build_object('id', test.id('fz:chat'))), pg_temp.call('sales', :'j', 'shop_facts', '{}');
select test.ok('our facts say at no charge, and never the other word', (pg_temp.call('sales', :'j', 'shop_facts', '{}') -> 'result')::text ~ 'at no charge' and (pg_temp.call('sales', :'j', 'shop_facts', '{}') -> 'result')::text !~* 'free (of|from)');
select test.ok('no message says that they can wait with paying', pg_temp.does('sales', :'j', 'chat_reply', jsonb_build_object('id', test.id('fz:chat'), 'message', 'Embroidery lasts longest. Please do not pay until we write.')) ~ 'refused');
select test.eq('Felix answers there', pg_temp.does('sales', :'j', 'chat_reply', jsonb_build_object('id', test.id('fz:chat'), 'message', 'Embroidery lasts longest on work shirts. How many do you need, and by when?')), 'done');
select test.eq('and finishes', pg_temp.op('sales', 'finish', jsonb_build_object('id', :'j', 'result', 'done', 'summary', 'Answered and asked for the count.')) ->> 'status', 'done');
select pg_temp.item('support', 'inbox', 'lead:' || test.id('fz:contact') || '@1') as i \gset
select test.ok('Skye writes to nobody, so she cannot take a person who waits', pg_temp.call('support', :'i', 'pass_to', '{"to": "growth", "why": "They ask about our posts."}') ? 'refused');
update app.agent_item set status = 'failed' where id = :'i';

-- ---- the Admin desk finishes plain work itself
select test.mk_staff('fz_admin', 'admin'), test.mk_staff('fz_sales', 'sales');
select pg_temp.item('admin', 'staff', null, test.id('staff:fz_admin')) as i \gset
select pg_temp.call('admin', :'i', 'leads', '{}'), pg_temp.call('admin', :'i', 'lead', jsonb_build_object('id', test.id('fz:idle'))), pg_temp.call('admin', :'i', 'team', '{}');
select test.eq('it gives a lead to a person', pg_temp.does('admin', :'i', 'lead_give', jsonb_build_object('id', test.id('fz:idle'), 'owner', test.id('staff:fz_sales'))), 'done');
select test.eq('who has it now', (select owner_id from app.lead where id = test.id('fz:idle')), test.id('staff:fz_sales'));
select test.throws('no decision on money can be set free', $$update app.agent_tool set preview = false where role = 'finance' and tool = 'shop_statement_make'$$, 'agent_tool_preview');
select pg_temp.op('admin', 'finish', jsonb_build_object('id', :'i', 'result', 'done', 'summary', 'Given to a person.'));

-- ---- whose number it is, and who serves them
select test.eq('a print shop: Gordon, however it wrote its number', (select role || ' ' || conv from app._agent_call_who('+14165550127')), 'production shop:' || test.id('fz:shop'));
select test.eq('an order: Olivia', (select role || ' ' || conv from app._agent_call_who('+14165550121')), 'support order:' || test.id('fz:paid'));
select test.eq('an order that is not paid: Olivia', (select role || ' ' || conv from app._agent_call_who('+14165550122')), 'support order:' || test.id('fz:open'));
select test.eq('a quote request: Felix', (select role || ' ' || conv from app._agent_call_who('+14165550124')), 'sales lead:' || test.id('fz:quote'));
select test.eq('a question: Olivia', (select role || ' ' || conv from app._agent_call_who('+14165550125')), 'support lead:' || test.id('fz:contact'));
select test.eq('a club: Gordon', (select role || ' ' || conv from app._agent_call_who('+14165550126')), 'production lead:' || test.id('fz:club'));
select test.eq('an unknown number: nobody', (select count(*) from app._agent_call_who('+14165550199')), 0::bigint);
update app.agent_item set status = 'failed' where status in ('queued', 'running'); -- nobody is on them now
select app._agent_call_steps(jsonb_build_object('event_id', test.id('fz:call'), 'phone', '+14165550124', 'ended_at', now() - interval '3 minutes', 'summary', 'They want 24 hoodies by the end of the month.', 'steps', jsonb_build_array('Send them a quote for 24 hoodies'))) as r \gset
select test.eq('what was agreed in a call is work', (:'r')::jsonb - 'item', '{"taken": true}'::jsonb);
select test.ok('for Felix, with the lead', exists (select 1 from app.agent_item where number = (:'r')::jsonb ->> 'item' and role = 'sales' and detail like '%' || test.id('fz:quote') || '%'));

-- ---- the prices an answer may name, and what the website said
select test.eq('each token has a value', (select string_agg(token, ', ') from app._agent_tokens() where nullif(btrim(value), '') is null), null);
select test.eq('as a customer reads it', (select string_agg(value, ', ' order by token) from app._agent_tokens() where token in ('quote_open', 'shipping')), format('%s days, $%s', app.setting('quote') ->> 'valid_days', (app.setting('shipping') ->> 'flat_cents')::int / 100));
select test.ok('the website''s own answers are read', exists (select 1 from app._agent_site_said(now() - interval '1 hour') s where s.ref = test.id('fz:chat')::text and s.body = 'I do not know that one.') and not exists (select 1 from app._agent_site_said(now() - interval '1 hour') s where s.body like 'Which print%'));

-- ---- growth: in the morning, and once
create function pg_temp.grows(p_role text, p_hour int) returns text language sql as $$ select string_agg(kind, ', ' order by kind) from app._agent_growth_work(p_role, pg_temp.at(p_hour)) where kind <> 'social' $$;
select test.eq('the leads of the week, and the order nobody asked for a review', pg_temp.grows('growth', 9), 'leads, review_asks');
select test.ok('the one that waits longest', exists (select 1 from app._agent_growth_work('growth', pg_temp.at(9)) where ref = 'order:' || test.id('fz:came') || '@review'));
select test.eq('not for others', pg_temp.grows('support', 9), null);
select test.eq('not at night', pg_temp.grows('growth', 3), null);
select test.eq('the drafts from Tuesday on', (select string_agg(extract(isodow from d.at at time zone 'America/Toronto')::text, ',' order by d.at) from (select pg_temp.at(9) + n * interval '1 day' as at from generate_series(-3, 3) n) d where not exists (select 1 from app._agent_growth_work('growth', d.at) where kind = 'social')), '1');
select pg_temp.item('growth', 'routine', 'order:' || test.id('fz:came') || '@review') as i \gset
select test.eq('Skye asks Olivia for the review, and writes to nobody', pg_temp.does('growth', :'i', 'todo_make', jsonb_build_object('role', 'support', 'title', 'Ask the customer for a review', 'detail', 'The order arrived and no request went out.')), 'done');
select pg_temp.op('growth', 'finish', jsonb_build_object('id', :'i', 'result', 'done', 'summary', 'Asked Support.'));
select test.eq('each order once', (select count(*) from app._agent_growth_work('growth', pg_temp.at(9)) where ref = 'order:' || test.id('fz:came') || '@review'), 0::bigint);
select pg_temp.item('growth', 'routine', 'leads:2031-01') as i \gset
select test.ok('it reads the leads by source', jsonb_typeof(pg_temp.call('growth', :'i', 'lead_dashboard', '{"range": "7"}') -> 'result') = 'object');
select pg_temp.call('growth', :'i', 'social_drafts', '{}'), pg_temp.call('growth', :'i', 'social_draft', jsonb_build_object('id', test.id('fz:post:draft'))), pg_temp.call('growth', :'i', 'social_draft', jsonb_build_object('id', test.id('fz:post:approved')));
select test.eq('it betters a draft', pg_temp.does('growth', :'i', 'social_edit', jsonb_build_object('id', test.id('fz:post:draft'), 'caption', 'Work shirts with your logo, sewn to last. Ask for a quote on our website.')), 'done');
select test.eq('which stays a draft', (select status || ': ' || caption from app.social_plan_post where id = test.id('fz:post:draft')), 'draft: Work shirts with your logo, sewn to last. Ask for a quote on our website.');
select test.ok('an approved post stays as the person left it', pg_temp.does('growth', :'i', 'social_edit', jsonb_build_object('id', test.id('fz:post:approved'), 'caption', 'Another text for this post.')) ~ 'decided about this post already' and (select caption from app.social_plan_post where id = test.id('fz:post:approved')) = 'A first draft of this post.');
update app.agent_item set status = 'failed' where id = :'i';

-- ---- nothing here is open to a browser, and the website's role calls only the two entries
select test.eq('our own functions are closed', (select string_agg(p.proname, ', ') from pg_proc p where p.pronamespace = 'app'::regnamespace and p.proname in ('_agent_supply', '_agent_tokens', '_agent_site_said', '_agent_call_who', '_agent_growth_work')
  and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('service_role', p.oid, 'execute') or not p.prosecdef or not exists (select 1 from unnest(p.proconfig) c where c like 'search_path=%'))), null);
