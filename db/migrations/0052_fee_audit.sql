-- R7 (BUILD_PLAN R4 row "Fee audit at deploy"): a read-only check of a month's fees against the rules that set them,
-- shown on Money as "Fee check" and printed by every production deploy (scripts/deploy/fee-audit.sh) as one annotation.
-- From the reference platform's owner fee audit (its app.owner_fee_audit and server_owner_fee_audit), adapted to
-- Zillions' fees: order tax at the province's rates, the shipping rule, discounts within the products, print shop
-- payouts equal to their job's payout, partner commissions at their rate, and card fees within the expected rate. Lines
-- carry an order, job or payout reference, never a name. Nothing is changed: a mismatch is fixed by staff (a refund,
-- a payout hold, a commission change).

insert into zil.settings (key, value, label) values
  -- your defaults, confirm: Stripe's Canadian card price is 2.9% + 30 cents; above 4% + 30 cents a line is flagged
  ('fee_audit', jsonb_build_object('card_fee_max_bps', 400, 'card_fee_max_fixed_cents', 30, 'tolerance_cents', 1),
   'Fee check: the highest card fee expected on a payment (basis points plus fixed cents), and the cents of rounding allowed');

create function app.fee_audit(p_month date) returns jsonb
language sql stable security definer set search_path = '' as $$
  with w as (select date_trunc('month', p_month)::date f, (date_trunc('month', p_month) + interval '1 month')::date t,
                    coalesce((app.setting('fee_audit') ->> 'tolerance_cents')::bigint, 1) tol,
                    coalesce((app.setting('fee_audit') ->> 'card_fee_max_bps')::bigint, 400) bps, coalesce((app.setting('fee_audit') ->> 'card_fee_max_fixed_cents')::bigint, 30) fixed),
  paid as (select o.* from zil.orders o, w where o.paid_at is not null and (o.paid_at at time zone 'America/Toronto')::date >= w.f and (o.paid_at at time zone 'America/Toronto')::date < w.t),
  problems as (
    select 'tax' kind, o.number ref, format('Tax %s, expected %s at %s%% for %s', app.money(o.tax_cents), app.money(x.want), trim(to_char(x.bps / 100.0, 'FM990.00')), o.province) detail
      from paid o join zil.tax_rules r on r.province = o.province cross join w
      cross join lateral (select r.gst_bps + r.hst_bps + case when r.collect_pst then r.pst_bps else 0 end bps) b
      cross join lateral (select b.bps, round((o.subtotal_cents - o.discount_cents + o.shipping_cents) * b.bps / 10000.0)::bigint want) x
     where abs(o.tax_cents - x.want) > w.tol
    union all
    select 'shipping', o.number, format('Shipping %s on %s of products, free from %s', app.money(o.shipping_cents), app.money(o.subtotal_cents), app.money((app.setting('shipping') ->> 'free_threshold_cents')::bigint))
      from paid o where o.shipping_cents > 0 and o.subtotal_cents >= (app.setting('shipping') ->> 'free_threshold_cents')::bigint
    union all
    select 'discount', o.number, format('Discount %s on %s of products', app.money(o.discount_cents), app.money(o.subtotal_cents))
      from paid o where o.discount_cents > o.subtotal_cents
    union all
    select 'shop_payout', p.reference, format('Payout %s, the job pays %s', app.money(p.amount_cents), app.money(j.payout_cents))
      from app.payout p join zil.fulfilment_jobs j on j.number = p.reference cross join w
     where (p.created_at at time zone 'America/Toronto')::date >= w.f and (p.created_at at time zone 'America/Toronto')::date < w.t and p.status <> 'canceled' and p.amount_cents <> j.payout_cents
    union all
    select 'commission', o.number, format('Commission %s, %s%% of %s is %s', app.money(c.amount_cents), trim(to_char(c.pct, 'FM990.00')), app.money(c.base_cents), app.money(round(c.base_cents * c.pct / 100)::bigint))
      from zil.partner_commissions c join zil.orders o on o.id = c.order_id cross join w
     where (c.created_at at time zone 'America/Toronto')::date >= w.f and (c.created_at at time zone 'America/Toronto')::date < w.t and c.amount_cents > round(c.base_cents * c.pct / 100)::bigint + w.tol
    union all
    select 'card_fee', coalesce(l.intent_ref, l.balance_txn), format('Card fee %s on %s', app.money(l.fee_cents), app.money(l.gross_cents))
      from zil.payout_lines l cross join w
     where l.paid_out_on >= w.f and l.paid_out_on < w.t and l.gross_cents > 0 and l.fee_cents > round(l.gross_cents * w.bps / 10000.0)::bigint + w.fixed)
  select jsonb_build_object('month', (select f from w), 'orders_checked', (select count(*) from paid),
    'problems', coalesce((select jsonb_agg(jsonb_build_object('kind', kind, 'ref', ref, 'detail', detail) order by kind, ref) from problems), '[]'::jsonb)) $$;

-- the deploy's line: this month and last month, counts by kind, references only
create function app.fee_audit_report() returns text
language sql stable security definer set search_path = '' as $$
  select string_agg(format('%s: %s orders checked, %s', to_char(m, 'YYYY-MM'), a ->> 'orders_checked',
      case when jsonb_array_length(a -> 'problems') = 0 then 'every fee matches its rule'
        else jsonb_array_length(a -> 'problems') || ' to check (' || (select string_agg(x ->> 'kind' || ' ' || (x ->> 'ref'), ', ') from (select x from jsonb_array_elements(a -> 'problems') x limit 10) y) || ')' end), '; ' order by m)
  from (select m, app.fee_audit(m) a from (values ((date_trunc('month', now() at time zone 'America/Toronto') - interval '1 month')::date), (date_trunc('month', now() at time zone 'America/Toronto')::date)) v(m)) z $$;

-- Money shows the fee check of the month
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;
select pg_temp.patch_fn('app.money_view(jsonb)'::regprocedure, $o$    'reconcile', app.reconcile(v_month),$o$, $n$    'reconcile', app.reconcile(v_month), 'fee_check', app.fee_audit(v_month),$n$);

revoke all on function app.fee_audit(date), app.fee_audit_report() from public, anon, authenticated;
grant execute on function app.fee_audit(date), app.fee_audit_report() to service_role;

update app.schema_marker set version = 52, applied_at = now();
