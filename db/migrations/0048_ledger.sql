-- R4 (owner rule: Zillions keeps its own books, no outside accounting app): a double-entry ledger in Zillions itself.
-- The chart of accounts grows from the company statement's accounts (zil.gl_accounts, codes kept, 6400 stays the fees
-- account) into a Canadian chart with types and the CRA return lines. Journal entries always balance (a deferred
-- constraint checks each entry at commit) and are never changed (a reversing entry fixes a mistake). A sweep posts every
-- money event once (unique source key): order payments and refunds (GST/HST and PST apart), print shop payouts owed and
-- sent, blanks purchase orders, the card provider's payout files (card fees and money moved to the bank), expenses (with
-- their GST/HST as input tax credits), partner commissions and print shop referral rewards, investor money in, Returns
-- and pay-backs. Manual and reversing entries with an audit trail, month close (Admin reopens), the reports (trial
-- balance, P&L, balance sheet, general ledger, GST/HST return with the CRA lines, payouts owed) and the monthly email to
-- Finance. Existing money is posted at the end of this migration (the backfill).

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into zil.settings (key, value, label) values
  -- your defaults, confirm: on, the statement for Finance on the 1st
  ('ledger', jsonb_build_object('enabled', true, 'statement_on', true, 'statement_day', 1),
   'Accounting: post every money event to the ledger (enabled true or false), email Finance the monthly statement (statement_on), on this day of the month (1 to 28)');

-- ---------------------------------------------------------------- chart of accounts (the statement's accounts, grown)
alter table zil.gl_accounts
  add column type     text not null default 'expense' check (type in ('asset', 'liability', 'equity', 'revenue', 'expense')),
  add column cra_line text check (cra_line is null or cra_line ~ '^[0-9]{3}$'),
  add column note     text check (note is null or length(note) <= 300),
  add column active   boolean not null default true;
update zil.gl_accounts set name = 'GST/HST payable', type = 'liability', cra_line = '103', note = 'GST and HST collected on orders, owed to the CRA' where code = '2200';
update zil.gl_accounts set type = 'revenue', cra_line = '101' where code in ('4000', '4010');
update zil.gl_accounts set type = 'revenue', cra_line = '101', note = 'Sales given back on refunds (reduces revenue)' where code = '4900';
insert into zil.gl_accounts (code, name, type, cra_line, note) values
  ('1000', 'Card provider balance', 'asset', null, 'Card payments in; refunds, print shop payouts and transfers to the bank out'),
  ('1010', 'Bank account', 'asset', null, 'Payments by e-Transfer or bank, expenses, purchase orders, rewards and investor money'),
  ('1300', 'GST/HST paid on purchases (ITCs)', 'asset', '106', 'Input tax credits: the GST/HST inside expenses'),
  ('2000', 'Print shop payouts payable', 'liability', null, 'What Zillions owes print shops for shipped jobs, per shop'),
  ('2210', 'Provincial sales tax payable (PST, QST)', 'liability', null, 'PST collected where Zillions is registered for it'),
  ('2300', 'Referral rewards payable', 'liability', null, 'Partner commissions and print shop referral rewards earned and not paid, per partner or shop'),
  ('2500', 'Investor money', 'liability', null, 'Invested amounts and reinvested Returns, per investment'),
  ('2510', 'Investor Returns payable', 'liability', null, 'Returns earned and not paid yet, per investment'),
  ('3000', 'Owner''s equity', 'equity', null, null),
  ('3100', 'Retained earnings', 'equity', null, 'Profit of closed years'),
  ('6020', 'Print shop referral rewards', 'expense', null, 'Rewards to print shops that referred another shop'),
  ('6700', 'Investor Returns', 'expense', null, 'Returns earned by investors (interest)'),
  ('6950', 'Rounding differences', 'expense', null, null);
update zil.gl_accounts set note = 'Card fees from the payout files, and bank fees' where code = '6400';

-- ---------------------------------------------------------------- journal
create table zil.ledger_periods (
  month        date primary key check (extract(day from month) = 1),
  closed_at    timestamptz,
  closed_by    uuid references app.staff (id) on delete set null,
  statement_at timestamptz
);
create index ledger_periods_by on zil.ledger_periods (closed_by);
create table zil.journal (
  id          bigint generated always as identity primary key,
  source_key  text not null unique check (length(source_key) between 3 and 120),
  kind        text not null check (kind in ('payment', 'refund', 'card_file', 'shop_payout', 'supplier', 'expense', 'referral', 'investor', 'manual', 'reversal')),
  posted_on   date not null,
  event_on    date not null,
  ref         text check (ref is null or length(ref) <= 80),
  memo        text not null check (length(memo) between 2 and 300),
  created_by  uuid references app.staff (id) on delete set null,
  created_at  timestamptz not null default now()
);
create index journal_posted on zil.journal (posted_on);
create index journal_by on zil.journal (created_by);
create index journal_ref on zil.journal (ref);
create table zil.journal_lines (
  id           bigint generated always as identity primary key,
  journal_id   bigint not null references zil.journal (id),
  account_code text not null references zil.gl_accounts (code),
  debit_cents  bigint not null default 0 check (debit_cents >= 0),
  credit_cents bigint not null default 0 check (credit_cents >= 0),
  party_id     uuid,  -- the print shop (2000), partner or shop (2300), investment (2500, 2510); no foreign key: the books keep it
  check ((debit_cents > 0) <> (credit_cents > 0))
);
create index journal_lines_journal on zil.journal_lines (journal_id);
create index journal_lines_account on zil.journal_lines (account_code);
create index journal_lines_party on zil.journal_lines (party_id) where party_id is not null;
do $$
declare t text;
begin
  foreach t in array array['ledger_periods', 'journal', 'journal_lines'] loop
    execute format('alter table zil.%I enable row level security', t);
    execute format('revoke all on zil.%I from public, anon, authenticated, service_role', t);
  end loop;
end $$;

-- every entry balances, checked at commit for each entry touched, so an entry is written whole or not at all
create function app.journal_balanced() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_id bigint; v_d bigint; v_c bigint; v_n integer;
begin
  if tg_table_name = 'journal' then v_id := new.id; else v_id := new.journal_id; end if;
  select coalesce(sum(debit_cents), 0), coalesce(sum(credit_cents), 0), count(*) into v_d, v_c, v_n from zil.journal_lines where journal_id = v_id;
  if v_n < 2 or v_d <> v_c then raise exception 'Journal entry % does not balance (debits %, credits %, % lines).', v_id, v_d, v_c, v_n using errcode = '23514'; end if;
  return null;
end $$;
create constraint trigger journal_balanced after insert on zil.journal deferrable initially deferred for each row execute function app.journal_balanced();
create constraint trigger journal_lines_balanced after insert on zil.journal_lines deferrable initially deferred for each row execute function app.journal_balanced();

-- the books are written once: a mistake is fixed by a reversing entry, never by changing or removing one
create function app.journal_frozen() returns trigger
language plpgsql set search_path = '' as $$
begin raise exception 'Journal entries cannot be changed or removed. Post a reversing entry instead.' using errcode = '42501'; end $$;
create trigger journal_frozen before update or delete on zil.journal for each row execute function app.journal_frozen();
create trigger journal_lines_frozen before update or delete on zil.journal_lines for each row execute function app.journal_frozen();
create trigger journal_no_truncate before truncate on zil.journal for each statement execute function app.journal_frozen();
create trigger journal_lines_no_truncate before truncate on zil.journal_lines for each statement execute function app.journal_frozen();

-- a closed month takes no entries: an automatic one lands on the first open day after it, a manual one is refused
create function app.journal_period() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  while exists (select 1 from zil.ledger_periods where month = date_trunc('month', new.posted_on)::date and closed_at is not null) loop
    if new.kind in ('manual', 'reversal') and new.created_by is not null then
      raise exception '% is closed. Reopen it or date the entry in an open month.', to_char(new.posted_on, 'FMMonth YYYY') using errcode = '22023';
    end if;
    new.posted_on := (date_trunc('month', new.posted_on) + interval '1 month')::date;
  end loop;
  return new;
end $$;
create trigger journal_period before insert on zil.journal for each row execute function app.journal_period();

create function app.ledger_on() returns boolean
language sql stable security definer set search_path = '' as $$ select coalesce((app.setting('ledger') ->> 'enabled')::boolean, true) $$;

-- Post one entry. p_lines: [{a, cents (+ debit, - credit), party}]; lines on the same account and party are added up and
-- zero lines dropped. A key seen before posts nothing (null back), so every event posts once.
create function app.ledger_post(p_key text, p_kind text, p_on date, p_ref text, p_memo text, p_lines jsonb, p_staff uuid default null) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v_id bigint;
begin
  if exists (select 1 from zil.journal where source_key = p_key) then return null; end if;
  insert into zil.journal (source_key, kind, posted_on, event_on, ref, memo, created_by) values (p_key, p_kind, p_on, p_on, left(p_ref, 80), left(p_memo, 300), p_staff) returning id into v_id;
  insert into zil.journal_lines (journal_id, account_code, debit_cents, credit_cents, party_id)
    select v_id, a, greatest(s, 0), greatest(-s, 0), party from (
      select x ->> 'a' a, nullif(x ->> 'party', '')::uuid party, sum((x ->> 'cents')::bigint) s from jsonb_array_elements(p_lines) x group by 1, 2) g where s <> 0;
  -- checked now, so a caller that catches the error keeps the rest of its work
  set constraints zil.journal_balanced, zil.journal_lines_balanced immediate;
  set constraints zil.journal_balanced, zil.journal_lines_balanced deferred;
  return v_id;
end $$;

-- spread an amount over weighted parts [{a, cents, party}] (sign applied), the odd cents on the largest part
create function app.ledger_alloc(p_amount bigint, p_parts jsonb, p_sign integer default 1) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare v_w numeric; v_out jsonb := '[]'; v_done bigint := 0; v_big integer; x jsonb; v_c bigint;
begin
  select sum(abs((e ->> 'cents')::bigint)) into v_w from jsonb_array_elements(p_parts) e;
  if coalesce(v_w, 0) = 0 or p_amount = 0 then return '[]'; end if;
  select o - 1 into v_big from jsonb_array_elements(p_parts) with ordinality t(e, o) order by abs((e ->> 'cents')::bigint) desc, o limit 1;
  for x in select e from jsonb_array_elements(p_parts) e loop
    v_c := floor(p_amount * abs((x ->> 'cents')::bigint) / v_w);
    v_out := v_out || jsonb_build_array(jsonb_build_object('a', x ->> 'a', 'party', x ->> 'party', 'cents', p_sign * v_c));
    v_done := v_done + v_c;
  end loop;
  return jsonb_set(v_out, array[v_big::text, 'cents'], to_jsonb(p_sign * (((v_out -> v_big ->> 'cents')::bigint * p_sign) + p_amount - v_done)));
end $$;

-- What an order's money is made of: the sale (Zillions or a print shop store), GST/HST, and PST where it is collected.
create function app.ledger_order_parts(p_order uuid, p_refund boolean default false) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_array(
      jsonb_build_object('a', case when p_refund then '4900' when coalesce(t.is_zillions, true) then '4000' else '4010' end, 'cents', o.total_cents - o.tax_cents + case when o.total_cents = o.tax_cents then 1 else 0 end),
      jsonb_build_object('a', '2200', 'cents', o.tax_cents - x.pst),
      jsonb_build_object('a', '2210', 'cents', x.pst))
  from zil.orders o left join zil.tenants t on t.id = o.tenant_id left join zil.tax_rules r on r.province = o.province
  cross join lateral (select case when coalesce(r.collect_pst, false) and r.pst_bps > 0
      then round(o.tax_cents::numeric * r.pst_bps / nullif(r.gst_bps + r.hst_bps + r.pst_bps, 0))::bigint else 0 end pst) x
  where o.id = p_order $$;

create function app.ledger_day(p_at timestamptz) returns date
language sql stable set search_path = '' as $$ select (p_at at time zone 'America/Toronto')::date $$;

-- ---------------------------------------------------------------- the sweep: posts what is new, once
create function app.ledger_sweep(p_limit integer default 500) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r record; v_n integer := 0; v_err integer := 0; v_lim integer := greatest(least(coalesce(p_limit, 500), 1000000), 1); v_lines jsonb; v_amt bigint; v_cash text; v_id bigint;
  xy zil.payments; xo zil.orders; xpo zil.blank_purchase_orders; xpl zil.payout_lines; xe zil.expenses; xg zil.expense_categories; xpc zil.partner_commissions; xsr zil.shop_referral_rewards;
  xi zil.investments; xir zil.investor_returns; xpy app.payout; v_today date := app.ledger_day(now());
begin
  if not app.ledger_on() then return jsonb_build_object('posted', 0, 'failed', 0, 'off', true); end if;
  for r in
    with j as (select source_key from zil.journal)
    select 'pay:' || y.id k, 1 o, y.id::text i from zil.payments y where y.kind = 'payment' and not exists (select 1 from j where source_key = 'pay:' || y.id)
    union all select 'refund:' || y.id, 2, y.id::text from zil.payments y where y.kind = 'refund' and not exists (select 1 from j where source_key = 'refund:' || y.id)
    union all select 'shopdue:' || p.id, 3, p.id::text from app.payout p where p.status <> 'canceled' and not exists (select 1 from j where source_key = 'shopdue:' || p.id)
    union all select 'shoppay:' || p.id, 4, p.id::text from app.payout p where p.status in ('sent', 'reversed') and not exists (select 1 from j where source_key = 'shoppay:' || p.id)
    union all select 'shoprev:' || p.id, 5, p.id::text from app.payout p where p.reversed_cents > 0 and not exists (select 1 from j where source_key = 'shoprev:' || p.id)
    union all select 'shopcancel:' || p.id, 6, p.id::text from app.payout p where p.status = 'canceled' and exists (select 1 from j where source_key = 'shopdue:' || p.id) and not exists (select 1 from j where source_key = 'shopcancel:' || p.id)
    union all select 'po:' || b.id, 7, b.id::text from zil.blank_purchase_orders b where b.sent_at is not null and b.status <> 'cancelled' and b.total_cents > 0 and not exists (select 1 from j where source_key = 'po:' || b.id)
    union all select 'po_cancel:' || b.id, 8, b.id::text from zil.blank_purchase_orders b where b.status = 'cancelled' and exists (select 1 from j where source_key = 'po:' || b.id) and not exists (select 1 from j where source_key = 'po_cancel:' || b.id)
    union all select 'pfile:' || l.balance_txn, 9, l.balance_txn from zil.payout_lines l where not exists (select 1 from j where source_key = 'pfile:' || l.balance_txn)
    union all select 'exp:' || x.id, 10, x.id::text from zil.expenses x where not exists (select 1 from j where source_key = 'exp:' || x.id)
    union all select 'pc:' || c.id, 11, c.id::text from zil.partner_commissions c where c.status in ('approved', 'paid') and c.amount_cents > 0 and not exists (select 1 from j where source_key = 'pc:' || c.id)
    union all select 'pc_paid:' || c.id, 12, c.id::text from zil.partner_commissions c where c.status = 'paid' and c.amount_cents > 0 and not exists (select 1 from j where source_key = 'pc_paid:' || c.id)
    union all select 'pc_rev:' || c.id, 13, c.id::text from zil.partner_commissions c where c.status = 'reversed' and exists (select 1 from j where source_key = 'pc:' || c.id) and not exists (select 1 from j where source_key = 'pc_rev:' || c.id)
    union all select 'srr:' || s.id, 14, s.id::text from zil.shop_referral_rewards s where s.status in ('due', 'paid') and s.amount_cents > 0 and not exists (select 1 from j where source_key = 'srr:' || s.id)
    union all select 'srr_paid:' || s.id, 15, s.id::text from zil.shop_referral_rewards s where s.status = 'paid' and s.amount_cents > 0 and not exists (select 1 from j where source_key = 'srr_paid:' || s.id)
    union all select 'srr_void:' || s.id, 16, s.id::text from zil.shop_referral_rewards s where s.status = 'void' and exists (select 1 from j where source_key = 'srr:' || s.id) and not exists (select 1 from j where source_key = 'srr_void:' || s.id)
    union all select 'inv_in:' || v.id, 17, v.id::text from zil.investments v where v.status in ('active', 'ended') and v.invested_on is not null and not exists (select 1 from j where source_key = 'inv_in:' || v.id)
    union all select 'inv_ret:' || t.investment_id || ':' || t.month, 18, t.investment_id || '|' || t.month from zil.investor_returns t where t.return_cents > 0 and not exists (select 1 from j where source_key = 'inv_ret:' || t.investment_id || ':' || t.month)
    union all select 'inv_paid:' || t.investment_id || ':' || t.month, 19, t.investment_id || '|' || t.month from zil.investor_returns t where t.mode = 'pay' and t.paid_at is not null and t.return_cents > 0 and not exists (select 1 from j where source_key = 'inv_paid:' || t.investment_id || ':' || t.month)
    union all select 'inv_end:' || v.id, 20, v.id::text from zil.investments v where v.status = 'ended' and v.ended_on is not null and date_trunc('month', v.ended_on) < date_trunc('month', v_today)
      and exists (select 1 from j where source_key = 'inv_in:' || v.id) and not exists (select 1 from j where source_key = 'inv_end:' || v.id)
    order by 2 limit v_lim
  loop
    begin
      case r.o
        when 1, 2 then
          select * into xy from zil.payments where id = r.i::uuid;
          select * into xo from zil.orders where id = xy.order_id;
          v_cash := case when xy.method = 'card' then '1000' else '1010' end;
          if r.o = 1 then
            v_lines := jsonb_build_array(jsonb_build_object('a', v_cash, 'cents', xy.amount_cents)) || app.ledger_alloc(xy.amount_cents, app.ledger_order_parts(xo.id), -1);
            perform app.ledger_post(r.k, 'payment', app.ledger_day(xy.at), xo.number, case when xy.method = 'card' then 'Card payment for order ' else 'Payment recorded for order ' end || xo.number, v_lines);
          else
            v_lines := app.ledger_alloc(xy.amount_cents, app.ledger_order_parts(xo.id, true), 1) || jsonb_build_array(jsonb_build_object('a', v_cash, 'cents', -xy.amount_cents));
            perform app.ledger_post(r.k, 'refund', app.ledger_day(xy.at), xo.number, 'Refund on order ' || xo.number, v_lines);
          end if;
        when 3, 4, 5, 6 then
          select * into xpy from app.payout where id = r.i::uuid;
          perform app.ledger_post(r.k, 'shop_payout',
            app.ledger_day(case r.o when 3 then xpy.created_at when 4 then coalesce(xpy.sent_at, xpy.updated_at) else xpy.updated_at end), xpy.reference,
            case r.o when 3 then 'Print shop payout owed for job ' when 4 then 'Print shop payout sent for job ' when 5 then 'Print shop payout came back for job ' else 'Print shop payout cancelled for job ' end || xpy.reference,
            case r.o
              when 3 then jsonb_build_array(jsonb_build_object('a', '5100', 'cents', xpy.amount_cents), jsonb_build_object('a', '2000', 'party', xpy.party_id, 'cents', -xpy.amount_cents))
              when 4 then jsonb_build_array(jsonb_build_object('a', '2000', 'party', xpy.party_id, 'cents', xpy.amount_cents), jsonb_build_object('a', '1000', 'cents', -xpy.amount_cents))
              when 5 then jsonb_build_array(jsonb_build_object('a', '1000', 'cents', xpy.reversed_cents), jsonb_build_object('a', '5100', 'cents', -xpy.reversed_cents))
              else jsonb_build_array(jsonb_build_object('a', '2000', 'party', xpy.party_id, 'cents', xpy.amount_cents), jsonb_build_object('a', '5100', 'cents', -xpy.amount_cents)) end);
        when 7, 8 then
          select * into xpo from zil.blank_purchase_orders where id = r.i::uuid;
          perform app.ledger_post(r.k, 'supplier', app.ledger_day(case when r.o = 7 then xpo.sent_at else xpo.updated_at end), xpo.number,
            case when r.o = 7 then 'Blanks purchase order ' else 'Blanks purchase order cancelled: ' end || xpo.number,
            jsonb_build_array(jsonb_build_object('a', '5000', 'cents', case when r.o = 7 then 1 else -1 end * xpo.total_cents), jsonb_build_object('a', '1010', 'cents', case when r.o = 7 then -1 else 1 end * xpo.total_cents)));
        when 9 then
          -- one line of the card provider's payout file: the gross leaves the card balance, the fee is an expense, the net reaches the bank
          select * into xpl from zil.payout_lines where balance_txn = r.i;
          perform app.ledger_post(r.k, 'card_file', xpl.paid_out_on, coalesce(xpl.payout_ref, xpl.intent_ref), 'Card provider payout file: ' || xpl.category || ' ' || coalesce(xpl.intent_ref, xpl.balance_txn),
            jsonb_build_array(jsonb_build_object('a', '1010', 'cents', xpl.net_cents), jsonb_build_object('a', '6400', 'cents', xpl.fee_cents), jsonb_build_object('a', '1000', 'cents', -xpl.gross_cents),
              jsonb_build_object('a', '6950', 'cents', xpl.gross_cents - xpl.net_cents - xpl.fee_cents)));
        when 10 then
          select * into xe from zil.expenses where id = r.i::uuid;
          select * into xg from zil.expense_categories where slug = xe.category;
          perform app.ledger_post(r.k, 'expense', xe.spent_on, null, 'Expense: ' || xe.vendor || coalesce(' (' || xe.note || ')', ''),
            jsonb_build_array(jsonb_build_object('a', xg.gl_code, 'cents', xe.amount_cents - xe.tax_cents), jsonb_build_object('a', '1300', 'cents', xe.tax_cents), jsonb_build_object('a', '1010', 'cents', -xe.amount_cents)));
        when 11, 12, 13 then
          select * into xpc from zil.partner_commissions where id = r.i::uuid;
          select * into xo from zil.orders where id = xpc.order_id;
          perform app.ledger_post(r.k, 'referral', app.ledger_day(case r.o when 11 then coalesce(xpc.approved_at, xpc.paid_at, xpc.created_at) when 12 then xpc.paid_at else now() end), xo.number,
            case r.o when 11 then 'Partner commission earned on order ' when 12 then 'Partner commission paid for order ' else 'Partner commission reversed on order ' end || xo.number,
            case r.o
              when 11 then jsonb_build_array(jsonb_build_object('a', '6010', 'cents', xpc.amount_cents), jsonb_build_object('a', '2300', 'party', xpc.partner_id, 'cents', -xpc.amount_cents))
              when 12 then jsonb_build_array(jsonb_build_object('a', '2300', 'party', xpc.partner_id, 'cents', xpc.amount_cents), jsonb_build_object('a', '1010', 'cents', -xpc.amount_cents))
              else jsonb_build_array(jsonb_build_object('a', '2300', 'party', xpc.partner_id, 'cents', xpc.amount_cents), jsonb_build_object('a', '6010', 'cents', -xpc.amount_cents)) end);
        when 14, 15, 16 then
          select * into xsr from zil.shop_referral_rewards where id = r.i::uuid;
          perform app.ledger_post(r.k, 'referral', app.ledger_day(case r.o when 14 then coalesce(xsr.due_at, xsr.paid_at, xsr.created_at) when 15 then xsr.paid_at else now() end), xsr.reference,
            case r.o when 14 then 'Print shop referral reward earned' when 15 then 'Print shop referral reward paid' else 'Print shop referral reward voided' end,
            case r.o
              when 14 then jsonb_build_array(jsonb_build_object('a', '6020', 'cents', xsr.amount_cents), jsonb_build_object('a', '2300', 'party', xsr.referrer_id, 'cents', -xsr.amount_cents))
              when 15 then jsonb_build_array(jsonb_build_object('a', '2300', 'party', xsr.referrer_id, 'cents', xsr.amount_cents), jsonb_build_object('a', '1010', 'cents', -xsr.amount_cents))
              else jsonb_build_array(jsonb_build_object('a', '2300', 'party', xsr.referrer_id, 'cents', xsr.amount_cents), jsonb_build_object('a', '6020', 'cents', -xsr.amount_cents)) end);
        when 17 then
          select * into xi from zil.investments where id = r.i::uuid;
          perform app.ledger_post(r.k, 'investor', xi.invested_on, xi.number, 'Investor money received for ' || xi.number,
            jsonb_build_array(jsonb_build_object('a', '1010', 'cents', xi.amount_cents), jsonb_build_object('a', '2500', 'party', xi.id, 'cents', -xi.amount_cents)));
        when 18, 19 then
          select * into xir from zil.investor_returns where investment_id = split_part(r.i, '|', 1)::uuid and month = split_part(r.i, '|', 2)::date;
          select * into xi from zil.investments where id = xir.investment_id;
          perform app.ledger_post(r.k, 'investor', case when r.o = 18 then (xir.month + interval '1 month - 1 day')::date else app.ledger_day(xir.paid_at) end, xi.number,
            case when r.o = 19 then 'Investor Return paid for ' when xir.mode = 'reinvest' then 'Investor Return reinvested for ' else 'Investor Return earned for ' end || xi.number || ', ' || to_char(xir.month, 'FMMonth YYYY'),
            case when r.o = 18 then jsonb_build_array(jsonb_build_object('a', '6700', 'cents', xir.return_cents), jsonb_build_object('a', case when xir.mode = 'reinvest' then '2500' else '2510' end, 'party', xi.id, 'cents', -xir.return_cents))
              else jsonb_build_array(jsonb_build_object('a', '2510', 'party', xi.id, 'cents', xir.return_cents), jsonb_build_object('a', '1010', 'cents', -xir.return_cents)) end);
        else
          -- an ended investment: the invested amount and reinvested Returns are paid back (the agreement's ending)
          select * into xi from zil.investments where id = r.i::uuid;
          select coalesce(sum(credit_cents - debit_cents), 0) into v_amt from zil.journal_lines where account_code = '2500' and party_id = xi.id;
          if v_amt > 0 then
            perform app.ledger_post(r.k, 'investor', xi.ended_on, xi.number, 'Invested amount paid back for ' || xi.number,
              jsonb_build_array(jsonb_build_object('a', '2500', 'party', xi.id, 'cents', v_amt), jsonb_build_object('a', '1010', 'cents', -v_amt)));
          end if;
      end case;
      if exists (select 1 from zil.journal where source_key = r.k) then v_n := v_n + 1; end if;
    exception when others then
      v_err := v_err + 1;
      if not exists (select 1 from app.todo where source = 'ledger:' || r.k and done_at is null) then
        insert into app.todo (title, priority, source, kind, role, detail, url, due)
        values ('The ledger could not post ' || r.k || ': check it on the Accounting page', 2, 'ledger:' || r.k, 'money', 'finance', left(sqlerrm, 300), '/staff/accounting?view=journal', v_today + 2);
      end if;
    end;
  end loop;
  -- a problem that posted since is done
  update app.todo t set done_at = now() where t.source like 'ledger:%' and t.done_at is null and exists (select 1 from zil.journal j where j.source_key = substr(t.source, 8));
  return jsonb_build_object('posted', v_n, 'failed', v_err);
end $$;

-- An expense removed after it was posted gets its reversing entry (the books never lose a line).
alter table zil.expenses add column tax_cents bigint not null default 0 check (tax_cents >= 0);
alter table zil.expenses add constraint expenses_tax_inside check (tax_cents < amount_cents);
select pg_temp.patch_fn('app.expense_remove(jsonb)'::regprocedure, $o$  delete from zil.expenses where id = e.id;$o$,
  $n$  perform app.ledger_post('exp_rm:' || e.id, 'reversal', (now() at time zone 'America/Toronto')::date, null, 'Expense removed: ' || e.vendor,
    (select jsonb_agg(jsonb_build_object('a', l.account_code, 'cents', l.credit_cents - l.debit_cents)) from zil.journal_lines l join zil.journal j on j.id = l.journal_id where j.source_key = 'exp:' || e.id))
  from zil.journal where source_key = 'exp:' || e.id;
  delete from zil.expenses where id = e.id;$n$);
-- the GST/HST inside an expense (optional, in dollars), so the return claims it as an input tax credit
select pg_temp.patch_fn('app.expense_add(jsonb)'::regprocedure, $o$  returning id into v_id;$o$,
  $n$  returning id into v_id;
  if coalesce(btrim(p ->> 'tax'), '') <> '' then
    if btrim(p ->> 'tax') !~ '^[0-9]{1,7}([.][0-9]{1,2})?$' or round(btrim(p ->> 'tax')::numeric * 100) >= v_cents then raise exception 'Give the GST/HST inside the amount in dollars, less than the amount.' using errcode = '22023'; end if;
    update zil.expenses set tax_cents = round(btrim(p ->> 'tax')::numeric * 100)::bigint where id = v_id;
  end if;$n$);

-- ---------------------------------------------------------------- reports (one read for the page, the exports and the email)
create function app.ledger_party(p_code text, p_party uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when p_party is null then null
    when p_code = '2000' then (select name from zil.print_shops where id = p_party)
    when p_code = '2300' then coalesce((select name from zil.partners where id = p_party), (select name from zil.print_shops where id = p_party))
    when p_code in ('2500', '2510') then (select v.name || ' (' || i.number || ')' from zil.investments i join zil.investors v on v.id = i.investor_id where i.id = p_party)
  end $$;

create function app.ledger_report(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_view text := coalesce(nullif(p ->> 'view', ''), 'tb'); v_today date := (now() at time zone 'America/Toronto')::date;
  v_from date := coalesce(nullif(p ->> 'from', '')::date, date_trunc('month', v_today)::date); v_to date := coalesce(nullif(p ->> 'to', '')::date, v_today); v jsonb;
  v_101 bigint; v_103 bigint; v_104 bigint; v_106 bigint;
begin
  if v_to < v_from then raise exception 'The end date is before the start date.' using errcode = '22023'; end if;
  v := jsonb_build_object('view', v_view, 'from', v_from, 'to', v_to, 'currency', 'CAD',
    'periods', (select coalesce(jsonb_agg(jsonb_build_object('month', month, 'closed_at', closed_at, 'by', (select name from app.staff where id = closed_by)) order by month desc), '[]'::jsonb) from zil.ledger_periods where closed_at is not null),
    'problems', (select count(*) from app.todo where source like 'ledger:%' and done_at is null));
  if v_view = 'tb' then
    return v || jsonb_build_object('rows', (select coalesce(jsonb_agg(jsonb_build_object('code', a.code, 'name', a.name, 'type', a.type, 'debit_cents', coalesce(t.d, 0), 'credit_cents', coalesce(t.c, 0)) order by a.code), '[]'::jsonb)
      from zil.gl_accounts a left join (select l.account_code, sum(l.debit_cents) d, sum(l.credit_cents) c from zil.journal_lines l join zil.journal j on j.id = l.journal_id where j.posted_on <= v_to group by 1) t on t.account_code = a.code
      where coalesce(t.d, 0) + coalesce(t.c, 0) > 0));
  elsif v_view = 'pl' then
    select v || jsonb_build_object('rows', coalesce(jsonb_agg(jsonb_build_object('code', code, 'name', name, 'type', type, 'cents', cents) order by code) filter (where cents <> 0), '[]'::jsonb),
        'revenue_cents', coalesce(sum(cents) filter (where type = 'revenue'), 0), 'expense_cents', coalesce(sum(cents) filter (where type = 'expense'), 0),
        'net_cents', coalesce(sum(cents) filter (where type = 'revenue'), 0) - coalesce(sum(cents) filter (where type = 'expense'), 0)) into v
      from (select a.code, a.name, a.type, coalesce(sum(case when a.type = 'revenue' then l.credit_cents - l.debit_cents else l.debit_cents - l.credit_cents end), 0)::bigint cents
        from zil.gl_accounts a left join zil.journal_lines l on l.account_code = a.code and exists (select 1 from zil.journal j where j.id = l.journal_id and j.posted_on between v_from and v_to)
        where a.type in ('revenue', 'expense') group by a.code, a.name, a.type) s;
    return v;
  elsif v_view = 'bs' then
    return v || (select jsonb_build_object('rows', coalesce(jsonb_agg(jsonb_build_object('code', code, 'name', name, 'type', type, 'cents', cents) order by code) filter (where type in ('asset', 'liability', 'equity') and cents <> 0), '[]'::jsonb),
        'assets_cents', coalesce(sum(cents) filter (where type = 'asset'), 0), 'liabilities_cents', coalesce(sum(cents) filter (where type = 'liability'), 0),
        'earnings_cents', coalesce(sum(cents) filter (where type = 'revenue'), 0) - coalesce(sum(cents) filter (where type = 'expense'), 0),
        'equity_cents', coalesce(sum(cents) filter (where type = 'equity'), 0) + coalesce(sum(cents) filter (where type = 'revenue'), 0) - coalesce(sum(cents) filter (where type = 'expense'), 0))
      from (select a.code, a.name, a.type, coalesce(sum(case when a.type in ('asset', 'expense') then l.debit_cents - l.credit_cents else l.credit_cents - l.debit_cents end), 0)::bigint cents
        from zil.gl_accounts a left join zil.journal_lines l on l.account_code = a.code and exists (select 1 from zil.journal j where j.id = l.journal_id and j.posted_on <= v_to) group by a.code, a.name, a.type) s);
  elsif v_view = 'gl' then
    return v || jsonb_build_object('account', nullif(p ->> 'account', ''), 'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', j.id, 'posted_on', j.posted_on, 'kind', j.kind, 'ref', j.ref, 'memo', j.memo, 'code', l.account_code,
        'name', a.name, 'debit_cents', l.debit_cents, 'credit_cents', l.credit_cents, 'party', app.ledger_party(l.account_code, l.party_id)) order by j.posted_on, j.id, l.id), '[]'::jsonb)
      from (select * from zil.journal j where j.posted_on between v_from and v_to order by j.posted_on desc, j.id desc limit 2000) j join zil.journal_lines l on l.journal_id = j.id join zil.gl_accounts a on a.code = l.account_code
      where coalesce(p ->> 'account', '') = '' or l.account_code = p ->> 'account'));
  elsif v_view = 'tax' then
    -- the GST/HST return (GST34) for the period: 101 sales, 103 tax collected, 104 adjustments (tax given back on refunds),
    -- 105 total, 106 and 108 input tax credits, 109 net tax (positive: to remit; negative: a refund to claim)
    select coalesce(sum(l.credit_cents - l.debit_cents), 0) into v_101 from zil.journal_lines l join zil.journal j on j.id = l.journal_id join zil.gl_accounts a on a.code = l.account_code where a.cra_line = '101' and j.posted_on between v_from and v_to;
    select coalesce(sum(l.credit_cents), 0), -coalesce(sum(l.debit_cents), 0) into v_103, v_104 from zil.journal_lines l join zil.journal j on j.id = l.journal_id where l.account_code = '2200' and j.kind in ('payment', 'refund', 'reversal', 'manual') and j.posted_on between v_from and v_to
      and not (j.kind = 'manual' and l.debit_cents > 0 and exists (select 1 from zil.journal_lines b where b.journal_id = j.id and b.account_code in ('1000', '1010') and b.credit_cents > 0));  -- a remittance to the CRA is not an adjustment
    select coalesce(sum(l.debit_cents - l.credit_cents), 0) into v_106 from zil.journal_lines l join zil.journal j on j.id = l.journal_id where l.account_code = '1300' and j.posted_on between v_from and v_to;
    return v || jsonb_build_object('lines', jsonb_build_array(
      jsonb_build_object('line', '101', 'label', 'Sales and other revenue', 'cents', v_101), jsonb_build_object('line', '103', 'label', 'GST/HST collected or collectible', 'cents', v_103),
      jsonb_build_object('line', '104', 'label', 'Adjustments (tax given back on refunds)', 'cents', v_104), jsonb_build_object('line', '105', 'label', 'Total GST/HST and adjustments', 'cents', v_103 + v_104),
      jsonb_build_object('line', '106', 'label', 'Input tax credits (ITCs)', 'cents', v_106), jsonb_build_object('line', '108', 'label', 'Total ITCs and adjustments', 'cents', v_106),
      jsonb_build_object('line', '109', 'label', 'Net tax', 'cents', v_103 + v_104 - v_106)));
  elsif v_view = 'payouts' then
    return v || jsonb_build_object('rows', (select coalesce(jsonb_agg(jsonb_build_object('code', o.account_code, 'what', a.name, 'party_id', o.party_id, 'name', coalesce(app.ledger_party(o.account_code, o.party_id), 'Closed account'), 'cents', o.owed)
        order by o.account_code, o.owed desc), '[]'::jsonb)
      from (select account_code, party_id, sum(credit_cents - debit_cents) owed from zil.journal_lines where account_code in ('2000', '2300', '2510') group by 1, 2 having sum(credit_cents - debit_cents) <> 0) o
      join zil.gl_accounts a on a.code = o.account_code),
      'total_cents', (select coalesce(sum(credit_cents - debit_cents), 0) from zil.journal_lines where account_code in ('2000', '2300', '2510')));
  elsif v_view = 'journal' then
    return v || jsonb_build_object('accounts', (select jsonb_agg(jsonb_build_object('code', code, 'name', name) order by code) from zil.gl_accounts where active),
      'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', j.id, 'posted_on', j.posted_on, 'kind', j.kind, 'ref', j.ref, 'memo', j.memo, 'by', (select name from app.staff where id = j.created_by),
        'reversed', exists (select 1 from zil.journal r where r.source_key = 'reverse:' || j.id),
        'lines', (select jsonb_agg(jsonb_build_object('code', l.account_code, 'debit_cents', l.debit_cents, 'credit_cents', l.credit_cents) order by l.id) from zil.journal_lines l where l.journal_id = j.id)) order by j.id desc), '[]'::jsonb)
      from (select * from zil.journal where kind in ('manual', 'reversal') and posted_on between v_from and v_to order by id desc limit 300) j),
      'audit', (select coalesce(jsonb_agg(jsonb_build_object('at', a.at, 'action', a.action, 'subject', a.subject, 'by', (select name from app.staff where id::text = a.actor)) order by a.at desc), '[]'::jsonb)
        from (select * from app.audit_log where action like 'ledger.%' order by at desc limit 50) a));
  end if;
  raise exception 'Choose a report.' using errcode = '22023';
end $$;

create function app.accounting_view(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not app.money_role_ok() then raise exception 'This is for Finance and Admin.' using errcode = '42501'; end if;
  return app.ledger_report(p);
exception when invalid_datetime_format or datetime_field_overflow then raise exception 'Enter dates as YYYY-MM-DD.' using errcode = '22023';
end $$;

-- A manual entry (up to 8 lines: account_N, debit_N, credit_N) or the reversal of a manual entry; both audited.
create function app.ledger_entry(p jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_lines jsonb := '[]'; n integer; v_a text; v_d bigint; v_c bigint; v_sd bigint := 0; v_sc bigint := 0; v_id bigint; j zil.journal;
  v_on date := coalesce(nullif(p ->> 'posted_on', '')::date, (now() at time zone 'America/Toronto')::date); v_memo text := btrim(left(coalesce(p ->> 'memo', ''), 300));
begin
  if not app.money_role_ok() then raise exception 'This is for Finance and Admin.' using errcode = '42501'; end if;
  if p ->> 'action' = 'reverse' then
    select * into j from zil.journal where id = nullif(btrim(p ->> 'id'), '')::bigint and kind = 'manual';
    if j.id is null then raise exception 'Only a manual entry can be reversed here. Give its entry number.' using errcode = '22023'; end if;
    v_id := app.ledger_post('reverse:' || j.id, 'reversal', v_on, j.ref, 'Reverses entry ' || j.id || ': ' || j.memo,
      (select jsonb_agg(jsonb_build_object('a', l.account_code, 'party', l.party_id, 'cents', l.credit_cents - l.debit_cents)) from zil.journal_lines l where l.journal_id = j.id), p_staff);
    if v_id is null then raise exception 'This entry was already reversed.' using errcode = '22023'; end if;
  else
    if length(v_memo) < 2 then raise exception 'Say what the entry is for.' using errcode = '22023'; end if;
    if v_on > (now() at time zone 'America/Toronto')::date then raise exception 'Date the entry today or earlier.' using errcode = '22023'; end if;
    for n in 1..8 loop
      v_a := nullif(btrim(p ->> ('account_' || n)), '');
      v_d := coalesce(round(nullif(btrim(p ->> ('debit_' || n)), '')::numeric * 100), 0); v_c := coalesce(round(nullif(btrim(p ->> ('credit_' || n)), '')::numeric * 100), 0);
      continue when v_a is null and v_d = 0 and v_c = 0;
      if v_a is null or not exists (select 1 from zil.gl_accounts where code = v_a and active) then raise exception 'Line %: choose an account.', n using errcode = '22023'; end if;
      if v_d < 0 or v_c < 0 or (v_d > 0) = (v_c > 0) then raise exception 'Line %: enter a debit or a credit, not both.', n using errcode = '22023'; end if;
      v_lines := v_lines || jsonb_build_array(jsonb_build_object('a', v_a, 'cents', v_d - v_c)); v_sd := v_sd + v_d; v_sc := v_sc + v_c;
    end loop;
    if jsonb_array_length(v_lines) < 2 then raise exception 'An entry needs at least two lines.' using errcode = '22023'; end if;
    if v_sd <> v_sc then raise exception 'Debits (%) and credits (%) must be equal.', app.money(v_sd), app.money(v_sc) using errcode = '22023'; end if;
    v_id := app.ledger_post('manual:' || gen_random_uuid(), 'manual', v_on, nullif(btrim(left(p ->> 'ref', 80)), ''), v_memo, v_lines, p_staff);
  end if;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'ledger.' || coalesce(p ->> 'action', 'entry'), v_id::text,
    jsonb_build_object('memo', coalesce(nullif(v_memo, ''), j.memo), 'on', v_on, 'lines', v_lines));
  return jsonb_build_object('ok', true, 'id', v_id);
exception when invalid_text_representation or invalid_datetime_format or datetime_field_overflow or numeric_value_out_of_range then
  raise exception 'Enter amounts like 12.50, entry numbers as digits and dates as YYYY-MM-DD.' using errcode = '22023';
end $$;

-- Close a month (Finance or Admin, a month that has ended, nothing waiting to post) or reopen it (Admin only).
create function app.ledger_period_set(p jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_m date := date_trunc('month', nullif(p ->> 'month', '')::date)::date;
begin
  if not app.money_role_ok() then raise exception 'This is for Finance and Admin.' using errcode = '42501'; end if;
  if v_m is null then raise exception 'Choose a month.' using errcode = '22023'; end if;
  if p ->> 'action' = 'reopen' then
    if not exists (select 1 from app.staff where id = p_staff and (role = 'admin' or owner)) then raise exception 'This is for administrators.' using errcode = '42501'; end if;
    update zil.ledger_periods set closed_at = null, closed_by = null where month = v_m and closed_at is not null;
    if not found then raise exception 'That month is open.' using errcode = '22023'; end if;
  else
    if v_m >= date_trunc('month', now() at time zone 'America/Toronto')::date then raise exception 'Only a month that has ended can be closed.' using errcode = '22023'; end if;
    if exists (select 1 from app.todo where source like 'ledger:%' and done_at is null) then raise exception 'Some money events could not be posted yet. Fix them first (they are on the To-do list).' using errcode = '22023'; end if;
    insert into zil.ledger_periods (month, closed_at, closed_by) values (v_m, now(), p_staff)
    on conflict (month) do update set closed_at = now(), closed_by = p_staff where zil.ledger_periods.closed_at is null;
    if not found then raise exception 'That month is already closed.' using errcode = '22023'; end if;
  end if;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'ledger.' || coalesce(nullif(p ->> 'action', ''), 'close'), v_m::text, '{}'::jsonb);
  return jsonb_build_object('ok', true);
exception when invalid_datetime_format or datetime_field_overflow then raise exception 'Choose a month.' using errcode = '22023';
end $$;

-- The tick job: post what is new, then on the set day the statement of last month to each Finance person (Admin's
-- staff address when nobody has the Finance role), once.
create function app.ledger_job() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_sweep jsonb := app.ledger_sweep(2000); v_today date := (now() at time zone 'America/Toronto')::date; v_month date := (date_trunc('month', now() at time zone 'America/Toronto') - interval '1 month')::date;
  v_end date; v_pl jsonb; v_vars jsonb; v_day integer := least(greatest(coalesce((app.setting('ledger') ->> 'statement_day')::integer, 1), 1), 28); r record; v_sent integer := 0;
begin
  v_end := (v_month + interval '1 month - 1 day')::date;
  if coalesce((app.setting('ledger') ->> 'statement_on')::boolean, true) and app.ledger_on() and extract(day from v_today) >= v_day
     and exists (select 1 from zil.journal where posted_on <= v_end) and not exists (select 1 from zil.ledger_periods where month = v_month and statement_at is not null) then
    insert into zil.ledger_periods (month, statement_at) values (v_month, now()) on conflict (month) do update set statement_at = now();
    v_pl := app.ledger_report(jsonb_build_object('view', 'pl', 'from', v_month, 'to', v_end));
    v_vars := jsonb_build_object('month', to_char(v_month, 'FMMonth YYYY'), 'from', v_month, 'to', v_end, 'revenue', app.money((v_pl ->> 'revenue_cents')::bigint),
      'expenses', app.money((v_pl ->> 'expense_cents')::bigint), 'net', app.money((v_pl ->> 'net_cents')::bigint),
      'net_tax', app.money((select (x ->> 'cents')::bigint from jsonb_array_elements(app.ledger_report(jsonb_build_object('view', 'tax', 'from', v_month, 'to', v_end)) -> 'lines') x where x ->> 'line' = '109')),
      'owed', app.money((app.ledger_report(jsonb_build_object('view', 'payouts')) ->> 'total_cents')::bigint),
      'problems', (select count(*) from app.todo where source like 'ledger:%' and done_at is null));
    for r in select email from app.staff where role = 'finance' and active order by email loop
      perform app.email_enqueue('staff_ledger_statement', r.email, v_vars, 'staff', 'ledger_statement:' || v_month || ':' || r.email);
      v_sent := v_sent + 1;
    end loop;
    if v_sent = 0 then perform app.email_staff('staff_ledger_statement', v_vars, 'ledger_statement:' || v_month); v_sent := 1; end if;
  end if;
  return v_sweep || jsonb_build_object('statements', v_sent);
end $$;

-- ---------------------------------------------------------------- the door
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    else raise exception 'That action is not available.'$o$,
  $n$    when 'staff_read:accounting' then return app.accounting_view(p);
    when 'staff_do:ledger_entry' then return app.ledger_entry(p, p_staff);
    when 'staff_do:ledger_period' then return app.ledger_period_set(p, p_staff);
    else raise exception 'That action is not available.'$n$);

do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'app' and p.prokind = 'f' and p.proname = any (array['journal_balanced', 'journal_frozen', 'journal_period', 'ledger_on', 'ledger_post', 'ledger_alloc',
              'ledger_order_parts', 'ledger_day', 'ledger_sweep', 'ledger_party', 'ledger_report', 'accounting_view', 'ledger_entry', 'ledger_period_set', 'ledger_job']) loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.sig::text not like '%journal_%' then execute format('grant execute on function %s to service_role', f.sig); end if;
  end loop;
end $$;

-- the backfill: every money event already in the database is posted now
select app.ledger_sweep(1000000);

update app.schema_marker set version = 48, applied_at = now();
