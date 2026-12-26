-- 0191 a To do goes to somebody who can finish it (REQ-037, REQ-051). Three could not be finished by anybody they were shown to: an account a customer
-- asked to delete (nothing removed it, though the site promises 30 days), a rewards kit to mail (it opened an Admin page) and a payout by e-Transfer
-- (Finance was told, only an Admin records it). And a number on Today opens the list it counts.
-- Test: 99_zzzzzzzzzzzzzz_todo_ends.sql.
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

-- ---- an account a customer asked to delete
-- What has to end first, in words: an order under way, a problem, money to give back, a kit to mail.
create function app.customer_remove_waits(p_customer uuid) returns text[] language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce(array_agg(w order by n, w), '{}') from (
    select 1 as n, 'Order ' || o.number || ' is not finished' as w from zil.orders o where o.customer_id = p_customer and (o.status not in ('delivered', 'cancelled', 'refunded'))
    union all select 2, 'Problem ' || k.number || ' is open' from zil.order_claims k join zil.orders o on o.id = k.order_id where o.customer_id = p_customer and k.status not in ('resolved', 'declined')
    union all select 3, 'Money goes back on order ' || o.number from zil.orders o where o.customer_id = p_customer and exists (select 1 from app.todo t where t.object_id = o.id::text and t.role = 'finance' and t.done_at is null)
    union all select 4, 'A rewards kit is still to be mailed' from zil.reward_kit_requests r where r.customer_id = p_customer and r.status = 'requested') x $$;

-- Removes the account and what identifies the person. Paid orders stay with the name and address on them, as the tax rules ask; so does "send me no news".
create function app.customer_remove(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare c zil.customers; v_waits text[]; v_gone text; v_leads uuid[]; v_chats uuid[]; v_who text; v_phone text; v_files text;
begin
  if not app.staff_role_in(array['admin', 'support']) then raise exception 'Support and Admin remove accounts.' using errcode = '42501'; end if;
  select * into c from zil.customers where id = (p ->> 'id')::uuid and deleted_at is null for update;
  if c.id is null then raise exception 'That customer does not exist.' using errcode = '22023'; end if;
  if c.deletion_requested_at is null then raise exception 'They have not asked for this. They ask in their account, under Updates.' using errcode = '22023'; end if;
  v_waits := app.customer_remove_waits(c.id);
  if v_waits <> '{}' then raise exception 'Finish this first: %.', array_to_string(v_waits, '. ') using errcode = '22023'; end if;
  v_gone := 'removed-' || c.id || '@account.invalid'; v_who := app.nwho('customer', c.email);
  -- a number says who wrote only while nobody else gave the same one (an office line, a slip of the finger)
  v_phone := case when not exists (select 1 from zil.customers x where x.phone = c.phone and x.id <> c.id and x.deleted_at is null)
    and not exists (select 1 from app.lead l where app.e164(l.phone) = c.phone and l.email is not null and lower(l.email) <> c.email)
    and not exists (select 1 from zil.print_shops s where app.e164(s.phone) = c.phone) then c.phone end;

  update app.contact_consent set status = 'withdrawn' where lower(email) = c.email and status <> 'withdrawn';
  perform app.email_suppress(c.email, 'unsubscribe');
  delete from zil.customer_sessions where customer_id = c.id;
  delete from zil.sign_in_tokens where lower(email) = c.email;
  delete from app.glance_phone where who in (v_who, 'customer:' || c.id);
  delete from app.payment_customer where party_id = c.id;
  delete from zil.push_device where customer_id = c.id;
  delete from zil.customer_notice where customer_id = c.id;
  delete from zil.notify_pref where who = v_who; delete from zil.notify_profile where who = v_who; delete from zil.notify_token where who = v_who;
  delete from zil.shared_carts where customer_id = c.id or lower(owner_email) = c.email;
  delete from zil.promo_codes where used_at is null and (email = c.email or reward_customer_id = c.id or gift_customer_id = c.id);
  update zil.promo_codes set email = null where email = c.email;
  delete from zil.reward_kit_requests where customer_id = c.id;
  delete from zil.reward_ledger where customer_id = c.id;
  delete from zil.customer_referral_codes where customer_id = c.id;
  delete from app.greeting_send where lower(email) = c.email;
  select coalesce(array_agg(x.id), '{}') into v_chats from app.chat_conversation x where lower(x.email) = c.email or x.email is null and app.e164(x.phone) = v_phone;
  delete from app.todo where source = any (select 'reply_unanswered:chat:' || x from unnest(v_chats) x);
  delete from app.chat_conversation where id = any (v_chats);
  delete from zil.unsubscribe_tokens where email = c.email;
  delete from app.lead_capture where lower(email) = c.email;
  delete from app.notification_outbox where lower(to_address) = c.email;
  delete from zil.email_jobs where lower(to_address) = c.email;
  if v_phone is not null then
    delete from zil.text_outbox where to_phone = v_phone;
    delete from app.phone_thread where phone = v_phone and not marketing_opt_out;
    delete from app.phone_message m using app.phone_thread t where t.id = m.thread_id and t.phone = v_phone;
    delete from app.phone_call m using app.phone_thread t where t.id = m.thread_id and t.phone = v_phone;
    delete from app.phone_note m using app.phone_thread t where t.id = m.thread_id and t.phone = v_phone;
  end if;
  select coalesce(array_agg(l.id), '{}') into v_leads from app.lead l where l.customer_id = c.id or lower(l.email) = c.email or l.email is null and app.e164(l.phone) = v_phone;
  -- files only they used are taken by the nightly clean-up; one that a paid order uses stays
  select coalesce(string_agg(d, ' '), '') into v_files from (select l.detail::text as d from app.lead l where l.id = any (v_leads)
    union all select concat_ws(' ', i.design_key, i.render_key) from zil.order_items i join zil.orders o on o.id = i.order_id where o.customer_id = c.id and o.paid_cents = 0) x;
  update app.stored_file set keep_until = now() where gone_at is null and strpos(v_files, key) > 0;
  delete from zil.lead_notes where lead_id = any (v_leads);
  update app.lead set status = case when status in ('new', 'contacted') then 'lost' else status end, name = null, email = null, phone = null, message = null, visitor = null, next_step = null, next_on = null, follow_up_at = null,
    detail = '{}', source_detail = '{}', updated_at = now() where id = any (v_leads);
  update zil.quotes set status = case when status in ('draft', 'sent') then 'withdrawn' else status end, customer_name = 'Account removed', email = v_gone, phone = null, note = null, updated_at = now() where lower(email) = c.email;
  update zil.order_reviews r set name = 'A customer' from zil.orders o where o.id = r.order_id and o.customer_id = c.id;
  -- an order nobody paid is no record for the books
  update zil.order_items i set design_key = null, render_key = null from zil.orders o where o.id = i.order_id and o.customer_id = c.id and o.paid_cents = 0;
  update zil.orders set customer_name = 'Account removed', shipping_address = jsonb_build_object('province', province), notes = null where customer_id = c.id and paid_cents = 0;
  -- the private order link in old emails shows the address: it ends
  update zil.orders set token = replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '') where customer_id = c.id;
  update app.todo set done_at = now() where done_at is null and (source = 'deletion:' || c.id or object_id = any (v_leads::text[]));
  update app.todo set done_at = now() where done_at is null and object_id in (select id::text from zil.quotes where email = v_gone);
  delete from app.alert where url in (select '/staff/quotes/' || id from zil.quotes where email = v_gone);
  delete from app.todo where done_at is not null and (object_id in (select id::text from zil.quotes where email = v_gone) or object_id = any (v_leads::text[]) or source like 'kit:%' and object_id not in (select id::text from zil.reward_kit_requests));
  update zil.customers set name = null, phone = null, notes = null, birthday = null, email = v_gone, email_verified = false, deleted_at = now(), updated_at = now() where id = c.id;

  perform app.email_enqueue('account_deleted', c.email, jsonb_build_object('name', coalesce(c.name, '')), 'transactional', 'account_deleted:' || c.id);
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'customer.removed', c.id::text, jsonb_build_object('asked_at', c.deletion_requested_at));
  perform app.live_bump(array['alerts', 'leads', 'quotes']);
  return jsonb_build_object('ok', true);
end $$;
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$    when 'staff_do:customer_note' then return app.customer_note_set(p);$o$,
  $n$    when 'staff_do:customer_note' then return app.customer_note_set(p);
    when 'staff_do:customer_remove' then return app.customer_remove(p, p_staff);$n$);
select pg_temp.patch_fn('app.customer_page(uuid)'::regprocedure, $o$'created_at', c.created_at,
    'orders'$o$, $n$'created_at', c.created_at,
    'removal', case when c.deletion_requested_at is not null then jsonb_build_object('asked_at', c.deletion_requested_at, 'waits', app.customer_remove_waits(c.id)) end,
    'orders'$n$);
-- the To do opens the person, and an address is no longer in the link
select pg_temp.patch_fn('app.customer_deletion(uuid,text)'::regprocedure, $o$'/staff/customers?q=' || c.email$o$, $n$'/staff/customers/' || c.id$n$);
update app.todo set url = '/staff/customers/' || object_id where source like 'deletion:%' and url like '/staff/customers?q=%';

-- ---- a rewards kit: Production mails it and presses Done
select pg_temp.patch_fn('app.customer_reward_kit(uuid,jsonb)'::regprocedure, $o$, ''), ''), '/admin/rewards', v_id::text$o$, $n$, ''), '') || '. Press Done once it is in the mail.', null, v_id::text$n$);
update app.todo set url = null, detail = detail || '. Press Done once it is in the mail.' where source like 'kit:%' and done_at is null and url = '/admin/rewards';
select pg_temp.patch_fn('app.staff_todo_act(jsonb,uuid)'::regprocedure, $o$    update app.todo set done_at = now() where id = t.id;$o$, $n$    update app.todo set done_at = now() where id = t.id;
    if t.source like 'kit:%' then update zil.reward_kit_requests set status = 'sent', sent_at = now() where id = t.object_id::uuid and status = 'requested'; end if;$n$);

-- ---- a payout by e-Transfer: an Admin records it on Payouts to banks
update app.todo_rule set role = 'admin', admin_only = 'Only an Admin records a payout sent by e-Transfer.' where src = 'payout';
update app.todo set role = 'admin' where done_at is null and role = 'finance' and source like 'payout:%';

-- ---- Today: a number opens the list it counts
select pg_temp.patch_fn('app.leads_list(jsonb)'::regprocedure, $o$or x.status = p ->> 'status')$o$, $n$or x.status = p ->> 'status'
                  or p ->> 'status' = 'unowned' and x.status = 'new' and x.owner_id is null
                  or p ->> 'status' = 'due' and x.status in ('new', 'contacted') and x.next_on <= (now() at time zone 'America/Toronto')::date
                    and (current_setting('app.staff_role', true) = 'admin' or x.owner_id::text = current_setting('app.staff_id', true)))$n$);
select pg_temp.patch_fn('app.staff_today(uuid)'::regprocedure, $o$and owner_id is null), 'url', '/staff/leads'$o$, $n$and owner_id is null), 'url', '/staff/leads?status=unowned'$n$);
select pg_temp.patch_fn('app.staff_today(uuid)'::regprocedure, $o$l.owner_id = p_staff)), 'url', '/staff/leads'$o$, $n$l.owner_id = p_staff)), 'url', '/staff/leads?status=due'$n$);

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app' and p.proname in ('customer_remove', 'customer_remove_waits') loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('revoke all on function %s from service_role', f);
  end loop;
end $$;

update app.schema_marker set version = 191, applied_at = now();
