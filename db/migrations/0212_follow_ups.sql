-- 0212 The emails that follow up (REQ-150): each one is raised by the moment it is about, once.
--   * a person who writes to our address or leaves an email in the chat hears that it arrived
--   * a form left unfinished gets one email with the link to finish it. The form was kept since 0127, but app.lead_opt held this email at
--     off and the tick threw the list away. It is commercial: only to a person who agreed to news and offers, behind the switch of Holiday greetings
--   * staff decline a request, or ask for what is missing, with a button on the lead
--   * money still owed on an order is asked for again on set days, and Finance reads once a day what is owed
--   * weeks after a delivery: would you like to order again (commercial, the same rules)
--   * a hot lead who is on the site now alerts its owner; a lead nobody took alerts again; a lead taken and left alone is a To do of its owner
--   * print shops read on Monday what is open, what is late and what they shipped
--   * staff email the customer from an order or a customer page; a receipt says how it was paid; new terms can name the day they start
-- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzz_follow_ups.sql
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare
  d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then
    raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120);
  end if;
  execute replace(d, p_old, p_new);
end $$;

update zil.settings set value = value || '{"finish_on": 1, "finish_minutes": 60, "repeat_minutes": 60, "repeat_times": 5, "hot_repeat_hours": 12}'::jsonb,
  label = 'Leads: when one nobody took raises an alert, and how often it repeats by day; how long before a hot lead alerts again; and forms left unfinished: 1 keeps them as leads (0 does not), after how many minutes, when the To do opens, how many days they are kept, and the email with the link to finish (1 sends it, to people who agreed to news and offers)' where key = 'lead';
update zil.settings set value = value || '{"owed_remind_days": [5, 10, 20, 30], "order_again_days": 60}'::jsonb where key = 'order';
update zil.settings set value = value || '{"our_number": ""}'::jsonb, label = label || '; and our own phone number, which staff may write in a message (once it is typed here, the number of somebody else is refused)' where key = 'texts';
-- the customer of a print shop's store reads this title too
update zil.notice_kind set title = 'A message from our team' where template = 'customer_message';

alter table app.lead add column alert_count integer not null default 0, add column hot_alerted_at timestamptz;
alter table zil.orders add column owed_base timestamptz, add column owed_reminds integer not null default 0, add column again_asked_at timestamptz;
alter table zil.terms_version add column effective_on date;

-- ---- commercial email: one place says who may get it ----
create function app.offer_may(p_email text) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select p_email is not null and coalesce((select enabled from app.greeting_settings where id), false) and app.greeting_address_ok() and app.text_stops_known() and app.greeting_may(p_email) and not app.person_only(p_email) $$;

-- ---- 1. it arrived ----
create function app.message_received_mail(p_email text, p_via text) returns boolean language plpgsql security definer set search_path = app, pg_temp as $$
declare v text := nullif(app.email_norm(p_email), '');
begin
  if v is null or not app.email_may_send(v, 'transactional') or app.person_only(v) or exists (select 1 from app.staff s where lower(s.email) = v)
    -- who works with us gets a person's answer, not this one
    or exists (select 1 from zil.print_shops s where lower(s.email) = v) or exists (select 1 from zil.print_shop_members s where lower(s.email) = v) or exists (select 1 from zil.blank_providers s where lower(s.order_email) = v)
    or exists (select 1 from app.sourcing_supplier s where lower(s.contact_email) = v) or exists (select 1 from zil.partners s where lower(s.email) = v) or exists (select 1 from zil.investors s where lower(s.email) = v) then return false; end if;
  -- ours: an address of our own domain never gets mail about writing to us
  if split_part(v, '@', 2) in (select split_part(lower(app.setting('email') ->> k), '@', 2) from unnest(array['from_address', 'reply_to', 'staff_address']) k) then return false; end if;
  if exists (select 1 from zil.email_jobs j where j.to_address = v and j.template in ('customer_message_received', 'customer_request_received') and j.created_at > now() - interval '1 day') then return false; end if;
  -- an address in the chat is only typed, never proven: a small cap of its own, so that it never uses up the one of the emails
  if not app.rate_check('message_received:' || p_via, case p_via when 'chat' then 40 else 200 end, '1 day') then return false; end if;
  -- no name in it: anyone can type one
  return app.email_enqueue('customer_message_received', v, jsonb_build_object('via', p_via), 'transactional', 'message_rx:' || v || ':' || (now() at time zone 'America/Toronto')::date) is not null;
end $$;
select pg_temp.patch_fn('app._mail_desk(text, jsonb)'::regprocedure, $o$  -- more than eight in one day: a person reads on$o$, $n$  -- a new message is acknowledged once, to the address that is proven to have sent it
  if v_today = 0 and m.proven and v_why is null and not coalesce((p ->> 'automated')::boolean, false) and m.subject !~* '^\s*(re|aw|fwd?|tr)\s*:' then perform app.message_received_mail(m.from_address, 'email'); end if;
  -- more than eight in one day: a person reads on$n$);
select pg_temp.patch_fn('app.chat_contact(text, jsonb)'::regprocedure, $o$  perform app.live_bump(array['messages']);$o$, $n$  -- an address left in the chat: they hear that we have it, at most two for one chat
  if v_email is not null and v_email is distinct from lower(c.email) and app.rate_check('chat_received:' || c.id, 2, '1 day') then perform app.message_received_mail(v_email, 'chat'); end if;
  perform app.live_bump(array['messages']);$n$);

-- ---- 2. the form left unfinished ----
select pg_temp.patch_fn('app.lead_opt(text)'::regprocedure, $o$p_key in ('finish_on', 'finish_minutes', 'claim_minutes') then 0$o$, $n$p_key = 'claim_minutes' then 0$n$);
select pg_temp.patch_fn('app.lead_opt(text)'::regprocedure, $o$when 'keep_days' then 90 end$o$, $n$when 'keep_days' then 90 when 'finish_on' then 1 when 'finish_minutes' then 60 end$n$);
create or replace function app.lead_quiet(p app.lead_who) returns boolean language sql stable security definer set search_path = app, pg_temp as $$ select not app.offer_may(p.email) $$;
-- a lead somebody took and left alone: one To do for its owner
create function app.lead_owner_todo() returns integer language plpgsql security definer set search_path = app, pg_temp as $$
declare l app.lead; n integer := 0; v_hours integer := coalesce((app.setting('lead') ->> 'waiting_hours')::integer, 24);
begin
  for l in select x.* from app.lead x join app.staff s on s.id = x.owner_id and s.active and s.suspended_at is null
            where x.status = 'new' and x.source <> 'unfinished_form' and x.last_contact_at is null and x.assigned_at between now() - interval '7 days' and now() - make_interval(hours => v_hours)
              and not exists (select 1 from app.todo t where t.source = 'lead:' || x.id and (t.done_at is null or t.created_at > x.assigned_at)) loop
    insert into app.todo (title, detail, kind, role, assignee_staff_id, url, source, object_id, priority)
    values (left('Answer the lead you took: ' || coalesce(l.name, l.email, l.phone, 'no name'), 160), 'You took it more than ' || v_hours || ' hours ago and nobody has answered it. Write or call, or give it to somebody else.', 'lead', 'sales', l.owner_id, '/staff/leads/' || l.id, 'lead:' || l.id, l.id::text, 2);
    n := n + 1;
  end loop;
  return n;
end $$;
create function app.lead_follow_job() returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare r jsonb := app.lead_follow(); m jsonb; n integer := 0;
begin
  for m in select * from jsonb_array_elements(r -> 'finish') loop
    if app.email_enqueue('customer_finish_request', m ->> 'to', jsonb_build_object('form', m ->> 'form', 'form_name', app.lead_form_name(m ->> 'form'), 'about', m ->> 'about'), 'marketing', 'finish:' || lower(m ->> 'to')) is not null then n := n + 1; end if;
  end loop;
  return (r - 'finish') || jsonb_build_object('finish', n, 'owners', app.lead_owner_todo());
end $$;

-- ---- 3. a person on the team writes: an answer to a request, and an email from a record ----
-- Somebody else's address or number stays out of an email or text: only theirs and ours may stand in it.
create function app.contact_out_error(p_body text, p_email text, p_phone text) returns text language plpgsql stable security definer set search_path = app, pg_temp as $$
declare t text := lower(coalesce(p_body, '')); k text; v_ours text[]; v_digits text := right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 10); v_number text := right(regexp_replace(coalesce(app.setting('texts') ->> 'our_number', ''), '\D', '', 'g'), 10);
begin
  select array_agg(distinct split_part(lower(a), '@', 2)) into v_ours from (select app.setting('email') ->> x as a from unnest(array['from_address', 'reply_to', 'staff_address']) x union select app.setting('site') ->> 'support_email') y where a like '%@%';
  select h[1] into k from regexp_matches(t, '([a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,})', 'g') h where h[1] <> lower(coalesce(p_email, '')) and split_part(h[1], '@', 2) <> all (coalesce(v_ours, '{}'))
     and h[1] !~ '(@\d+x\.[a-z]+|\.(png|jpe?g|gif|svg|webp|heic|tiff?|bmp|pdf|eps|psd|dst|docx?|xlsx?|csv|txt|zip|mp4|mov))$' limit 1;   -- logo@2x.png is a file
  if k is not null then return 'Take out ' || k || ': a message carries no address of somebody else.'; end if;
  -- without our own number in Settings nobody can tell it from somebody else's: then numbers are not looked at
  if v_number = '' then return null; end if;
  select h[1] into k from regexp_matches(t, '(?:^|[^0-9a-z])((?:\+?1[\s./-]{0,3})?\(?\d{3}\)?[\s./-]{1,3}\d{3}[\s./-]{1,3}\d{4})(?![0-9a-z])', 'g') h
   where right(regexp_replace(h[1], '\D', '', 'g'), 10) is distinct from v_digits and right(regexp_replace(h[1], '\D', '', 'g'), 10) is distinct from v_number limit 1;
  if k is not null then return 'Take out ' || btrim(k) || ': a message carries no phone number of somebody else.'; end if;
  return null;
end $$;
select pg_temp.patch_fn('app.lead_email_send(uuid, jsonb)'::regprocedure, $o$  perform pg_advisory_xact_lock($o$, $n$  if app.contact_out_error(v_subject || ' ' || v_body, v_to, (select phone from app.lead where id::text = v_id)) is not null then raise exception '%', app.contact_out_error(v_subject || ' ' || v_body, v_to, (select phone from app.lead where id::text = v_id)) using errcode = '22023'; end if;
  perform pg_advisory_xact_lock($n$);
select pg_temp.patch_fn('app.text_enqueue(jsonb, uuid)'::regprocedure, $o$  if not v_open then$o$, $n$  select case v_kind when 'order' then (select c.email from zil.orders o join zil.customers c on c.id = o.customer_id where o.id = v_id) else (select l.email from app.lead l where l.id = v_id) end into v_name;
  v_name := app.contact_out_error(v_body, v_name, v_phone);
  if v_name is not null then raise exception '%', v_name using errcode = '22023'; end if;
  if not v_open then$n$);

create function app.lead_answer(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare l app.lead; v_do text := p ->> 'do'; v_words text := btrim(replace(coalesce(p ->> 'words', ''), E'\r', '')); v_by date := nullif(p ->> 'reply_by', '')::date; v_today date := (now() at time zone 'America/Toronto')::date; v_err text;
begin
  if current_setting('app.staff_role', true) not in ('admin', 'sales', 'support') then raise exception 'Requests are answered by the people who work leads.' using errcode = '42501'; end if;
  if v_do is null or v_do not in ('decline', 'needs_info') then raise exception 'Choose an answer.' using errcode = '22023'; end if;
  select * into l from app.lead where id = (p ->> 'id')::uuid and app.lead_seen(owner_id) for update;
  if not found then raise exception 'That lead does not exist.' using errcode = '22023'; end if;
  if l.status not in ('new', 'contacted') then raise exception 'This lead is closed. Set its status to contacted to answer it.' using errcode = '22023'; end if;
  if l.kind in ('supplier', 'partner') then raise exception 'An application is answered on its own page, not here.' using errcode = '22023'; end if;
  if l.source = 'unfinished_form' then raise exception 'They did not send this form, so there is no request to answer. Write them an email.' using errcode = '22023'; end if;
  if l.email is null then raise exception 'This lead left no email address.' using errcode = '22023'; end if;
  if length(v_words) not between 10 and 1000 then raise exception '%', case v_do when 'decline' then 'Give the reason in 10 to 1,000 characters. They read it.' else 'Say what you need to know in 10 to 1,000 characters.' end using errcode = '22023'; end if;
  v_err := app.contact_out_error(v_words, l.email, l.phone);
  if v_err is not null then raise exception '%', v_err using errcode = '22023'; end if;
  if v_do = 'needs_info' and v_by is not null and v_by not between v_today + 1 and v_today + 60 then raise exception 'Choose a day to answer by from tomorrow to 60 days from now.' using errcode = '22023'; end if;
  if v_do = 'decline' and exists (select 1 from zil.quotes q where q.lead_id = l.id and q.status = 'sent') then raise exception 'A quote is out for this lead. Withdraw it first.' using errcode = '22023'; end if;
  if not app.email_may_send(l.email, 'transactional') then raise exception 'Email to this address does not arrive. Reach them another way.' using errcode = '22023'; end if;
  -- the key keeps a second tap to one email
  if app.email_enqueue(case v_do when 'decline' then 'customer_request_declined' else 'customer_request_needs_info' end, l.email, jsonb_strip_nulls(jsonb_build_object('first_name', split_part(coalesce(l.name, ''), ' ', 1), 'words', v_words,
       'reply_by', case when v_do = 'needs_info' then to_char(v_by, 'FMMonth FMDD, YYYY') end)), 'transactional', 'lead_answer:' || l.id || ':' || v_do || ':' || md5(v_words)) is null then
    if exists (select 1 from zil.email_jobs where dedupe_key = 'lead_answer:' || l.id || ':' || v_do || ':' || md5(v_words)) then return jsonb_build_object('ok', true, 'message', 'This was sent already.'); end if;
    raise exception 'They turned these emails off. Call them, or write from the Email box.' using errcode = '22023';
  end if;
  update app.lead set status = case v_do when 'decline' then 'lost' else 'contacted' end, owner_id = coalesce(owner_id, p_staff), assigned_at = coalesce(assigned_at, now()), last_contact_at = now(), updated_at = now(),
    next_on = case when v_do = 'decline' then null else coalesce(v_by, next_on) end where id = l.id;
  perform app.lead_say(l.id, p_staff, left(case v_do when 'decline' then 'Declined by email: ' else 'Asked by email: ' end || v_words, 2000));
  perform app.activity_add('emailed', 'lead', l.id::text, case v_do when 'decline' then 'A request was declined' else 'A lead was asked for more details' end, '/staff/leads/' || l.id, p_staff);
  return jsonb_build_object('ok', true);
end $$;

create function app.record_email(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare o zil.orders; c zil.customers; v_role text := current_setting('app.staff_role', true); v_body text := btrim(replace(coalesce(p ->> 'body', ''), E'\r', '')); v_err text; v_key text; v_sign text; v_brand jsonb;
begin
  if v_role not in ('admin', 'sales', 'support') and not (v_role in ('production', 'finance') and p ? 'order') then raise exception 'Your role does not write to customers here.' using errcode = '42501'; end if;
  if p ? 'order' then select * into o from zil.orders where id = (p ->> 'order')::uuid; if not found then raise exception 'That order does not exist.' using errcode = 'P0002'; end if; end if;
  select * into c from zil.customers where id = coalesce(o.customer_id, (p ->> 'customer')::uuid) and deleted_at is null;
  if not found then raise exception 'That customer does not exist.' using errcode = 'P0002'; end if;
  if length(v_body) not between 2 and 4000 then raise exception 'Write a message of 2 to 4,000 characters.' using errcode = '22023'; end if;
  v_err := app.contact_out_error(v_body, c.email, c.phone);
  if v_err is not null then raise exception '%', v_err using errcode = '22023'; end if;
  if not app.email_may_send(c.email, 'transactional') then raise exception 'Email to this address does not arrive. Reach them another way.' using errcode = '22023'; end if;
  if not app.rate_check('record_email:' || p_staff, 60, '1 hour') then raise exception 'That is a lot of emails in one hour. Wait a little, then send the next one.' using errcode = '22023'; end if;
  select split_part(name, ' ', 1) into v_sign from app.staff where id = p_staff;
  -- somebody who only ever bought in a print shop's store knows that store, not us
  if o.id is null and not exists (select 1 from zil.orders x join zil.tenants t on t.id = x.tenant_id where x.customer_id = c.id and t.is_zillions) then
    select app.tenant_brand(t) into v_brand from zil.orders x join zil.tenants t on t.id = x.tenant_id where x.customer_id = c.id order by x.created_at desc limit 1;
  end if;
  v_key := 'record_email:' || coalesce(o.id, c.id) || ':' || md5(v_body) || ':' || (now() at time zone 'America/Toronto')::date;
  if app.email_enqueue('customer_message', c.email, jsonb_strip_nulls(jsonb_build_object('first_name', split_part(coalesce(o.customer_name, c.name, ''), ' ', 1), 'about', case when o.id is null then 'your request' else 'order ' || o.number end,
       'order_token', o.token, '_brand', v_brand, 'message', v_body || E'\n\n' || coalesce(nullif(v_sign, ''), 'The team'))), 'transactional', v_key) is null then
    if exists (select 1 from zil.email_jobs where dedupe_key = v_key) then return jsonb_build_object('ok', true, 'message', 'This was sent already.'); end if;
    raise exception 'They turned these emails off. Call or text them.' using errcode = '22023';
  end if;
  if o.id is not null then insert into zil.order_events (order_id, kind, staff_id, note) values (o.id, 'note', p_staff, left('Emailed: ' || v_body, 2000)); end if;
  perform app.activity_add('emailed', case when o.id is null then 'customer' else 'order' end, coalesce(o.id, c.id)::text, case when o.id is null then 'Emailed a customer' else 'Emailed the customer of order ' || o.number end, case when o.id is null then '/staff/customers/' || c.id else '/staff/orders/' || o.id end, p_staff);
  perform app.live_bump(array['orders', 'activity']);
  return jsonb_build_object('ok', true);
end $$;
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    when 'staff_do:lead_email' then$o$, $n$    when 'staff_do:lead_answer' then return app.lead_answer(p, p_staff);
    when 'staff_do:record_email' then return app.record_email(p, p_staff);
    when 'staff_do:lead_email' then$n$);

-- ---- 4. money still owed ----
-- Since when it is owed, or null: an order that waits for nothing, one the customer does not know the new price of, one that has a problem open.
create function app.order_owed_since(o zil.orders) returns timestamptz language sql stable security definer set search_path = app, pg_temp as $$
  select case when app.order_unpaid(o) and app.order_due(o) > 0 and o.untold_from_cents is null and not app.order_replaced(o)
      and not exists (select 1 from zil.order_claims k where k.order_id = o.id and k.status not in ('resolved', 'declined')) then coalesce(o.price_changed_at, o.created_at) end $$;
-- Placed and never paid: nothing is owed yet, whatever the page says is still to pay.
create function app.order_never_paid(o zil.orders) returns boolean language sql immutable set search_path = app, pg_temp as $$ select o.status = 'new' and o.paid_cents = 0 $$;
create function app.order_said_sent(o zil.orders) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select exists (select 1 from zil.order_events e where e.order_id = o.id and e.kind = 'etransfer_sent' and e.at >= app.order_owed_since(o) and e.at >= coalesce((select max(y.at) from zil.payments y where y.order_id = o.id), '-infinity')) $$;
create function app.orders_owed_chase() returns integer language plpgsql security definer set search_path = app, pg_temp as $$
declare o zil.orders; v_base timestamptz; v_days integer[]; v_age integer; v_step integer; v_email text; n integer := 0;
begin
  select coalesce(array_agg(x::integer order by x::integer), '{}') into v_days from jsonb_array_elements_text(coalesce(app.setting('order') -> 'owed_remind_days', '[]')) x where x ~ '^\d{1,3}$' and x::integer > 0;
  if cardinality(v_days) = 0 then return 0; end if;
  for o in select * from zil.orders x where x.status not in ('cancelled', 'refunded') and x.total_cents > x.paid_cents and coalesce(x.price_changed_at, x.created_at) > now() - make_interval(days => v_days[cardinality(v_days)] + 4) order by x.created_at for update skip locked loop
    v_base := app.order_owed_since(o);
    continue when v_base is null or app.order_said_sent(o) or o.reminded_at > now() - interval '2 days';
    v_age := floor(extract(epoch from now() - v_base) / 86400);
    select count(*) into v_step from unnest(v_days) d where d <= v_age;
    -- a day that passed while nobody looked is not made up later
    continue when v_step = 0 or v_age > v_days[v_step] + 3 or v_step <= case when o.owed_base is not distinct from v_base then o.owed_reminds else 0 end;
    -- an order nobody paid anything for is reminded of once, and not when they bought again since
    continue when app.order_never_paid(o) and (v_step > 1 or exists (select 1 from zil.orders n where n.customer_id = o.customer_id and n.id <> o.id and n.created_at > o.created_at and n.paid_at is not null));
    select email into v_email from zil.customers where id = o.customer_id;
    continue when app.person_only(v_email);
    perform app.email_enqueue('customer_payment_due', v_email, app.order_email_vars(o) || jsonb_build_object('amount', app.money(app.order_due(o)), 'part_paid', case when o.paid_cents > 0 then app.money(o.paid_cents) end, 'started', o.status <> 'new', 'cancel', case when app.order_never_paid(o) then case when exists (select 1 from zil.quotes q where q.order_id = o.id) then 'reply' else 'page' end end), 'transactional',
      'owed:' || o.id || ':' || floor(extract(epoch from v_base)) || ':' || v_step);
    update zil.orders set owed_base = v_base, owed_reminds = v_step where id = o.id;
    n := n + 1;
  end loop;
  return n;
end $$;
create function app.orders_owed_digest() returns integer language plpgsql security definer set search_path = app, pg_temp as $$
declare v_n integer; v_sum bigint; v_rows jsonb;
begin
  with w as (select x.number, x.customer_name, app.order_due(x) as due, app.order_said_sent(x) as said, app.order_owed_since(x) as since, app.order_never_paid(x) as never from zil.orders x
              where x.status not in ('cancelled', 'refunded') and x.total_cents > x.paid_cents and x.created_at > now() - interval '1 year'),
  -- an order never paid is no debt; it is here only while the customer says the money was sent
  d as (select * from w where (said or not never) and since between now() - interval '90 days' and now() - interval '2 days')
  select count(*), coalesce(sum(due), 0), (select jsonb_agg(jsonb_build_object('number', y.number, 'name', y.customer_name, 'amount', app.money(y.due), 'days', floor(extract(epoch from now() - y.since) / 86400)::integer, 'said', y.said) order by y.since) from (select * from d order by since limit 20) y)
    into v_n, v_sum, v_rows from d;
  if v_n = 0 then return 0; end if;
  perform app.email_staff('staff_owed_digest', jsonb_build_object('count', v_n, 'total', app.money(v_sum), 'orders', v_rows), 'owed_digest:' || (now() at time zone 'America/Toronto')::date);
  return v_n;
end $$;

-- an order with a part paid stays in the customer's list however old it is: the reminder opens it
select pg_temp.patch_fn('app.customer_orders(uuid, text, uuid)'::regprocedure, $o$or o.price_changed_at is not null)$o$, $n$or o.price_changed_at is not null or o.paid_cents > 0)$n$);

-- ---- 5. order again ----
create function app.order_again_ask() returns integer language plpgsql security definer set search_path = app, pg_temp as $$
declare r record; n integer := 0; v_days integer := coalesce((app.setting('order') ->> 'order_again_days')::integer, 0);
begin
  if v_days < 1 then return 0; end if;
  for r in select o.id, o.token, o.number, o.customer_id, o.customer_name, c.email from zil.orders o join zil.customers c on c.id = o.customer_id and c.deleted_at is null and c.deletion_requested_at is null join zil.tenants t on t.id = o.tenant_id and t.is_zillions
            where o.status = 'delivered' and o.again_asked_at is null and app.order_owed(o) = 0
              and (select max(e.at) from zil.order_events e where e.order_id = o.id and e.to_status = 'delivered') between now() - make_interval(days => v_days + 7) and now() - make_interval(days => v_days)
              and not exists (select 1 from zil.orders x where x.customer_id = o.customer_id and x.id <> o.id and (x.created_at > o.created_at and x.status <> 'cancelled' or x.again_asked_at > now() - interval '90 days'))
              and not exists (select 1 from zil.order_claims k where k.order_id = o.id and k.status not in ('resolved', 'declined'))
              and not exists (select 1 from zil.order_reviews v where v.order_id = o.id and v.rating < 4)
              and not exists (select 1 from app.lead l where lower(l.email) = c.email and l.status in ('new', 'contacted') and l.created_at > o.created_at)
              and not exists (select 1 from zil.quotes q where lower(q.email) = c.email and q.status in ('draft', 'sent'))
              and jsonb_array_length(app.order_again(o.token) -> 'items') > 0 and app.offer_may(c.email)
            order by o.created_at limit 50 loop
    update zil.orders set again_asked_at = now() where id = r.id;
    if app.email_enqueue('customer_order_again', r.email, jsonb_build_object('first_name', split_part(r.customer_name, ' ', 1), 'order_number', r.number, 'order_token', r.token,
         'items', (select string_agg(i.quantity || ' x ' || i.product_name, ', ' order by i.created_at, i.id) from zil.order_items i where i.order_id = r.id)), 'marketing', 'order_again:' || r.id) is not null then n := n + 1; end if;
  end loop;
  return n;
end $$;

-- ---- 6. alerts that do not let go ----
select pg_temp.patch_fn('app.leads_unassigned_alert()'::regprocedure, $o$  if n > 0 then perform app.live_bump$o$, $n$  -- still nobody: again by day, every so many minutes, a set number of times
  if extract(hour from now() at time zone 'America/Toronto') between 8 and 20 then
    for l in select * from app.lead where owner_id is null and status = 'new' and source <> 'unfinished_form' and alerted_at < now() - make_interval(mins => greatest(coalesce((s ->> 'repeat_minutes')::integer, 60), 10))
              and alert_count < coalesce((s ->> 'repeat_times')::integer, 5) and created_at > now() - interval '3 days' for update skip locked loop
      insert into app.alert (staff_id, code, tier, title, body, url, grp)
      select st.id, 'lead_unassigned', 'urgent', 'A lead still waits for an owner', 'Nobody has taken this ' || replace(l.kind, '_', ' ') || ' lead. Open it and press Take this lead.', '/staff/leads/' || l.id, 'leads' from app.staff st
       where st.active and st.suspended_at is null and st.role in ('admin', 'sales', 'support');
      update app.lead set alerted_at = now(), alert_count = alert_count + 1 where id = l.id;
      n := n + 1;
    end loop;
  end if;
  if n > 0 then perform app.live_bump$n$);
-- asked again by the same person: the alerts start over
select pg_temp.patch_fn('app.lead_create(jsonb)'::regprocedure, $o$alerted_at = null, waiting_alerted_at = null, follow_up_at = null$o$, $n$alerted_at = null, alert_count = 0, waiting_alerted_at = null, follow_up_at = null$n$);
select pg_temp.patch_fn('app.quotes_tick()'::regprocedure, $o$alerted_at = null, waiting_alerted_at = null$o$, $n$alerted_at = null, alert_count = 0, waiting_alerted_at = null$n$);
create function app.leads_hot_alert() returns integer language plpgsql security definer set search_path = app, pg_temp as $$
declare l app.lead; h jsonb; n integer := 0;
begin
  for l in select * from app.lead x where x.status in ('new', 'contacted') and x.visitor is not null and x.created_at < now() - interval '1 hour' and exists (select 1 from app.visitor_signal v where v.visitor = x.visitor and v.at > now() - interval '15 minutes')
            and (x.hot_alerted_at is null or x.hot_alerted_at < now() - make_interval(hours => greatest(coalesce((app.setting('lead') ->> 'hot_repeat_hours')::integer, 12), 1))) for update skip locked loop
    h := app.lead_heat(l);
    continue when h ->> 'level' is distinct from 'hot';
    insert into app.alert (staff_id, code, tier, title, body, url, grp)
    select s.id, 'lead_hot', 'urgent', 'A hot lead is on the site now', left(coalesce(l.name, 'A lead') || ': ' || (select string_agg(w, ', ') from jsonb_array_elements_text(h -> 'why') w) || '. Write or call now.', 300), '/staff/leads/' || l.id, 'visitors' from app.staff s
     where s.active and s.suspended_at is null and case when exists (select 1 from app.staff y where y.id = l.owner_id and y.active and y.suspended_at is null) then s.id = l.owner_id else s.role in ('admin', 'sales') end;
    update app.lead set hot_alerted_at = now() where id = l.id;
    n := n + 1;
  end loop;
  if n > 0 then perform app.live_bump(array['alerts']); end if;
  return n;
end $$;

-- ---- 7. the week of a print shop ----
create function app.shop_week_mail(p_now timestamptz default now()) returns integer language plpgsql security definer set search_path = app, pg_temp as $$
declare s zil.print_shops; v_today date := (p_now at time zone 'America/Toronto')::date; v_rows jsonb; v_open integer; v_late integer; v_sent integer; v_earned bigint; n integer := 0;
begin
  if extract(isodow from v_today) <> 1 then return 0; end if;
  for s in select * from zil.print_shops where status = 'active' and not is_test loop
    select count(*), count(*) filter (where j.ship_due < v_today) into v_open, v_late from zil.fulfilment_jobs j where j.shop_id = s.id and j.status not in ('unrouted', 'shipped', 'delivered', 'cancelled');
    select count(*), coalesce(sum(j.payout_cents), 0) into v_sent, v_earned from zil.fulfilment_jobs j where j.shop_id = s.id and j.status in ('shipped', 'delivered') and j.shipped_at > p_now - interval '7 days';
    continue when v_open + v_sent = 0;
    select jsonb_agg(jsonb_build_object('number', x.number, 'item', x.item, 'pieces', x.quantity, 'ship_due', to_char(x.ship_due, 'FMMonth FMDD'), 'late', x.ship_due < v_today) order by x.ship_due nulls last, x.number) into v_rows
      from (select j.number, j.quantity, j.ship_due, app.job_item_text(i) as item from zil.fulfilment_jobs j join zil.order_items i on i.id = j.order_item_id where j.shop_id = s.id and j.status not in ('unrouted', 'shipped', 'delivered', 'cancelled') order by j.ship_due nulls last, j.number limit 15) x;
    if app.email_enqueue('shop_job_week', s.email, jsonb_build_object('shop_name', s.name, 'open', v_open, 'late', v_late, 'sent', v_sent, 'earned', app.money(v_earned), 'jobs_open', coalesce(v_rows, '[]'::jsonb)), 'transactional', 'shop_week:' || s.id || ':' || v_today) is not null then n := n + 1; end if;
  end loop;
  return n;
end $$;

-- ---- 8. who gets them, where they show, and two words more ----
select pg_temp.patch_fn('app.notify_class(text)'::regprocedure, $o$'staff_dispute_due', $o$, $n$'staff_dispute_due', 'staff_owed_digest', $n$);
select pg_temp.patch_fn('app.notify_allows(text, text, text)'::regprocedure, $o$'customer_etransfer_reminder', $o$, $n$'customer_etransfer_reminder', 'customer_payment_due', 'customer_message_received', $n$);
-- an answer a person waits for is never kept for a daily or weekly digest
select pg_temp.patch_fn('app.email_enqueue(text, text, jsonb, text, text)'::regprocedure, $o$      v_hold := coalesce($o$, $n$      v_hold := p_template not in ('customer_message_received', 'customer_request_declined', 'customer_request_needs_info', 'customer_message') and coalesce($n$);
-- the sender marks a reply that no person wrote, so that no machine answers it
select pg_temp.patch_fn('app.outbox_due(integer)'::regprocedure, $o$'fromName', o.from_name,$o$, $n$'fromName', o.from_name, 'template', o.template,$n$);
insert into zil.staff_alert_kind (template, code, roles, tier, grp, title, body, url) values
  ('staff_owed_digest', 'orders_owed', '{admin,finance}', 'normal', 'money', '{total} is still owed on orders', 'Open the unpaid orders and see who to ask.', '/staff/orders');
insert into zil.notice_kind (template, urgent, topic, title, body, link, text_body) values
  ('customer_payment_due', false, 'orders', '{amount} is still to pay', 'Order {order_number} waits for it. Pay on your order page.', '/account/orders/{order_number}', null),
  ('shop_job_week', false, 'orders', 'Your week at a glance', 'See your open jobs and when each one ships.', '/shop', null);
select pg_temp.patch_fn('app.order_settled(uuid, bigint, text, text, text, uuid)'::regprocedure, $o$'customer_payment_receipt', v_email, v_vars, $o$, $n$'customer_payment_receipt', v_email, v_vars || jsonb_build_object('method', case when p_method = 'card' then 'Card' else 'Interac e-Transfer' end), $n$);
select pg_temp.patch_fn('app.order_balance_paid(uuid, bigint, text, text, uuid)'::regprocedure, $o$jsonb_build_object('received', app.money(p_amount), $o$, $n$jsonb_build_object('received', app.money(p_amount), 'method', case when p_method = 'card' then 'Card' else 'Interac e-Transfer' end, $n$);
select pg_temp.patch_fn('app.terms_publish(jsonb, uuid)'::regprocedure, $o$v_n integer := 0;$o$, $n$v_n integer := 0; v_on date := nullif(p ->> 'effective_on', '')::date;$n$);
select pg_temp.patch_fn('app.terms_publish(jsonb, uuid)'::regprocedure, $o$  select coalesce(max(version), 0) + 1 into v_ver$o$, $n$  if v_on < (now() at time zone 'America/Toronto')::date then raise exception 'The day the terms start cannot be in the past.' using errcode = '22023'; end if;
  select coalesce(max(version), 0) + 1 into v_ver$n$);
select pg_temp.patch_fn('app.terms_publish(jsonb, uuid)'::regprocedure, $o$(audience, version, summary, url, published_by) values (v_aud, v_ver, left(v_sum, 600), coalesce(nullif(p ->> 'url', ''), '/terms'), p_staff)$o$, $n$(audience, version, summary, url, published_by, effective_on) values (v_aud, v_ver, left(v_sum, 600), coalesce(nullif(p ->> 'url', ''), '/terms'), p_staff, v_on)$n$);
select pg_temp.patch_fn('app.terms_publish(jsonb, uuid)'::regprocedure, $o$'audience', v_aud, 'version', v_ver)$o$, $n$'audience', v_aud, 'version', v_ver, 'starts', to_char(v_on, 'FMMonth FMDD, YYYY'))$n$);
select pg_temp.patch_fn('app.terms_admin()'::regprocedure, $o$'published_at', v.published_at,$o$, $n$'published_at', v.published_at, 'effective_on', v.effective_on,$n$);

revoke all on function app.offer_may(text), app.message_received_mail(text, text), app.lead_quiet(app.lead_who), app.lead_owner_todo(), app.lead_follow_job(), app.contact_out_error(text, text, text), app.lead_answer(jsonb, uuid), app.record_email(jsonb, uuid),
  app.order_owed_since(zil.orders), app.order_said_sent(zil.orders), app.order_never_paid(zil.orders), app.orders_owed_chase(), app.orders_owed_digest(), app.order_again_ask(), app.leads_hot_alert(), app.shop_week_mail(timestamptz) from public, anon, authenticated;
grant execute on function app.offer_may(text), app.message_received_mail(text, text), app.lead_owner_todo(), app.lead_follow_job(), app.contact_out_error(text, text, text), app.lead_answer(jsonb, uuid), app.record_email(jsonb, uuid),
  app.order_owed_since(zil.orders), app.order_said_sent(zil.orders), app.order_never_paid(zil.orders), app.orders_owed_chase(), app.orders_owed_digest(), app.order_again_ask(), app.leads_hot_alert(), app.shop_week_mail(timestamptz) to service_role;

update app.schema_marker set version = 212, applied_at = now();
