-- 0226 Money that came in twice, every refund told, emails on the order, and charges of print shops with a number (REQ-150).
--   * more money than an order owes, by e-Transfer: a person accepts it and ticks that it is more. The order gets its part, the rest is kept
--     apart and is one To do for Finance, made in the same transaction. It closes when the money went back or was credited
--   * a refund of a part is emailed to the customer, once, with the amount and how it was sent
--   * the emails a customer wrote back show on the order and on the customer
--   * a charge to a print shop has a number, and the shop is told when it is made, paid, still open after a month, or void
-- No money moves here. Nothing goes out about anything older than this migration.
-- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzz_gaps_jan1.sql
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- ---- more than an order owes, by e-Transfer ------------------------------------------------------------------------------------------
-- each time a part of it left again: sent back to the customer, or put on another order of theirs
create table zil.extra_returns (
  id           uuid primary key default gen_random_uuid(),
  extra_id     uuid not null references zil.extra_payments (id) on delete cascade,
  kind         text not null check (kind in ('back', 'credit', 'mistake')),
  amount_cents bigint not null check (amount_cents > 0),
  ref          text not null unique check (length(ref) between 3 and 120),
  to_order_id  uuid references zil.orders (id) on delete set null,
  staff_id     uuid references app.staff (id) on delete set null,
  at           timestamptz not null default now(),
  check (kind = 'credit' or to_order_id is null)
);
-- it never arrived, or was typed by mistake. The row stays for the record, and its reference is free again.
alter table zil.extra_payments add column mistake_at timestamptz, add column mistake_why text check (length(mistake_why) <= 300), add constraint extra_payments_mistake check ((mistake_at is null) = (mistake_why is null));
create index extra_returns_extra on zil.extra_returns (extra_id);
create index extra_returns_order on zil.extra_returns (to_order_id) where to_order_id is not null;
create index extra_returns_staff on zil.extra_returns (staff_id) where staff_id is not null;
alter table zil.extra_returns enable row level security;
revoke all on zil.extra_returns from public, anon, authenticated;

-- the title of the one To do: what came in too much, and what is still here
create function app.extra_title(x zil.extra_payments, p_number text) returns text
language sql immutable set search_path = pg_catalog, pg_temp as $$
  select case x.reason when 'double' then 'Paid twice on ' || p_number || ': give back ' || app.money(x.amount_cents - x.returned_cents) || ' or credit it'
                       when 'cancelled' then 'Paid on cancelled order ' || p_number || ': give back ' || app.money(x.amount_cents - x.returned_cents) || ' or credit it'
                       else 'Too much came in on ' || p_number || ': give back ' || app.money(x.amount_cents - x.returned_cents) || ' or credit it' end $$;

create function app.payment_over(o zil.orders, p_key text, p_amount bigint, p_reason text, p_staff uuid) returns uuid
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare x zil.extra_payments;
begin
  if p_staff is null then raise exception 'A person accepts each e-Transfer and records it.' using errcode = '22023'; end if;
  insert into zil.extra_payments (order_id, stripe_ref, amount_cents, reason) values (o.id, p_key, p_amount, p_reason) returning * into x;
  insert into zil.order_events (order_id, kind, staff_id, note) values (o.id, 'payment_extra', p_staff, app.money(p_amount) || ' more than the order owes arrived by e-Transfer. Finance gives it back or credits it.');
  insert into app.todo (title, priority, source, kind, role, detail, url, object_id, due)
  values (app.extra_title(x, o.number), 1, 'extra_payment:' || x.id, 'money', 'finance',
    'It is not part of the order. Under Payment, record what you sent back, or put it on another order of this customer that still owes money. This closes by itself when nothing is left.', '/staff/orders/' || o.id || '#payment', o.id::text, app.today());
  perform app.live_bump(array['orders', 'money', 'todos']);
  return x.id;
end $$;

select pg_temp.patch_fn('app.order_payment(jsonb, uuid)'::regprocedure, $o$v_in bigint; v_other text;$o$, $n$v_in bigint; v_other text; v_over bigint; v_was text;$n$);
-- the order of locks of a bank email: the receipts, the code, then the order
select pg_temp.patch_fn('app.order_payment(jsonb, uuid)'::regprocedure, $o$  if v_do = 'payment' then perform app.promo_lock($o$,
  $n$  if v_do = 'payment' and coalesce(p ->> 'over', '') in ('on', 'true') then perform pg_advisory_xact_lock(hashtext('app.bank_receipt')); end if;
  if v_do = 'payment' then perform app.promo_lock($n$);
select pg_temp.patch_fn('app.order_payment(jsonb, uuid)'::regprocedure, $o$where y.stripe_ref = v_key;$o$, $n$where y.stripe_ref = v_key
    union all select x.number from zil.extra_payments y join zil.orders x on x.id = y.order_id where y.stripe_ref = v_key
    union all select x.number from zil.extra_returns z join zil.extra_payments y on y.id = z.extra_id join zil.orders x on x.id = y.order_id where z.ref = v_key limit 1;$n$);
select pg_temp.patch_fn('app.order_payment(jsonb, uuid)'::regprocedure, $o$    o := app.order_money_in(o.id, v_cents, v_key, p_staff);$o$, $n$    v_over := v_cents - app.order_due(o); v_was := o.status;
    if v_over > 0 and coalesce(p ->> 'over', '') in ('on', 'true') then
      -- the order is paid only with what it owes; the rest is not its money
      if v_over < v_cents then o := app.order_money_in(o.id, v_cents - v_over, v_key, p_staff); end if;
      perform app.payment_over(o, v_key, v_over, case when v_was = 'cancelled' then 'cancelled' when v_over < v_cents then 'amount' else 'double' end, p_staff);
      -- the bank's own email about this e-Transfer is settled with it
      perform app._bank_pair(b.id) from app.bank_receipt b where b.status = 'new' and b.bank_reference = upper(regexp_replace(v_ref, '[^A-Za-z0-9]', '', 'g'));
    else
      o := app.order_money_in(o.id, v_cents, v_key, p_staff);
    end if;$n$);

-- the customer hears once that money came in beside the order, by e-Transfer or card: what arrived, and that the rest goes back or is credited
create function app.extra_told() returns trigger
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare o zil.orders; v_on bigint;
begin
  select * into o from zil.orders where id = new.order_id;
  select coalesce(sum(amount_cents), 0) into v_on from zil.payments where stripe_ref = new.stripe_ref and kind = 'payment' and order_id = o.id;
  perform app.email_enqueue('customer_payment_extra', (select email from zil.customers where id = o.customer_id), app.order_email_vars(o) || jsonb_build_object('arrived', app.money(new.amount_cents + v_on), 'extra', app.money(new.amount_cents),
    'on_order', case when v_on > 0 then app.money(v_on) end, 'why', new.reason, 'method', case when new.stripe_ref like 'etransfer:%' then 'etransfer' else 'card' end), 'transactional', 'extra_put:' || new.id);
  return new;
end $$;
create trigger extra_told after insert on zil.extra_payments for each row execute function app.extra_told();

-- Money above an order that never arrived, or was typed by mistake: what waits comes off, and what was credited to another order is taken off
-- there, so that order owes it again. The caller holds the orders. Gives back what was still waiting.
create function app.extra_undo(p_extra uuid, p_why text, p_staff uuid) returns bigint
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare x zil.extra_payments; z record; v_open bigint;
begin
  select * into x from zil.extra_payments where id = p_extra for update;
  for z in select r.id, r.to_order_id, w.number, y.id pay from zil.extra_returns r join zil.payments y on y.stripe_ref = r.ref join zil.orders w on w.id = r.to_order_id where r.extra_id = x.id and r.kind = 'credit' order by w.id, r.id loop
    begin
      perform set_config('app.extra_undo', 'on', true);
      perform app.order_payment_fix(jsonb_build_object('id', z.to_order_id, 'payment_id', z.pay, 'reason', p_why), p_staff);
      perform set_config('app.extra_undo', '', true);
    exception when sqlstate '22023' then raise exception 'Order %, where a part was credited: %', z.number, sqlerrm using errcode = '22023';
    end;
    update zil.extra_returns set ref = left(ref || ' never arrived ' || id, 120) where id = z.id;
  end loop;
  v_open := x.amount_cents - x.returned_cents;
  if v_open > 0 then insert into zil.extra_returns (extra_id, kind, amount_cents, ref, staff_id) values (x.id, 'mistake', v_open, 'mistake:' || x.id, p_staff); end if;
  perform set_config('app.extra_credit', 'on', true);   -- nothing goes back
  update zil.extra_payments set mistake_at = now(), mistake_why = p_why, stripe_ref = stripe_ref || ' never arrived ' || id, returned_cents = amount_cents, returned_at = now() where id = x.id;
  perform set_config('app.extra_credit', '', true);
  insert into zil.order_events (order_id, kind, staff_id, note) values (x.order_id, 'payment_extra', p_staff, app.money(x.amount_cents) || ' above the order never arrived: ' || p_why);
  update app.todo set done_at = now() where source = 'extra_payment:' || x.id and done_at is null;
  return v_open;
end $$;

-- a credit is part of the e-Transfer it came with: taken back here alone, the money would be on no list any more
select pg_temp.patch_fn('app.order_payment_fix(jsonb, uuid)'::regprocedure, $o$  if o.status = 'refunded' then raise$o$, $n$  if coalesce(current_setting('app.extra_undo', true), '') <> 'on' and exists (select 1 from zil.extra_returns z where z.ref = y.stripe_ref and z.kind = 'credit') then
    raise exception 'This money was credited from order %, where it was more than that order owed, so it stays here. If it never arrived, say so on that order. To give it back, send it from the bank, then record the refund on this order.',
      (select w.number from zil.extra_returns z join zil.extra_payments e on e.id = z.extra_id join zil.orders w on w.id = e.order_id where z.ref = y.stripe_ref) using errcode = '22023'; end if;
  if o.status = 'refunded' then raise$n$);
-- The part on the order and the part above it are one e-Transfer. Owed $500.00, $550.00 came: it bounces, so $500.00 is owed again and nothing
-- waits to go back. $5,000.00 typed for $500.00 and put right: $500.00 is paid, and nothing waits.
select pg_temp.patch_fn('app.order_payment_fix(jsonb, uuid)'::regprocedure, $o$x record; b app.bank_receipt;$o$, $n$x record; b app.bank_receipt; e zil.extra_payments; v_all bigint; v_put bigint; v_rest bigint := 0;$n$);
select pg_temp.patch_fn('app.order_payment_fix(jsonb, uuid)'::regprocedure, $o$  if v_cents = y.amount_cents and v_target is null then$o$, $n$  select * into e from zil.extra_payments where stripe_ref = y.stripe_ref for update;
  if exists (select 1 from zil.extra_returns z where z.extra_id = e.id and z.kind = 'back') then raise exception 'Part of this e-Transfer was sent back to the customer, so it stays as it is.' using errcode = '22023'; end if;
  if e.returned_cents > 0 then raise exception 'Part of this e-Transfer was above the order and is credited to another order. If it never arrived, say so beside that money first. Then put the rest right here.' using errcode = '22023'; end if;
  v_all := y.amount_cents + coalesce(e.amount_cents, 0); v_put := coalesce(v_cents, v_all);
  if v_cents = v_all and v_target is null then$n$);
select pg_temp.patch_fn('app.order_payment_fix(jsonb, uuid)'::regprocedure, 'if b.id is not null and v_cents <> y.amount_cents then', 'if b.id is not null and v_cents <> v_all then');
select pg_temp.patch_fn('app.order_payment_fix(jsonb, uuid)'::regprocedure, $o$  v_key := y.stripe_ref;
$o$, $n$  v_key := y.stripe_ref;
  if e.id is not null then perform app.extra_undo(e.id, v_why, p_staff); end if;
$n$);
select pg_temp.patch_fn('app.order_payment_fix(jsonb, uuid)'::regprocedure, '- t.paid_cents >= coalesce(v_cents, y.amount_cents) then', '- t.paid_cents >= (case when e.id is null then v_put else 1 end) then');
select pg_temp.patch_fn('app.order_payment_fix(jsonb, uuid)'::regprocedure, $o$    t := app.order_money_in(coalesce(v_target, o.id), coalesce(v_cents, y.amount_cents), v_key, p_staff);$o$,
  $n$    select * into t from zil.orders where id = coalesce(v_target, o.id);
    if e.id is not null and app.order_due(t) > 0 then v_rest := greatest(v_put - app.order_due(t), 0); end if;   -- it came with more than the order owes, and still does
    t := app.order_money_in(t.id, v_put - v_rest, v_key, p_staff);
    if v_rest > 0 then perform app.payment_over(t, v_key, v_rest, 'amount', p_staff); end if;$n$);
select pg_temp.patch_fn('app.order_payment_fix(jsonb, uuid)'::regprocedure, $o$app.money(coalesce(v_cents, y.amount_cents)) || case when v_target is null$o$, $n$app.money(v_put) || case when v_target is null$n$);
select pg_temp.patch_fn('app.order_payment_fix(jsonb, uuid)'::regprocedure, $o$jsonb_build_object('removed', app.money(y.amount_cents), 'received'$o$, $n$jsonb_build_object('removed', app.money(v_all), 'received'$n$);
select pg_temp.patch_fn('app.order_payment_fix(jsonb, uuid)'::regprocedure, $o$'amount_cents', y.amount_cents, 'reference', v_key$o$, $n$'amount_cents', v_all, 'reference', v_key$n$);
select pg_temp.patch_fn('app.order_payment_fix(jsonb, uuid)'::regprocedure, $o$app.money(y.amount_cents) || ' taken back on order '$o$, $n$app.money(v_all) || ' taken back on order '$n$);

-- the bank's email names all of it: the part of the order and the rest
select pg_temp.patch_fn('app._bank_paid(date)'::regprocedure, $o$null), y.amount_cents, (y.at$o$, $n$null), y.amount_cents + coalesce((select x.amount_cents from zil.extra_payments x where x.stripe_ref = y.stripe_ref), 0), (y.at$n$);
select pg_temp.patch_fn('app._bank_paid(date)'::regprocedure, $o$y.at >= p_since::timestamp at time zone 'America/Toronto'$o$, $n$y.at >= p_since::timestamp at time zone 'America/Toronto'
  union all
  select 'order:' || o.id, o.number, array_remove(array[o.customer_name, c.name], null), x.amount_cents, (x.at at time zone 'America/Toronto')::date, substring(x.stripe_ref from '^etransfer:([^a-z]+)$'), 'extra:' || x.id
    from zil.extra_payments x join zil.orders o on o.id = x.order_id join zil.customers c on c.id = o.customer_id
   where x.stripe_ref like 'etransfer:%' and x.mistake_at is null and x.at >= p_since::timestamp at time zone 'America/Toronto' and not exists (select 1 from zil.payments y where y.stripe_ref = x.stripe_ref)$n$);

-- Finance records what it did with that money: sent back from the bank, or credited to another order. No money moves here.
create function app.extra_payment_act(p jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare x zil.extra_payments; y record; o zil.orders; t zil.orders; v_do text := coalesce(p ->> 'do', ''); v_open bigint; v_cents bigint; v_amt text := app.amount_text(p ->> 'amount');
  v_ref text := btrim(coalesce(p ->> 'reference', '')); v_key text; v_why text := left(nullif(btrim(p ->> 'reason'), ''), 300); v_to text := regexp_replace(upper(coalesce(p ->> 'to', '')), '[^A-Z0-9]', '', 'g'); v_target uuid;
begin
  if not app.money_role_ok() then raise exception 'This is for Finance and Admin.' using errcode = '42501'; end if;
  if coalesce(p ->> 'extra', '') !~ '^[0-9a-f-]{36}$' then raise exception 'That payment was not found.' using errcode = '22023'; end if;
  select * into x from zil.extra_payments where id = (p ->> 'extra')::uuid;
  if x.id is null then raise exception 'That payment was not found.' using errcode = '22023'; end if;
  if x.stripe_ref not like 'etransfer:%' then raise exception 'A card payment is given back in the card account. The order shows it by itself.' using errcode = '22023'; end if;
  if v_do = 'credit' then
    select * into t from zil.orders where regexp_replace(upper(number), '[^A-Z0-9]', '', 'g') = v_to;
    if t.id is null then raise exception 'There is no order %.', coalesce(nullif(upper(btrim(p ->> 'to')), ''), 'with that number') using errcode = '22023'; end if;
    v_target := t.id;
    perform app.promo_lock(t.promo_code, t.customer_id);
  elsif v_do = 'mistake' then
    if length(coalesce(v_why, '')) < 5 then raise exception 'Say what happened.' using errcode = '22023'; end if;
    perform pg_advisory_xact_lock(hashtext('app.bank_receipt'));
    for y in select distinct w.promo_code, w.customer_id from zil.extra_returns r join zil.orders w on w.id = r.to_order_id where r.extra_id = x.id order by w.customer_id, w.promo_code loop perform app.promo_lock(y.promo_code, y.customer_id); end loop;
  elsif v_do <> 'back' then raise exception 'That action is not available.' using errcode = '22023';
  end if;
  perform 1 from zil.orders where id in (x.order_id, v_target) or v_do = 'mistake' and id in (select to_order_id from zil.extra_returns where extra_id = x.id) order by id for update;
  select * into o from zil.orders where id = x.order_id;
  select * into x from zil.extra_payments where id = x.id for update;
  select z.id, coalesce(z.amount_cents, 0) on_cents into y from (select 1) one left join zil.payments z on z.stripe_ref = x.stripe_ref and z.kind = 'payment';
  v_open := x.amount_cents - x.returned_cents;
  if v_do = 'mistake' then
    if x.mistake_at is not null then raise exception 'This money is off the list already.' using errcode = '22023'; end if;
    if exists (select 1 from zil.extra_returns where extra_id = x.id and kind = 'back') then raise exception 'Part of this money was sent back to the customer, so it did arrive.' using errcode = '22023'; end if;
    -- the bank's own email about all of it proves that it came
    if exists (select 1 from app.bank_receipt b where b.status = 'recorded' and (b.payment_ref = 'extra:' || x.id or b.amount_cents >= x.amount_cents + y.on_cents and b.payment_ref = y.id::text)) then
      raise exception 'The bank''s own email says this money came in, so it stays. Give it back or credit it.' using errcode = '22023'; end if;
    v_open := app.extra_undo(x.id, v_why, p_staff);
    -- the customer heard that it arrived, so they hear that it did not. What was credited has its own email, about that order
    if v_open > 0 and exists (select 1 from zil.email_jobs where dedupe_key = 'extra_put:' || x.id) then
      perform app.email_enqueue('customer_payment_corrected', (select email from zil.customers where id = o.customer_id), app.order_email_vars(o) || jsonb_build_object('removed', app.money(v_open), 'extra', true, 'received', app.money(o.paid_cents - o.refunded_cents)), 'transactional', 'payfix_extra:' || x.id);
    end if;
    insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'order.extra_mistake', o.id::text, jsonb_build_object('extra', x.id, 'amount_cents', x.amount_cents, 'reference', x.stripe_ref, 'credited_cents', x.amount_cents - v_open, 'reason', v_why));
    perform app.live_bump(array['orders', 'money', 'todos']);
    return jsonb_build_object('ok', true, 'left_cents', 0, 'message', app.money(x.amount_cents) || ' is off the list. This order stays as it is.' || case when v_open < x.amount_cents then ' ' || app.money(x.amount_cents - v_open) || ' is owed again on ' ||
      (select string_agg(distinct w.number, ', ') from zil.extra_returns r join zil.orders w on w.id = r.to_order_id where r.extra_id = x.id and r.kind = 'credit') || '.' else '' end);
  end if;
  if v_open <= 0 then raise exception 'Nothing of this payment is left here.' using errcode = '22023'; end if;
  if v_do = 'back' then
    if v_amt <> '' and v_amt !~ '^[0-9]{1,7}([.][0-9]{1,2})?$' then raise exception 'Give the amount in dollars, like 480.25.' using errcode = '22023'; end if;
    v_cents := coalesce(round(nullif(v_amt, '')::numeric * 100)::bigint, v_open);
    if v_cents <= 0 then raise exception 'Give the amount in dollars, like 480.25.' using errcode = '22023'; end if;
    if v_cents > v_open then raise exception 'At most % of it is left to give back.', app.money(v_open) using errcode = '22023'; end if;
    if length(v_ref) not between 3 and 60 then raise exception 'Write the e-Transfer reference (3 to 60 characters).' using errcode = '22023'; end if;
    if coalesce(p ->> 'sent', '') <> 'on' then raise exception 'Send it from the bank first. Then tick that it left the bank account.' using errcode = '22023'; end if;
    v_key := 'etransfer_out:' || upper(regexp_replace(v_ref, '\s+', '', 'g'));
    if exists (select 1 from zil.payments where stripe_ref = v_key) or exists (select 1 from zil.extra_returns where ref = v_key) then raise exception 'That e-Transfer is already recorded as sent back.' using errcode = '22023'; end if;
  else
    select * into t from zil.orders where id = v_target;
    if t.customer_id is distinct from o.customer_id then raise exception 'Order % belongs to another customer. Give the money back instead.', t.number using errcode = '22023'; end if;
    v_cents := least(v_open, app.order_due(t));
    if v_cents <= 0 then raise exception 'Order % owes nothing now.', t.number using errcode = '22023'; end if;
    v_key := x.stripe_ref || '-CREDIT' || (1 + (select count(*) from zil.extra_returns where extra_id = x.id));
    perform app.order_money_in(t.id, v_cents, v_key, p_staff);
    insert into zil.order_events (order_id, kind, staff_id, note) values (t.id, 'payment_moved', p_staff, app.money(v_cents) || ' came from ' || o.number || ', where it was more than that order owed');
  end if;
  insert into zil.extra_returns (extra_id, kind, amount_cents, ref, to_order_id, staff_id) values (x.id, v_do, v_cents, v_key, v_target, p_staff);
  perform set_config('app.extra_credit', case when v_do = 'back' then '' else 'on' end, true);   -- a credit has its receipt already
  update zil.extra_payments set returned_cents = returned_cents + v_cents, returned_at = now() where id = x.id returning * into x;
  perform set_config('app.extra_credit', '', true);
  insert into zil.order_events (order_id, kind, staff_id, note) values (o.id, 'payment_extra', p_staff, app.money(v_cents) || ' of the extra payment ' || case when v_do = 'back' then 'was sent back by e-Transfer' else 'was credited to ' || t.number end || '.');
  update app.todo set done_at = case when x.returned_cents >= x.amount_cents then now() end, title = case when x.returned_cents >= x.amount_cents then title else app.extra_title(x, o.number) end where source = 'extra_payment:' || x.id and done_at is null;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'order.extra_' || v_do, o.id::text, jsonb_build_object('extra', x.id, 'amount_cents', v_cents, 'reference', v_key, 'to', t.number, 'reason', v_why));
  perform app.live_bump(array['orders', 'money', 'todos']);
  return jsonb_build_object('ok', true, 'left_cents', x.amount_cents - x.returned_cents, 'message', case when v_do = 'back' then 'Recorded. ' || app.money(v_cents) || ' went back to the customer.' else app.money(v_cents) || ' is on order ' || t.number || ' now.' end
    || case when x.returned_cents < x.amount_cents then ' ' || app.money(x.amount_cents - x.returned_cents) || ' is left.' else '' end);
end $$;

select pg_temp.patch_fn('app.order_detail(uuid)'::regprocedure, $o$jsonb_build_object('ref', x.stripe_ref, $o$,
  $n$jsonb_build_object('id', x.id, 'method', case when x.stripe_ref like 'etransfer:%' then 'etransfer' else 'card' end, 'ref', regexp_replace(x.stripe_ref, '^etransfer:| never arrived .*$', '', 'g'), 'mistake', x.mistake_why,
    'credited_cents', (select coalesce(sum(z.amount_cents), 0) from zil.extra_returns z where z.extra_id = x.id and z.kind = 'credit'), $n$);

select pg_temp.patch_fn('app.order_detail(uuid)'::regprocedure, $o$'back_at', p.back_at,$o$,
  $n$'credit_from', (select w.number from zil.extra_returns z join zil.extra_payments e on e.id = z.extra_id join zil.orders w on w.id = e.order_id where z.ref = p.stripe_ref and z.kind = 'credit'), 'back_at', p.back_at,$n$);

-- the books: an e-Transfer is in the bank, a card payment is at the card provider
select pg_temp.patch_fn('app.ledger_sweep(integer)'::regprocedure, $o$case when r.o = 22 then 'Extra card payment to give back, order ' else 'Extra card payment given back, order ' end$o$,
  $n$case when xx.stripe_ref like 'etransfer:%' then 'Extra e-Transfer ' else 'Extra card payment ' end || case when r.o = 22 then 'to give back, order ' when xx.mistake_at is not null then 'that never arrived, order ' else 'given back, order ' end$n$);
select pg_temp.patch_fn('app.ledger_sweep(integer)'::regprocedure, $o$jsonb_build_object('a', '1000', 'cents', v_amt), jsonb_build_object('a', '2400', 'cents', -v_amt)$o$,
  $n$jsonb_build_object('a', case when xx.stripe_ref like 'etransfer:%' then '1010' else '1000' end, 'cents', v_amt), jsonb_build_object('a', '2400', 'cents', -v_amt)$n$);

-- ---- every refund is told, once ----------------------------------------------------------------------------------------------------------
-- a full refund has customer_order_refunded and the refund of a problem report has customer_claim_refund: those go as before
select pg_temp.patch_fn('app.order_refunded(uuid, bigint, text, text, uuid)'::regprocedure, $o$declare o zil.orders; v_credit bigint;$o$, $n$declare o zil.orders; v_credit bigint; v_pay uuid; v_claim boolean;$n$);
select pg_temp.patch_fn('app.order_refunded(uuid, bigint, text, text, uuid)'::regprocedure, $o$values (p_order, 'refund', p_amount, p_method, p_ref);$o$, $n$values (p_order, 'refund', p_amount, p_method, p_ref) returning id into v_pay;
  v_claim := exists (select 1 from zil.order_claims c where c.order_id = o.id and c.status = 'refund_pending' and c.refund_cents = p_amount);$n$);
select pg_temp.patch_fn('app.order_refunded(uuid, bigint, text, text, uuid)'::regprocedure, $o$  perform app.live_bump(array['orders', 'money']);$o$, $n$  if o.status <> 'refunded' and not v_claim then
    perform app.email_enqueue('customer_payment_refunded', (select email from zil.customers where id = o.customer_id), app.order_email_vars(o) || jsonb_strip_nulls(jsonb_build_object('refunded', app.money(p_amount), 'method', p_method,
      'left', case when app.order_due(o) > 0 then app.money(app.order_due(o)) end)), 'transactional', 'refund:' || v_pay);
  end if;
  perform app.live_bump(array['orders', 'money']);$n$);

-- money that was never the order's own went back: by card (the provider says so) or by e-Transfer (Finance recorded it)
create function app.extra_returned_tell() returns trigger
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare o zil.orders;
begin
  if new.returned_cents <= old.returned_cents or coalesce(current_setting('app.extra_credit', true), '') = 'on' then return new; end if;
  select * into o from zil.orders where id = new.order_id;
  perform app.email_enqueue('customer_payment_refunded', (select email from zil.customers where id = o.customer_id), app.order_email_vars(o) || jsonb_build_object('refunded', app.money(new.returned_cents - old.returned_cents),
    'method', case when new.stripe_ref like 'etransfer:%' then 'etransfer' else 'card' end, 'over', true), 'transactional', 'refund_extra:' || new.id || ':' || new.returned_cents);
  return new;
end $$;
create trigger extra_returned_tell after update of returned_cents on zil.extra_payments for each row execute function app.extra_returned_tell();

-- ---- what a customer wrote by email, on the order and on the customer ------------------------------------------------------------------------
create function app.record_mail(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = app, pg_temp as $$
declare v_order text := p ->> 'order'; v_person text := p ->> 'customer';
begin
  if v_order is null and coalesce(current_setting('app.staff_role', true), '') not in ('admin', 'sales', 'support') and not exists (select 1 from app.staff where id::text = current_setting('app.staff_id', true) and owner) then return '[]'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'from', m.from_address, 'subject', m.subject, 'body', left(m.body, 4000), 'at', m.received_at, 'proven', m.proven,
      'lead_id', (select l.id from app.lead l where l.id = m.lead_id and app.lead_seen(l.owner_id))) order by m.received_at desc), '[]')
    from (select * from app.inbound_mail x where x.status = 'filed' and case when v_order is not null then x.item = v_order
            -- a request another person in Sales looks after stays with them
            else x.person = v_person and (x.item is not null or x.lead_id is null or exists (select 1 from app.lead l where l.id = x.lead_id and app.lead_seen(l.owner_id))) end
          order by x.received_at desc limit 20) m);
end $$;
create index if not exists inbound_mail_item on app.inbound_mail (item, received_at desc) where item is not null;
create index if not exists inbound_mail_person on app.inbound_mail (person, received_at desc) where person is not null;

-- ---- charges to a print shop -------------------------------------------------------------------------------------------------------------------
create sequence zil.shop_charge_no start 1001;
alter table zil.shop_charges add column number text, add column told_at timestamptz, add column paid_at timestamptz, add column late_told_at timestamptz,
  add column voided_at timestamptz, add column voided_by uuid references app.staff (id) on delete set null, add column void_reason text check (length(void_reason) <= 300);
create index shop_charges_voided_by on zil.shop_charges (voided_by) where voided_by is not null;
do $$ declare c record; begin
  for c in select id from zil.shop_charges order by created_at, id loop update zil.shop_charges set number = 'FEE-' || nextval('zil.shop_charge_no') where id = c.id; end loop;
end $$;
alter table zil.shop_charges alter column number set default 'FEE-' || nextval('zil.shop_charge_no'), alter column number set not null, add constraint shop_charges_number_key unique (number);
-- the charges of before today: numbered, and nothing goes out about them
update zil.shop_charges set told_at = now(), late_told_at = now(), paid_at = case when status = 'taken' then coalesce((select max(t.at) from zil.shop_charge_takes t where t.charge_id = shop_charges.id), created_at) end 
 where told_at is null and not (status = 'open' and evidence_state = 'blocked');   -- one that waits for its evidence is told when that is there
alter table zil.shop_charge_takes add column how text not null default 'payout' check (how in ('payout', 'etransfer')), add column reference text unique check (length(reference) between 3 and 120),
  add column staff_id uuid references app.staff (id) on delete set null, add constraint shop_charge_takes_how check ((how = 'etransfer') = (reference is not null));
create index shop_charge_takes_staff on zil.shop_charge_takes (staff_id) where staff_id is not null;
update zil.settings set value = value || '{"charge_late_days": 30}' where key = 'fulfilment' and not value ? 'charge_late_days';

create function app.shop_charge_mail(c zil.shop_charges, p_template text, p_vars jsonb, p_key text) returns void
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare s zil.print_shops;
begin
  select * into s from zil.print_shops where id = c.shop_id;
  perform app.email_enqueue(p_template, s.email, jsonb_build_object('shop_name', s.name, 'number', c.number, 'reason', c.reason, 'amount', app.money(c.amount_cents), 'left', app.money(c.amount_cents - c.taken_cents)) || p_vars, 'transactional', p_key);
end $$;

-- told when it counts (its evidence is there), and when the last of it is in
create function app.shop_charge_tell() returns trigger
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare c zil.shop_charges; v_how text;
begin
  select * into c from zil.shop_charges where id = new.id for update;
  if c.told_at is null and c.status = 'open' and c.evidence_state <> 'blocked' then
    update zil.shop_charges set told_at = now() where id = c.id returning * into c;
    perform app.shop_charge_mail(c, 'shop_charge_added', '{}', 'shop_charge_added:' || c.id);
  end if;
  if c.status = 'taken' and c.paid_at is null then
    update zil.shop_charges set paid_at = now() where id = c.id returning * into c;
    select t.how into v_how from zil.shop_charge_takes t where t.charge_id = c.id order by t.at desc, (t.how = 'etransfer') desc limit 1;
    perform app.shop_charge_mail(c, 'shop_charge_paid', jsonb_build_object('how', v_how), 'shop_charge_paid:' || c.id);
  end if;
  if c.status <> 'open' then update app.todo set done_at = now() where source in ('shop_charge:' || c.id, 'fee_evidence:' || c.id) and done_at is null; end if;
  return new;
end $$;
create trigger shop_charge_tell after insert or update of status, evidence_state on zil.shop_charges for each row execute function app.shop_charge_tell();

-- still open after a month (Settings, fulfilment, charge_late_days): the shop reads it once and Finance has one To do
create function app.shop_charges_late() returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare c zil.shop_charges; n integer := 0; v_days integer := greatest(coalesce((app.fulfil_setting('charge_late_days'))::integer, 30), 1);
begin
  for c in select * from zil.shop_charges where status = 'open' and evidence_state <> 'blocked' and late_told_at is null and told_at < now() - make_interval(days => v_days) order by told_at limit 50 for update skip locked loop
    begin
      update zil.shop_charges set late_told_at = now() where id = c.id;
      perform app.shop_charge_mail(c, 'shop_charge_late', '{}', 'shop_charge_late:' || c.id);
      insert into app.todo (title, priority, source, kind, role, detail, url, object_id, due)
      values (c.number || ' of ' || (select name from zil.print_shops where id = c.shop_id) || ' is still open: ' || app.money(c.amount_cents - c.taken_cents), 2, 'shop_charge:' || c.id, 'money', 'finance',
        'No payout of this shop was large enough to cover it. The shop got an email. Record its e-Transfer on the shop''s page, or void the charge. This closes by itself when the charge is paid.', '/staff/print-shops/' || c.shop_id || '#charges', c.id::text, app.today() + 7);
      n := n + 1;
    exception when others then raise warning 'shop charge %: %', c.id, sqlerrm;
    end;
  end loop;
  return jsonb_build_object('ok', true, 'told', n);
end $$;

-- Finance: void what is open, or record what the shop sent itself. What came off a payout before stays as it is.
create function app.shop_charge_act(p jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare c zil.shop_charges; v_do text := coalesce(p ->> 'do', ''); v_why text := left(nullif(btrim(p ->> 'reason'), ''), 300); v_amt text := app.amount_text(p ->> 'amount'); v_left bigint; v_cents bigint;
  v_ref text := btrim(coalesce(p ->> 'reference', '')); v_key text; v_take uuid;
begin
  if not app.money_role_ok() then raise exception 'This is for Finance and Admin.' using errcode = '42501'; end if;
  if coalesce(p ->> 'id', '') !~ '^[0-9a-f-]{36}$' then raise exception 'That charge was not found.' using errcode = '22023'; end if;
  select * into c from zil.shop_charges where id = (p ->> 'id')::uuid for update;
  if c.id is null then raise exception 'That charge was not found.' using errcode = '22023'; end if;
  if c.status <> 'open' then raise exception '% is closed: it was %.', c.number, case c.status when 'taken' then 'paid' else 'made void' end using errcode = '22023'; end if;
  v_left := c.amount_cents - c.taken_cents;
  if v_do = 'void' then
    if length(coalesce(v_why, '')) < 5 then raise exception 'Say why it is void. The shop reads it.' using errcode = '22023'; end if;
    update zil.shop_charges set status = 'waived', voided_at = now(), voided_by = p_staff, void_reason = v_why where id = c.id returning * into c;
    -- a charge the shop never heard of is void without an email
    if c.told_at is not null then perform app.shop_charge_mail(c, 'shop_charge_void', jsonb_strip_nulls(jsonb_build_object('why', v_why, 'taken', case when c.taken_cents > 0 then app.money(c.taken_cents) end)), 'shop_charge_void:' || c.id); end if;
  elsif v_do = 'paid' then
    if c.evidence_state = 'blocked' then raise exception 'This charge waits for its evidence. The shop does not know of it yet.' using errcode = '22023'; end if;
    if v_amt <> '' and v_amt !~ '^[0-9]{1,7}([.][0-9]{1,2})?$' then raise exception 'Give the amount in dollars, like 480.25.' using errcode = '22023'; end if;
    v_cents := coalesce(round(nullif(v_amt, '')::numeric * 100)::bigint, v_left);
    if v_cents <= 0 then raise exception 'Give the amount in dollars, like 480.25.' using errcode = '22023'; end if;
    if v_cents > v_left then raise exception '% is open on %. Record that amount and send the rest back.', app.money(v_left), c.number using errcode = '22023'; end if;
    if length(v_ref) not between 3 and 60 then raise exception 'Write the e-Transfer reference (3 to 60 characters).' using errcode = '22023'; end if;
    if coalesce(p ->> 'accepted', '') <> 'on' then raise exception 'Accept the e-Transfer first. Then tick that the money is in the bank account.' using errcode = '22023'; end if;
    v_key := 'etransfer:' || upper(regexp_replace(v_ref, '\s+', '', 'g'));
    if exists (select 1 from zil.shop_charge_takes where reference = v_key) or exists (select 1 from zil.payments where stripe_ref = v_key) or exists (select 1 from zil.extra_payments where stripe_ref = v_key) then
      raise exception 'That e-Transfer is already recorded.' using errcode = '22023'; end if;
    insert into zil.shop_charge_takes (charge_id, amount_cents, how, reference, staff_id) values (c.id, v_cents, 'etransfer', v_key, p_staff) returning id into v_take;
    update zil.shop_charges set taken_cents = taken_cents + v_cents, status = case when v_cents = v_left then 'taken' else 'open' end where id = c.id returning * into c;
    if c.status = 'open' then perform app.shop_charge_mail(c, 'shop_charge_paid', jsonb_build_object('how', 'etransfer', 'part', app.money(v_cents)), 'shop_charge_part:' || v_take); end if;
  else raise exception 'That action is not available.' using errcode = '22023';
  end if;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'shop_charge.' || v_do, c.id::text, jsonb_strip_nulls(jsonb_build_object('number', c.number, 'amount_cents', coalesce(v_cents, v_left), 'reference', v_key, 'reason', v_why)));
  perform app.live_bump(array['fulfilment', 'money', 'todos']);
  return jsonb_build_object('ok', true, 'message', case when v_do = 'void' then c.number || ' is void.' when c.status = 'taken' then c.number || ' is paid.' else app.money(v_cents) || ' recorded. ' || app.money(c.amount_cents - c.taken_cents) || ' is still open.' end);
end $$;

-- the charges and the Pro plan payments of a shop, newest first. A charge that waits for its evidence is for staff only.
create function app.shop_charges_of(p_shop uuid, p_staff boolean default false) returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce(jsonb_agg(x.j order by x.at desc, x.j ->> 'number' desc), '[]'::jsonb) from (
    select c.created_at as at, jsonb_build_object('id', c.id, 'kind', 'charge', 'number', c.number, 'what', c.reason, 'amount_cents', c.amount_cents, 'left_cents', case when c.status = 'open' then c.amount_cents - c.taken_cents else 0 end,
        'status', case c.status when 'taken' then 'paid' when 'waived' then 'void' else 'open' end, 'at', c.created_at, 'paid_at', c.paid_at, 'why', c.void_reason, 'waits', c.evidence_state = 'blocked') as j
      from zil.shop_charges c where c.shop_id = p_shop and (p_staff or c.evidence_state <> 'blocked' and c.told_at is not null)
    union all
    select k.created_at, jsonb_build_object('id', k.id, 'kind', 'plan', 'number', k.number, 'what', 'Pro plan, one ' || u.period, 'amount_cents', k.amount_cents, 'left_cents', case when k.status = 'open' then k.amount_cents else 0 end,
        'status', k.status, 'at', k.created_at, 'paid_at', k.paid_at, 'why', null, 'waits', false)
      from app.plan_charge k join app.plan_subscription u on u.id = k.subscription_id join zil.tenants t on t.id = u.subject where t.print_shop_id = p_shop and (k.status = 'paid' or k.period_no > 1)
    order by 1 desc limit 100) x $$;
create function app.shop_charges(p_customer uuid) returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$ select app.shop_charges_of(app.shop_of(p_customer)) where app.shop_of(p_customer) is not null $$;

-- a plan that ended because it was not paid: the open payment is void, and the email says so by its number
select pg_temp.patch_fn('app.plan_tell(jsonb)'::regprocedure, $o$'shop_domain_ended', '{}'::jsonb,$o$, $n$'shop_domain_ended', jsonb_strip_nulls(jsonb_build_object('void', (select c.number from app.plan_charge c where c.subscription_id = (p ->> 'subscription_id')::uuid and c.status = 'void' and p ->> 'reason' = 'unpaid'
        -- one the card provider never answered about may still come in
        and not exists (select 1 from app.plan_event e where e.dedupe = 'doubt:' || c.id) order by c.period_no desc limit 1))),$n$);

-- what a shop paid itself is in the bank and lowers what its work cost, as a charge that comes off a payout does
select pg_temp.patch_fn('app.ledger_sweep(integer)'::regprocedure, $o$    union all select 'xpay:' || x.id, 22,$o$, $n$    union all select 'shopfee:' || t.id, 26, t.id::text from zil.shop_charge_takes t where t.how = 'etransfer' and not exists (select 1 from j where source_key = 'shopfee:' || t.id)
    union all select 'xpay:' || x.id, 22,$n$);
select pg_temp.patch_fn('app.ledger_sweep(integer)'::regprocedure, $o$        when 22, 23 then$o$, $n$        when 26 then
          perform app.ledger_post(r.k, 'shop_payout', app.ledger_day(t.at), c.number, 'Charge ' || c.number || ' paid by print shop ' || n.name,
            jsonb_build_array(jsonb_build_object('a', '1010', 'cents', t.amount_cents), jsonb_build_object('a', '5100', 'cents', -t.amount_cents)))
            from zil.shop_charge_takes t join zil.shop_charges c on c.id = t.charge_id join zil.print_shops n on n.id = c.shop_id where t.id = r.i::uuid;
        when 22, 23 then$n$);

select pg_temp.patch_fn('app.notify_class(text)'::regprocedure, $o$'shop_referral_paid', 'shop_charge_added')$o$, $n$'shop_referral_paid') or t like 'shop_charge\_%'$n$);

-- ---- the staff door ------------------------------------------------------------------------------------------------------------------------------
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $old$    when 'staff_do:order_charge' then$old$, $new$    when 'staff_do:extra_payment_act' then return app.extra_payment_act(p, p_staff);
    when 'staff_read:record_mail' then return app.record_mail(p);
    when 'staff_do:shop_charge_act' then return app.shop_charge_act(p, p_staff);
    when 'staff_read:shop_charges' then
      if v_role not in ('admin', 'finance') and not v_owner then raise exception 'This is for Finance.' using errcode = '42501'; end if;
      return app.shop_charges_of((p ->> 'shop_id')::uuid, true);
    when 'staff_do:order_charge' then$new$);

-- ---- a live chat belongs to the customer who wrote it -----------------------------------------------------------------------------------------
-- client_email: the account a chat belongs to. Our server sets it from the sign-in, never the page. From then on only that customer, signed in,
-- reads it or writes in it, whoever holds the key.
alter table app.chat_conversation add column client_email text;
create index chat_conversation_client on app.chat_conversation (client_email) where client_email is not null;
comment on column app.chat_conversation.client_email is 'The signed-in customer a chat belongs to. Null: a visitor''s chat.';
/* May this person go on with this chat? One begun before the sign-in goes with the customer when it names nobody, or them. */
create function app.chat_mine(p jsonb) returns boolean
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare c app.chat_conversation; v_client text := lower(nullif(btrim(p ->> 'client'), '')); u record;
begin
  select * into c from app.chat_conversation where token = p ->> 'token';
  if c.id is null then return false; end if;
  if c.client_email is not null then return c.client_email is not distinct from v_client; end if;
  if v_client is null then return true; end if;
  select name, phone into u from zil.customers where lower(email) = v_client limit 1;
  if lower(c.email) <> v_client or c.email is null and (c.name is not null
      or c.phone is not null and right(regexp_replace(c.phone, '\D', '', 'g'), 10) is distinct from right(regexp_replace(coalesce(u.phone, ''), '\D', '', 'g'), 10)) then return false; end if;
  update app.chat_conversation set client_email = v_client, email = v_client, name = coalesce(left(nullif(u.name, ''), 120), name) where id = c.id and client_email is null;
  if not found then return app.chat_mine(p); end if;
  perform app.live_bump(array['messages']);
  return true;
end $$;
select pg_temp.patch_fn('app.chat_open(jsonb)'::regprocedure, $old$    select * into c from app.chat_conversation where token = p ->> 'token';$old$, $new$    if app.chat_mine(p) then select * into c from app.chat_conversation where token = p ->> 'token'; end if;$new$);
select pg_temp.patch_fn('app.chat_open(jsonb)'::regprocedure, $old$    returning * into c;
    if nullif(p ->> 'greeting', '')$old$, $new$    returning * into c;
    if nullif(p ->> 'client', '') is not null then
      update app.chat_conversation set client_email = lower(p ->> 'client'), email = lower(p ->> 'client'), phone = null,
        name = (select left(nullif(u.name, ''), 120) from zil.customers u where lower(u.email) = lower(p ->> 'client') limit 1) where id = c.id returning * into c;
    end if;
    if nullif(p ->> 'greeting', '')$new$);
-- an account that is removed takes its chats along
select pg_temp.patch_fn('app.customer_remove(jsonb, uuid)'::regprocedure, $o$where lower(x.email) = c.email or x.email is null$o$, $n$where lower(x.email) = c.email or x.client_email = c.email or x.email is null$n$);

do $$ declare f text; begin
  foreach f in array array['app.extra_told()', 'app.chat_mine(jsonb)', 'app.extra_title(zil.extra_payments, text)', 'app.payment_over(zil.orders, text, bigint, text, uuid)', 'app.extra_payment_act(jsonb, uuid)', 'app.extra_undo(uuid, text, uuid)', 'app.extra_returned_tell()', 'app.record_mail(jsonb)',
      'app.shop_charge_mail(zil.shop_charges, text, jsonb, text)', 'app.shop_charge_tell()', 'app.shop_charges_late()', 'app.shop_charge_act(jsonb, uuid)', 'app.shop_charges_of(uuid, boolean)', 'app.shop_charges(uuid)'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
  foreach f in array array['app.shop_charges_late()', 'app.shop_charges(uuid)', 'app.chat_mine(jsonb)'] loop execute format('grant execute on function %s to service_role', f); end loop;
end $$;

update app.schema_marker set version = 226, applied_at = now();
