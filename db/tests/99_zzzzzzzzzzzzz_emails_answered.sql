-- Every email a customer sends is answered like a form, and new leads are taken in a minute (REQ-142). The kit's own test covers the rules;
-- here: this business's own tables.
select test.suite('emails answered');
insert into zil.customers (id, email, name) values (test.id('em:cust'), 'cam@em-client.ca', 'Cam Client');
insert into zil.orders (id, number, token, tenant_id, customer_id, customer_name, status, total_cents, subtotal_cents, shipping_cents, tax_cents, shipping_address, province)
values (test.id('em:order'), 'Z-770011', md5('em:order'), (select id from zil.tenants where is_zillions limit 1), test.id('em:cust'), 'Cam Client', 'paid', 5000, 5000, 0, 0, '{}', 'ON');
create function pg_temp.mail(p_id text, p_from text, p_subject text, p_words text, p_more jsonb default '{}') returns text language sql as $$
  select app.inbound_mail_take(jsonb_build_object('message_id', p_id, 'from', p_from, 'name', 'Mia Mail', 'to', 'hello@site.example', 'subject', p_subject, 'body', p_words, 'words', p_words, 'received_at', now()) || p_more) $$;
create function pg_temp.lead(p_id text) returns uuid language sql as $$ select lead_id from app.inbound_mail where message_id = p_id $$;
create function pg_temp.note(p_id text) returns text language sql as $$ select string_agg(n.note, ' ') from zil.lead_notes n where n.lead_id = pg_temp.lead(p_id) $$;
-- the work of the agent of this kind, for one lead. A lead is taken after one minute
create function pg_temp.taken(p_id text) returns boolean language sql as $$ select exists (select 1 from app._agent_work('support') w where w.source = 'inbox' and split_part(w.ref, '@', 1) = 'lead:' || pg_temp.lead(p_id)) $$;

select test.eq('a stranger''s email is a new lead', pg_temp.mail('<em1>', 'new@em-mail.ca', 'A question', 'Do you work on Sundays?'), 'filed');
select test.eq('with their name, address and words', (select concat_ws('|', name, email, message, status, source) from app.lead where id = pg_temp.lead('<em1>')), 'Mia Mail|new@em-mail.ca|A question' || E'\n\n' || 'Do you work on Sundays?|new|email');
select test.ok('not taken in the first minute', not pg_temp.taken('<em1>'));
update app.lead set created_at = now() - interval '61 seconds' where id = pg_temp.lead('<em1>');
select test.ok('taken after it', pg_temp.taken('<em1>'));
select test.eq('the same email again changes nothing', pg_temp.mail('<em1>', 'new@em-mail.ca', 'A question', 'Do you work on Sundays?'), 'repeat');
update app.lead set status = 'contacted', last_contact_at = now() where id = pg_temp.lead('<em1>');
select pg_temp.mail('<em2>', 'new@em-mail.ca', 'Re: A question', 'And on Mondays?');
update app.lead set created_at = now() - interval '2 minutes' where id = pg_temp.lead('<em2>');
select test.ok('they write again after our answer: it is taken too', pg_temp.lead('<em2>') <> pg_temp.lead('<em1>') and pg_temp.taken('<em2>'));
select test.eq('a pitch gets no answer', pg_temp.mail('<em3>', 'sam@em-pitch.ca', 'SEO', 'First page of Google', '{"why": "pitch"}') || coalesce(pg_temp.lead('<em3>')::text, ''), 'set aside');
select test.eq('an email gives no consent to marketing', (select count(*) from app.contact_consent where email = 'new@em-mail.ca')::int, 0);
select pg_temp.mail('<em4>', 'cam@em-client.ca', 'Re: Z-770011', 'Can I change the time?');
select test.ok('a customer who names their own: the desk opens it', pg_temp.note('<em4>') like '%They name Z-770011. Open it first.');
select pg_temp.mail('<em5>', 'new@em-mail.ca', 'Z-770011', 'What was agreed?');
select test.ok('somebody else who names it is told nothing', pg_temp.note('<em5>') like '%tell them nothing about it%' and pg_temp.note('<em5>') not like '%Open it%');
select pg_temp.mail('<em6>', 'cam@em-client.ca', 'Hello', 'It is me');
select test.ok('without a number the desk sees which are theirs', pg_temp.note('<em6>') like '%Theirs: %Z-770011%');

-- somebody with a quote and no account is known by it
insert into zil.quotes (number, token, tenant_id, customer_name, email, lines, subtotal_cents) values ('Q-770022', md5('em:quote'), (select id from zil.tenants where is_zillions limit 1), 'Quinn Quote', 'quinn@em-quote.ca', '[]', 4000);
select test.eq('their quote is theirs', (select x.person from app._mail_items('Q770022', null) x), (select p.person from app._mail_people('quinn@em-quote.ca') p));
-- two forms of one day (0198)
create function pg_temp.form(p_words text) returns jsonb language sql as $$ select app.lead_create(jsonb_build_object('email', 'fay@em-form.ca', 'name', 'Fay Form', 'message', p_words)) $$;
create function pg_temp.words() returns text language sql as $$ select string_agg(message, ', ' order by message) from app.lead where email = 'fay@em-form.ca' $$;
select pg_temp.form('A question');
select test.ok('the same form pressed twice is one lead', not (pg_temp.form('A question') ->> 'new')::boolean and pg_temp.words() = 'A question');
select test.ok('other words are a lead of their own, and the first stays as it was', (pg_temp.form('B question') ->> 'new')::boolean and pg_temp.words() = 'A question, B question');
update app.lead set last_contact_at = now() where email = 'fay@em-form.ca';
select test.ok('and so is what they write after our answer', (pg_temp.form('B question') ->> 'new')::boolean);
