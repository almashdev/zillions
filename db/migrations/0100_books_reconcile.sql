-- 0100: the books agree with the money, for every kind of order.
--   1. A partner commission is a share of the order before tax and shipping. The base counted setup fees twice (the subtotal
--      already holds them). Commissions still waiting are computed again; approved and paid ones stay as promised.
--   2. The ledger follows a commission that a refund made smaller or took back: before, account 2300 kept the first amount.
--   3. A print shop payout sent by hand leaves the bank account, not the card balance.
--   4. Money that is not the order's (zil.extra_payments) is a debt to the customer, account 2400, until it is given back.
--   5. The price settings lose a list of quantity breaks that no price used.
--   6. The fee check counts charges taken from a payout; the money summary tells card from e-Transfer.
-- Tests: db/tests/52_books_reconcile.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

select pg_temp.patch_fn('app.partner_commission_follow()'::regprocedure, $o$new.subtotal_cents + new.setup_cents - new.discount_cents$o$, $n$new.subtotal_cents - new.discount_cents$n$);
update zil.partner_commissions c set base_cents = x.base, amount_cents = round(x.base * (1 - case when o.paid_cents > 0 then least(o.refunded_cents::numeric / o.paid_cents, 1) else 0 end) * c.pct / 100.0)::bigint
  from zil.orders o cross join lateral (select greatest(o.subtotal_cents - o.discount_cents, 0) base) x
 where o.id = c.order_id and c.status = 'pending' and c.base_cents = greatest(o.subtotal_cents + o.setup_cents - o.discount_cents, 0) and o.setup_cents > 0;

-- what the ledger holds for each commission, so a change is posted as its difference
alter table zil.partner_commissions add column booked_cents bigint;
update zil.partner_commissions c set booked_cents = (select coalesce(sum(l.credit_cents - l.debit_cents), 0) from zil.journal j join zil.journal_lines l on l.journal_id = j.id
    where j.source_key in ('pc:' || c.id, 'pc_paid:' || c.id, 'pc_rev:' || c.id) and l.account_code = '2300')
 where exists (select 1 from zil.journal where source_key = 'pc:' || c.id);

insert into zil.gl_accounts (code, name, type, note) values ('2400', 'Customer money to give back', 'liability', 'Card payments that arrived twice, for a cancelled order or with the wrong amount, until refunded');
alter table zil.extra_payments add column returned_booked_cents bigint not null default 0;

select pg_temp.patch_fn('app.ledger_sweep(integer)'::regprocedure, $o$xpy app.payout; v_today$o$, $n$xpy app.payout; xx zil.extra_payments; v_today$n$);
select pg_temp.patch_fn('app.ledger_sweep(integer)'::regprocedure, $o$    union all select 'pc_rev:' || c.id, 13, c.id::text from zil.partner_commissions c where c.status = 'reversed' and exists (select 1 from j where source_key = 'pc:' || c.id) and not exists (select 1 from j where source_key = 'pc_rev:' || c.id)$o$,
  $n$    union all select 'pc_rev:' || c.id || case when exists (select 1 from j where source_key = 'pc_rev:' || c.id) then ':2' else '' end, 13, c.id::text from zil.partner_commissions c where c.status = 'reversed' and coalesce(c.booked_cents, 0) <> 0
    union all select 'pc_adj:' || c.id || ':' || c.amount_cents, 21, c.id::text from zil.partner_commissions c where c.status = 'approved' and c.booked_cents is not null and c.booked_cents <> c.amount_cents
    union all select 'xpay:' || x.id, 22, x.id::text from zil.extra_payments x where not exists (select 1 from j where source_key = 'xpay:' || x.id)
    union all select 'xret:' || x.id || ':' || x.returned_cents, 23, x.id::text from zil.extra_payments x where x.returned_cents > x.returned_booked_cents$n$);
select pg_temp.patch_fn('app.ledger_sweep(integer)'::regprocedure, $o$              when 12 then jsonb_build_array(jsonb_build_object('a', '2300', 'party', xpc.partner_id, 'cents', xpc.amount_cents), jsonb_build_object('a', '1010', 'cents', -xpc.amount_cents))
              else jsonb_build_array(jsonb_build_object('a', '2300', 'party', xpc.partner_id, 'cents', xpc.amount_cents), jsonb_build_object('a', '6010', 'cents', -xpc.amount_cents)) end);$o$,
  $n$              when 12 then jsonb_build_array(jsonb_build_object('a', '2300', 'party', xpc.partner_id, 'cents', coalesce(xpc.booked_cents, xpc.amount_cents)), jsonb_build_object('a', '1010', 'cents', -xpc.amount_cents),
                jsonb_build_object('a', '6010', 'cents', xpc.amount_cents - coalesce(xpc.booked_cents, xpc.amount_cents)))
              else jsonb_build_array(jsonb_build_object('a', '2300', 'party', xpc.partner_id, 'cents', xpc.booked_cents), jsonb_build_object('a', '6010', 'cents', -xpc.booked_cents)) end);
          update zil.partner_commissions set booked_cents = case when r.o = 11 then xpc.amount_cents else 0 end where id = xpc.id;
        when 21 then
          -- a refund made an approved commission smaller
          select * into xpc from zil.partner_commissions where id = r.i::uuid;
          select * into xo from zil.orders where id = xpc.order_id;
          perform app.ledger_post(r.k, 'referral', v_today, xo.number, 'Partner commission changed by a refund on order ' || xo.number,
            jsonb_build_array(jsonb_build_object('a', '2300', 'party', xpc.partner_id, 'cents', xpc.booked_cents - xpc.amount_cents), jsonb_build_object('a', '6010', 'cents', xpc.amount_cents - xpc.booked_cents)));
          update zil.partner_commissions set booked_cents = xpc.amount_cents where id = xpc.id;
        when 22, 23 then
          select * into xx from zil.extra_payments where id = r.i::uuid;
          select * into xo from zil.orders where id = xx.order_id;
          v_amt := case when r.o = 22 then xx.amount_cents else xx.returned_booked_cents - xx.returned_cents end;
          perform app.ledger_post(r.k, case when r.o = 22 then 'payment' else 'refund' end, app.ledger_day(case when r.o = 22 then xx.at else xx.returned_at end), xo.number,
            case when r.o = 22 then 'Extra card payment to give back, order ' else 'Extra card payment given back, order ' end || xo.number,
            jsonb_build_array(jsonb_build_object('a', '1000', 'cents', v_amt), jsonb_build_object('a', '2400', 'cents', -v_amt)));
          if r.o = 23 then update zil.extra_payments set returned_booked_cents = xx.returned_cents where id = xx.id; end if;$n$);
-- sent by hand: Finance paid it from the bank
select pg_temp.patch_fn('app.ledger_sweep(integer)'::regprocedure, $o$'cents', xpy.amount_cents), jsonb_build_object('a', '1000', 'cents', -xpy.amount_cents))$o$,
  $n$'cents', xpy.amount_cents), jsonb_build_object('a', case when xpy.transfer_id like 'manual:%' then '1010' else '1000' end, 'cents', -xpy.amount_cents))$n$);
select pg_temp.patch_fn('app.ledger_sweep(integer)'::regprocedure, $o$jsonb_build_array(jsonb_build_object('a', '1000', 'cents', xpy.reversed_cents)$o$,
  $n$jsonb_build_array(jsonb_build_object('a', case when xpy.transfer_id like 'manual:%' then '1010' else '1000' end, 'cents', xpy.reversed_cents)$n$);

select pg_temp.patch_fn('app.fee_audit(date)'::regprocedure, $o$app.money(j.payout_cents))
      from app.payout p join zil.fulfilment_jobs j on j.number = p.reference cross join w$o$, $n$app.money(j.payout_cents - k.taken))
      from app.payout p join zil.fulfilment_jobs j on j.number = p.reference cross join w
      cross join lateral (select coalesce(sum(t.amount_cents), 0)::bigint taken from zil.shop_charge_takes t where t.job_id = j.id) k$n$);
select pg_temp.patch_fn('app.fee_audit(date)'::regprocedure, $o$p.amount_cents <> j.payout_cents$o$, $n$p.amount_cents <> j.payout_cents - k.taken$n$);
select pg_temp.patch_fn('app.internal_money_summary(date,date)'::regprocedure, $o$filter (where p.kind = 'payment'), 0)::bigint as gross,$o$,
  $n$filter (where p.kind = 'payment'), 0)::bigint as gross, coalesce(sum(p.amount_cents) filter (where p.kind = 'payment' and p.method <> 'card'), 0)::bigint as other,$n$);
select pg_temp.patch_fn('app.internal_money_summary(date,date)'::regprocedure, $o$jsonb_build_object('card', s.gross)$o$, $n$jsonb_build_object('card', s.gross - s.other, 'etransfer', s.other)$n$);

-- two orders of one lead paid at the same moment: always the same one is counted
select pg_temp.patch_fn(p.oid::regprocedure, 'c.booked desc, c.at)', 'c.booked desc, c.at, c.revenue_cents desc)') from pg_proc p where p.pronamespace = 'app'::regnamespace and p.proname = 'lead_dashboard';

-- the breaks of each print method are read from its own price table; this separate list named the wrong ones for embroidery and DTG
update zil.settings set value = value - 'QTY_TIER_BOUNDARIES' where key = 'pricing';

update app.schema_marker set version = 100, applied_at = now();
