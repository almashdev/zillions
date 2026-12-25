-- 0131 e-Transfers accepted by hand (REQ-047). The pay address has no auto-deposit, so the buyer's bank asks for a security question and
-- we need the answer to take the money. Each order has its own answer: the order page shows it to the buyer, and Finance and Admin see it
-- on the order. A buyer whose bank kept another answer types it on the order page. Each transfer to accept is a To do with its order; it
-- closes when the money is recorded or the order ends. Nothing here marks an order paid.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- the buyer's own answer, kept only until the money is recorded
alter table zil.orders add column etransfer_answer text check (length(etransfer_answer) <= 60);

/** The answer this order's page gives the buyer: made from the order's secret link, so it is not stored and not in any email. */
create function app.order_answer(o zil.orders) returns text
language sql immutable set search_path = pg_catalog, pg_temp as $$
  select 'Z' || upper(left(encode(sha256(convert_to('etransfer:' || o.token, 'UTF8')), 'hex'), 7)) $$;

create or replace function app.order_pay_facts(p_token text) returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select i || jsonb_build_object('etransfer_answer', case when i ->> 'etransfer_email' is not null then app.order_answer(o) end)
    from zil.orders o cross join lateral (select app.order_invoice(o) i) x where o.token = p_token and length(p_token) >= 32 and o.status = 'new' $$;

/** One open To do for the money of an order: accept it (the buyer says it was sent) or look for it (nothing seen after the set days). */
create function app.order_etransfer_todo(o zil.orders, p_sent boolean) returns void
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  v_src text := 'etransfer_in:' || o.id; v_owed text := app.money(o.total_cents - o.paid_cents);
  v_title text := case when p_sent then 'Accept the e-Transfer of ' || v_owed || ' for order ' || o.number else 'Look for an e-Transfer of ' || v_owed || ' for order ' || o.number end;
  v_detail text := case when p_sent then 'The customer says it was sent. ' else 'Not seen yet, and the customer has a reminder. If it is not there, leave this open or cancel the order. ' end
    || 'Open the Interac email in our inbox and deposit it with the security answer on the order. When the money is in the bank account, record it on the order.';
begin
  if app.order_invoice(o) ->> 'etransfer_email' is null then return; end if;   -- a store's own order is paid to the store
  update app.todo set title = v_title, detail = v_detail, priority = 1, snoozed_until = null where source = v_src and done_at is null and p_sent;
  if not exists (select 1 from app.todo where source = v_src and done_at is null) then
    insert into app.todo (title, detail, priority, source, kind, role, url, object_id, due)
    values (v_title, v_detail, case when p_sent then 1 else 2 end, v_src, 'money', 'finance', '/staff/orders/' || o.id || '#payment', o.id::text, (now() at time zone 'America/Toronto')::date);
  end if;
end $$;

drop function app.order_etransfer_sent(text);
/** The buyer says the e-Transfer was sent, with the answer if it is not the one on the page. */
create function app.order_etransfer_sent(p_token text, p_answer text default null) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare o zil.orders; v_answer text := nullif(btrim(p_answer), '');
begin
  select * into o from zil.orders where token = p_token and length(p_token) >= 32 for update;
  if not found then raise exception 'This order could not be found.' using errcode = 'P0002'; end if;
  if o.status <> 'new' then return jsonb_build_object('ok', true, 'status', o.status); end if;
  if length(v_answer) > 60 then raise exception 'The security answer is too long (60 characters at most).' using errcode = '22023'; end if;
  if v_answer is not null then update zil.orders set etransfer_answer = v_answer where id = o.id; end if;
  -- asked once for each payment: a second part can be announced too
  if not exists (select 1 from zil.order_events where order_id = o.id and kind = 'etransfer_sent' and at >= coalesce((select max(y.at) from zil.payments y where y.order_id = o.id), '-infinity')) then
    insert into zil.order_events (order_id, kind, note) values (o.id, 'etransfer_sent', 'The customer says the e-Transfer of ' || app.money(o.total_cents - o.paid_cents) || ' was sent');
    insert into app.alert (staff_id, code, tier, title, body, url, grp)
    select s.id, 'etransfer_sent', 'normal', 'e-Transfer sent for order ' || o.number, o.customer_name || ' says ' || app.money(o.total_cents - o.paid_cents) || ' was sent. Accept it, then record it.', '/staff/orders/' || o.id, 'orders'
      from app.staff s where s.active and s.role in ('admin', 'finance');
    perform app.order_etransfer_todo(o, true);
    perform app.live_bump(array['orders', 'alerts']);
  end if;
  return jsonb_build_object('ok', true, 'status', o.status);
end $$;

select pg_temp.patch_fn('app.orders_unpaid_remind()'::regprocedure, $o$    perform app.email_enqueue('customer_etransfer_reminder',$o$, $n$    perform app.order_etransfer_todo(o, false);
    perform app.email_enqueue('customer_etransfer_reminder',$n$);

-- the To do closes when money is recorded, or when the order is paid or cancelled; the buyer's own answer goes then too
create function app.order_etransfer_seen() returns trigger
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  update app.todo set done_at = now() where source = 'etransfer_in:' || new.order_id and done_at is null;
  update zil.orders set etransfer_answer = null where id = new.order_id and etransfer_answer is not null;
  return null;
end $$;
create trigger order_etransfer_seen after insert on zil.payments for each row when (new.kind = 'payment') execute function app.order_etransfer_seen();
create function app.order_etransfer_over() returns trigger
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  update app.todo set done_at = now() where source = 'etransfer_in:' || new.id and done_at is null;
  new.etransfer_answer := null;
  return new;
end $$;
create trigger order_etransfer_over before update of status on zil.orders for each row when (old.status = 'new' and new.status <> 'new') execute function app.order_etransfer_over();

-- a payment is recorded only with the tick that says the money is in the bank (site, app and any other caller)
select pg_temp.patch_fn('app.order_payment(jsonb,uuid)'::regprocedure, $o$  if v_do = 'payment' then perform app.promo_lock$o$, $n$  if v_do = 'payment' and coalesce(p ->> 'accepted', '') <> 'on' then raise exception 'Accept the e-Transfer first. Then tick that the money is in the bank account.' using errcode = '22023'; end if;
  if v_do = 'payment' then perform app.promo_lock$n$);

-- Finance and Admin read the answer on an unpaid order; no other role and no agent does
select pg_temp.patch_fn('app.order_detail(uuid)'::regprocedure, $o$'refund_suggestion', app.refund_suggestion(o.id),$o$, $n$'refund_suggestion', app.refund_suggestion(o.id),
    'etransfer_answer', case when o.status = 'new' and app.money_role_ok() and app.order_invoice(o) ->> 'etransfer_email' is not null then coalesce(o.etransfer_answer, app.order_answer(o)) end,$n$);
select pg_temp.patch_fn('app._agent_view(text,jsonb)'::regprocedure, $o$when p_name = 'order' then v - 'refund_suggestion'$o$, $n$when p_name = 'order' then v - 'refund_suggestion' - 'etransfer_answer'$n$);

do $$
declare f text;
begin
  foreach f in array array['app.order_answer(zil.orders)', 'app.order_etransfer_todo(zil.orders,boolean)', 'app.order_etransfer_seen()', 'app.order_etransfer_over()', 'app.order_etransfer_sent(text,text)'] loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;
grant execute on function app.order_etransfer_sent(text, text) to service_role;

-- the city is settled (REQ-047); the street address is set on the server and never in this public repository
update zil.settings set value = jsonb_set(value, '{address}', '"Toronto, Ontario, Canada"'), updated_at = now() where key = 'invoice' and value ->> 'address' = 'Ontario, Canada';
update zil.settings set value = jsonb_set(value, '{footer_address}', '"Zillions, Toronto, Ontario, Canada"'), updated_at = now() where key = 'email' and value ->> 'footer_address' = 'Zillions, Ontario, Canada';

update app.schema_marker set version = 131, applied_at = now();
