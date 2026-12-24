-- 0096: an unpaid order tells its buyer how to pay, and the order page shows the whole way from order to door.
-- While cards are off a buyer pays by Interac e-Transfer, but the steps never showed: app.order_invoice_by_token answered
-- nothing for an unpaid order, and the page (site and app) read the steps from it. An unpaid order now has its invoice (with the
-- balance owing), the steps go to the buyer by email at once, one reminder follows, the buyer can say the e-Transfer was sent
-- or cancel while nothing is paid, and the account lists the order. Also: the same cart sent twice makes one order, an order
-- can be put in the cart again, artwork can be added from the order page, and app.order_progress feeds the timeline.
-- Backward compatible: new functions, one wider read, two new emails.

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

-- ------------------------------------------------------------------ the invoice of an unpaid order
create or replace function app.order_invoice_by_token(p_token text) returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select app.order_invoice(o) from zil.orders o where o.token = p_token and length(p_token) >= 32 $$;

-- the account lists what waits for a payment too (30 days), so the way to pay is never lost with a closed tab
create or replace function app.customer_orders(p_customer uuid, p_number text default null) returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce(jsonb_agg(app.order_json(o) order by o.created_at desc), '[]'::jsonb) from zil.orders o
  where o.customer_id = p_customer and (o.status <> 'new' or o.created_at > now() - interval '30 days') and (p_number is null or o.number = p_number) $$;

-- ------------------------------------------------------------------ pay by e-Transfer
create function app.order_etransfer_vars(o zil.orders) returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select app.order_email_vars(o) || jsonb_build_object('amount', app.money(greatest(o.total_cents - o.paid_cents, 0)), 'part_paid', case when o.paid_cents > 0 then app.money(o.paid_cents) end, 'etransfer_email', i ->> 'etransfer_email', 'contact', i ->> 'contact')
    from (select app.order_invoice(o) i) x $$;

/** Called when an order is made while cards are off: the steps by email, once per order. */
create function app.order_etransfer_tell(p_order uuid) returns void
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare o zil.orders;
begin
  select * into o from zil.orders where id = p_order and status = 'new' for update;
  if not found or exists (select 1 from zil.order_events where order_id = o.id and kind = 'etransfer_told') then return; end if;
  insert into zil.order_events (order_id, kind, note) values (o.id, 'etransfer_told', 'e-Transfer steps sent to the customer');
  perform app.email_enqueue('customer_etransfer_steps', (select email from zil.customers where id = o.customer_id), app.order_etransfer_vars(o), 'transactional', 'etransfer:' || o.id);
end $$;

/** The buyer says the e-Transfer was sent: noted on the order, and Finance and Admin get an alert to look for it. */
create function app.order_etransfer_sent(p_token text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare o zil.orders;
begin
  select * into o from zil.orders where token = p_token and length(p_token) >= 32 for update;
  if not found then raise exception 'This order could not be found.' using errcode = 'P0002'; end if;
  if o.status <> 'new' then return jsonb_build_object('ok', true, 'status', o.status); end if;
  -- asked once for each payment: a second part can be announced too
  if not exists (select 1 from zil.order_events where order_id = o.id and kind = 'etransfer_sent' and at >= coalesce((select max(y.at) from zil.payments y where y.order_id = o.id), '-infinity')) then
    insert into zil.order_events (order_id, kind, note) values (o.id, 'etransfer_sent', 'The customer says the e-Transfer of ' || app.money(o.total_cents - o.paid_cents) || ' was sent');
    insert into app.alert (staff_id, code, tier, title, body, url, grp)
    select s.id, 'etransfer_sent', 'normal', 'e-Transfer sent for order ' || o.number, o.customer_name || ' says ' || app.money(o.total_cents - o.paid_cents) || ' was sent. Record it when it arrives.', '/staff/orders/' || o.id, 'orders'
      from app.staff s where s.active and s.role in ('admin', 'finance');
    perform app.live_bump(array['orders', 'alerts']);
  end if;
  return jsonb_build_object('ok', true, 'status', o.status);
end $$;

/** The buyer cancels an order nothing was paid on. */
create function app.order_cancel_unpaid(p_token text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare o zil.orders;
begin
  select * into o from zil.orders where token = p_token and length(p_token) >= 32 for update;
  if not found then raise exception 'This order could not be found.' using errcode = 'P0002'; end if;
  if o.status = 'cancelled' then return jsonb_build_object('ok', true); end if;
  if o.status <> 'new' or o.paid_cents > 0 then raise exception 'This order is paid. Write to us and we will help.' using errcode = '22023'; end if;
  if exists (select 1 from zil.order_events where order_id = o.id and kind = 'etransfer_sent') then
    raise exception 'You told us the e-Transfer was sent. Write to us to cancel, so the money comes back to you.' using errcode = '22023'; end if;
  if exists (select 1 from zil.quotes where order_id = o.id) then raise exception 'This order came from your quote. Write to us to change or cancel it.' using errcode = '22023'; end if;
  update zil.orders set status = 'cancelled' where id = o.id;
  insert into zil.order_events (order_id, kind, from_status, to_status, note) values (o.id, 'status', 'new', 'cancelled', 'Cancelled by the customer before paying');
  perform app.live_bump(array['orders']);
  return jsonb_build_object('ok', true);
end $$;

update zil.settings set value = value || '{"etransfer_remind_days": 2}' where key = 'order';
create or replace function app.orders_unpaid_remind() returns integer
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare o zil.orders; n integer := 0; v_email text; v_days integer := coalesce((app.setting('order') ->> 'etransfer_remind_days')::integer, 2);
begin
  -- a card checkout left unpaid for an hour
  for o in select * from zil.orders x where status = 'new' and reminded_at is null and created_at between now() - interval '24 hours' and now() - interval '1 hour'
      and not exists (select 1 from zil.order_events e where e.order_id = x.id and e.kind = 'etransfer_told') for update skip locked loop
    perform app.email_enqueue('customer_continue_order', (select email from zil.customers where id = o.customer_id), app.order_email_vars(o), 'transactional', 'continue:' || o.id);
    update zil.orders set reminded_at = now() where id = o.id;
    n := n + 1;
  end loop;
  -- an e-Transfer that did not come after the set days, unless the buyer said it was sent
  for o in select * from zil.orders x where status = 'new' and reminded_at is null and created_at between now() - make_interval(days => v_days + 7) and now() - make_interval(days => v_days)
      and exists (select 1 from zil.order_events e where e.order_id = x.id and e.kind = 'etransfer_told')
      and not exists (select 1 from zil.order_events e where e.order_id = x.id and e.kind = 'etransfer_sent') for update skip locked loop
    select email into v_email from zil.customers where id = o.customer_id;
    perform app.email_enqueue('customer_etransfer_reminder', v_email, app.order_etransfer_vars(o), 'transactional', 'etransfer_remind:' || o.id);
    update zil.orders set reminded_at = now() where id = o.id;
    n := n + 1;
  end loop;
  return n;
end $$;

insert into zil.notice_kind (template, urgent, topic, title, body, link, text_body) values
  ('customer_etransfer_steps', false, 'orders', 'Pay for order {order_number}', 'Send {amount} by Interac e-Transfer with {order_number} in the message. Your order starts when it arrives.', '/account/orders/{order_number}', null),
  ('customer_etransfer_reminder', false, 'orders', 'Order {order_number} waits for your e-Transfer', 'We have not seen {amount} yet. The steps are on your order page.', '/account/orders/{order_number}', null);
update zil.notice_kind set body = '{refunded} is on its way back to you.' where template = 'customer_order_refunded';
update zil.notice_kind set body = 'Report {claim_number}: {refund} is on its way back to you.' where template = 'customer_claim_refund';
select pg_temp.patch_fn('app.notify_class(text)'::regprocedure, $o$t like 'customer_claim\_%' or$o$, $n$t like 'customer_claim\_%' or t like 'customer_etransfer\_%' or$n$);
-- a cancelled order that was never paid is not told about a refund
select pg_temp.patch_fn('app.order_status_notice()'::regprocedure, $o$'refunded', app.money(new.refunded_cents))$o$, $n$'refunded', app.money(new.refunded_cents), 'was_paid', new.paid_cents > 0)$n$);

-- ------------------------------------------------------------------ the same cart sent twice (back button, a second press, a slow line)
create function app.order_twin(p jsonb) returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select app.order_json(o) from zil.orders o join zil.customers c on c.id = o.customer_id
   where c.email = app.email_norm(p ->> 'email') and o.status = 'new' and o.created_at > now() - interval '1 day'
     and (o.tenant_id::text = p ->> 'tenant_id' or (p ->> 'tenant_id' is null and exists (select 1 from zil.tenants t where t.id = o.tenant_id and t.is_zillions)))
     and lower(o.customer_name) = lower(trim(p ->> 'name'))
     and coalesce(o.promo_code, '') = upper(coalesce(trim(p ->> 'promo_code'), '')) and coalesce(o.notes, '') = coalesce(trim(p ->> 'notes'), '')
     and o.speed_tier = coalesce(p ->> 'speed_tier', 'standard')
     and lower(o.shipping_address ->> 'line1') = lower(trim(p #>> '{shipping_address,line1}')) and coalesce(o.shipping_address ->> 'line2', '') = coalesce(trim(p #>> '{shipping_address,line2}'), '')
     and lower(o.shipping_address ->> 'city') = lower(trim(p #>> '{shipping_address,city}'))
     and regexp_replace(o.shipping_address ->> 'postal_code', '\s', '', 'g') = upper(regexp_replace(p #>> '{shipping_address,postal_code}', '\s', '', 'g'))
     and o.province = upper(p #>> '{shipping_address,province}')
     and (select jsonb_agg(x order by x) from (select jsonb_build_array(i.product_id, i.color, i.sizes, i.print_method, to_jsonb(i.locations), i.specs, i.line_total_cents, coalesce(i.design_key, ''), coalesce(i.render_key, '')) x from zil.order_items i where i.order_id = o.id) a)
       = (select jsonb_agg(x order by x) from (select jsonb_build_array(i -> 'product_id', coalesce(i ->> 'color', ''), i -> 'sizes', i -> 'print_method', i -> 'locations', i -> 'specs', i -> 'line_total_cents', coalesce(i ->> 'design_key', ''), coalesce(i ->> 'render_key', '')) x
            from jsonb_array_elements(case when jsonb_typeof(p -> 'items') = 'array' then p -> 'items' else '[]'::jsonb end) i) b)
   order by o.created_at desc limit 1 $$;

/** Places the order of a cart, or gives the one it already made: one buyer's presses are taken one after the other. */
create function app.order_place(p jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  perform pg_advisory_xact_lock(hashtext('order_place:' || coalesce(app.email_norm(p ->> 'email'), '')));
  return coalesce(app.order_twin(p), app.order_create(p));
end $$;

-- ------------------------------------------------------------------ order again
/** The items of an order as cart choices. A line with no product (a quoted line) or a product no longer sold is counted, not returned. Prices are made again by the cart. */
create function app.order_again(p_token text) returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('number', o.number,
      'left_out', (select count(*) from zil.order_items i left join zil.products p on p.id = i.product_id and p.is_active where i.order_id = o.id and p.id is null),
      'items', (select coalesce(jsonb_agg(jsonb_build_object('product_id', p.id, 'style', p.sanmar_style, 'name', p.name, 'type', p.product_type, 'color', i.color, 'sizes', i.sizes, 'quantity', i.quantity,
          'print_method', i.print_method, 'locations', to_jsonb(i.locations), 'specs', i.specs, 'unit_cents', i.unit_cents, 'garment_unit_cents', i.garment_unit_cents, 'decoration_unit_cents', i.decoration_unit_cents,
          'setup_cents', i.setup_cents, 'line_total_cents', i.line_total_cents, 'design_key', i.design_key, 'render_key', i.render_key) order by i.created_at, i.id), '[]'::jsonb)
        from zil.order_items i join zil.products p on p.id = i.product_id and p.is_active where i.order_id = o.id))
    from zil.orders o where o.token = p_token and length(p_token) >= 32 and o.status <> 'new' $$;

-- ------------------------------------------------------------------ artwork from the order page
/** The buyer adds (or swaps) the artwork of a line until a proof has been sent. The key is one this server made. */
create function app.order_artwork_add(p_token text, p_item uuid, p_key text, p_name text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare o zil.orders; i zil.order_items;
begin
  select * into o from zil.orders where token = p_token and length(p_token) >= 32 for update;
  if not found then raise exception 'This order could not be found.' using errcode = 'P0002'; end if;
  if o.status not in ('new', 'paid') or exists (select 1 from zil.order_proofs where order_id = o.id and status in ('sent', 'approved')) then
    raise exception 'Your proof is already made. Open the proof and ask for changes instead.' using errcode = '22023'; end if;
  if coalesce(p_key, '') !~ '^designs/[0-9]{4}/[0-9]{2}/[0-9a-f-]{36}\.(png|jpg|pdf|eps|psd|svg)$' then raise exception 'Upload the file again.' using errcode = '22023'; end if;
  select * into i from zil.order_items where id = p_item and order_id = o.id for update;
  if not found then raise exception 'That item is not on this order.' using errcode = '22023'; end if;
  update zil.order_items set design_key = p_key where id = i.id;
  insert into zil.order_events (order_id, kind, note) values (o.id, 'artwork', left('Artwork from the customer for ' || i.product_name || ': ' || coalesce(nullif(trim(p_name), ''), 'file'), 500));
  insert into app.alert (staff_id, code, tier, title, body, url, grp)
  select s.id, 'order_artwork', 'normal', 'Artwork arrived for order ' || o.number, left(i.product_name, 120), '/staff/orders/' || o.id, 'orders'
    from app.staff s where s.active and (s.id = o.assignee_staff_id or (o.assignee_staff_id is null and s.role in ('admin', 'production')));
  perform app.live_bump(array['orders', 'alerts']);
  return jsonb_build_object('ok', true);
end $$;

-- ------------------------------------------------------------------ the timeline
create function app.order_progress(p_token text) returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('status', o.status, 'updated_at', greatest(o.updated_at, (select max(at) from zil.order_events where order_id = o.id)), 'placed_at', o.created_at, 'paid_at', o.paid_at,
    'etransfer_sent_at', (select min(at) from zil.order_events where order_id = o.id and kind = 'etransfer_sent' and (o.status <> 'new' or at >= coalesce((select max(y.at) from zil.payments y where y.order_id = o.id), '-infinity'))),
    'from_quote', exists (select 1 from zil.quotes q where q.order_id = o.id),
    'proof', (select jsonb_build_object('version', f.version, 'status', f.status, 'sent_at', f.sent_at, 'decided_at', f.decided_at) from zil.order_proofs f where f.order_id = o.id and f.status in ('sent', 'approved', 'changes') order by f.version desc limit 1),
    'production_at', (select min(at) from zil.order_events where order_id = o.id and to_status = 'in_production'),
    'shipped_at', (select min(at) from zil.order_events where order_id = o.id and to_status = 'shipped'),
    'delivered_at', (select min(at) from zil.order_events where order_id = o.id and to_status = 'delivered'),
    'closed_at', (select min(at) from zil.order_events where order_id = o.id and to_status in ('cancelled', 'refunded')),
    'reviewed', exists (select 1 from zil.order_reviews r where r.order_id = o.id),
    'artwork_open', o.status in ('new', 'paid') and not exists (select 1 from zil.order_proofs f where f.order_id = o.id and f.status in ('sent', 'approved')))
  from zil.orders o where o.token = p_token and length(p_token) >= 32 $$;

do $$
declare f text;
begin
  foreach f in array array['app.order_etransfer_vars(zil.orders)', 'app.order_etransfer_tell(uuid)', 'app.order_etransfer_sent(text)', 'app.order_cancel_unpaid(text)', 'app.order_twin(jsonb)', 'app.order_place(jsonb)',
      'app.order_again(text)', 'app.order_artwork_add(text,uuid,text,text)', 'app.order_progress(text)'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

update app.schema_marker set version = 96, applied_at = now();
