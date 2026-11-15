-- Order notices: the customer hears about every step of an order after payment. When staff move an order to in
-- production, shipped, delivered or cancelled, or the payment provider records a full refund, one email is queued in
-- the order's own words (deduplicated per order and step). Delivered carries the review ask.
create function app.order_status_notice() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_email text; v_template text; v_vars jsonb;
begin
  if new.status is not distinct from old.status then return new; end if;
  v_template := case new.status when 'in_production' then 'customer_order_in_production' when 'shipped' then 'customer_order_shipped'
    when 'delivered' then 'customer_order_delivered' when 'cancelled' then 'customer_order_cancelled' when 'refunded' then 'customer_order_refunded' end;
  if v_template is null then return new; end if;
  select email into v_email from zil.customers where id = new.customer_id;
  v_vars := app.order_email_vars(new) || jsonb_build_object('tracking', nullif(trim(coalesce(new.tracking, '')), ''), 'refunded', app.money(new.refunded_cents));
  perform app.email_enqueue(v_template, v_email, v_vars, 'transactional', v_template || ':' || new.id);
  return new;
end $$;
revoke all on function app.order_status_notice() from public, anon, authenticated;
create trigger order_status_notice after update of status on zil.orders for each row execute function app.order_status_notice();

update app.schema_marker set version = 26, applied_at = now();
