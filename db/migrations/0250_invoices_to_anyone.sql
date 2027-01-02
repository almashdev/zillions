-- Zillions own: an invoice to any person or company, without an order (setup work, a design fee, a deposit for an event).
-- Until now an invoice could only come from an order, so other work was written outside the system and nobody was reminded of it.
--   zil.invoices        who, the lines, the tax of the province (zil.tax_rules), the due day, and what was paid, credited and given back.
--   zil.invoice_events  every payment, refund, credit and mistake, with what it changed in the books.
-- It has its own numbers (ZI-1001), given when it is sent. A draft has none and can be thrown away. A sent invoice never changes:
-- it is credited, or made void with a reason while no money is on it.
-- Money: an e-Transfer, a bank transfer or a cheque is recorded by Finance or an Admin after it arrived, and one reference counts once
-- across orders, print shop charges and invoices. The bank's own email about an e-Transfer finds an invoice as it finds an order.
-- Books (cash basis, as orders): money in is 1010, sales without an order are the new account 4030, the tax is 2200 and 2210.
-- What is more than the invoice asks is customer money to give back (2400) until Finance records that it was sent.
-- Reminders go before and after the due day, by the setting "invoices". The last one hands it to Finance.
-- Who owes: every unpaid order and invoice, per person, by how late it is.
-- The list of invoices also reads only what can be owed, so it opens faster.
-- Tests: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzz_invoices.sql.

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;


insert into zil.gl_accounts (code, name, type, cra_line, note) values ('4030', 'Sales by invoice', 'revenue', '101', 'Work billed on an invoice without an order');
update zil.gl_accounts set note = 'Payments that arrived twice, for a cancelled order or with more than was owed, until they are given back' where code = '2400';

insert into zil.settings (key, value, label) values ('invoices', '{"due_days": 14, "remind_before_days": 3, "remind_after_days": [3, 10, 21]}', 'Invoices without an order: days to pay, and reminders before and after the due day')
on conflict (key) do nothing;

create sequence zil.invoice_number start 1001;

create table zil.invoices (
  id             uuid primary key default gen_random_uuid(),
  number         text unique,
  token          text not null unique default encode(public.gen_random_bytes(24), 'hex') check (token ~ '^[0-9a-f]{48}$'),
  status         text not null default 'draft' check (status in ('draft', 'sent', 'void')),
  name           text not null check (length(name) between 2 and 120),
  company        text check (length(company) <= 120),
  email          text not null check (length(email) <= 254 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  address        text check (length(address) <= 400),
  province       text not null references zil.tax_rules (province),
  customer_id    uuid references zil.customers (id) on delete set null,
  lines          jsonb not null default '[]' check (jsonb_typeof(lines) = 'array' and jsonb_array_length(lines) <= 40),
  no_tax_why     text check (length(no_tax_why) between 3 and 200),
  subtotal_cents bigint not null default 0,
  tax_cents      bigint not null default 0 check (tax_cents >= 0),
  pst_cents      bigint not null default 0 check (pst_cents >= 0),
  total_cents    bigint not null default 0 check (total_cents = subtotal_cents + tax_cents + pst_cents),
  tax_label      text,
  due_on         date not null,
  po             text check (length(po) <= 60),
  note           text check (length(note) <= 600),
  paid_cents     bigint not null default 0 check (paid_cents >= 0),
  refunded_cents bigint not null default 0 check (refunded_cents between 0 and paid_cents),
  credited_cents bigint not null default 0 check (credited_cents >= 0),
  remind_step    integer,
  reminded_at    timestamptz,
  created_by     uuid references app.staff (id) on delete set null,
  created_at     timestamptz not null default now(),
  sent_at        timestamptz,
  voided_at      timestamptz,
  void_reason    text check (length(void_reason) <= 300),
  check (status = 'draft' or number is not null and total_cents > 0 and sent_at is not null),
  check (status <> 'void' or voided_at is not null and void_reason is not null and paid_cents = refunded_cents),
  check (credited_cents <= greatest(total_cents, 0))
);
create index invoices_province on zil.invoices (province);
create index invoices_customer on zil.invoices (customer_id);
create index invoices_created_by on zil.invoices (created_by);
create index invoices_newest on zil.invoices (created_at desc, id desc);
create index invoices_email on zil.invoices (lower(email));
create index invoices_open on zil.invoices (due_on) where status = 'sent' and total_cents - credited_cents <> paid_cents - refunded_cents;

create table zil.invoice_events (
  id           uuid primary key default gen_random_uuid(),
  invoice_id   uuid not null references zil.invoices (id),
  kind         text not null check (kind in ('payment', 'refund', 'credit', 'mistake')),
  amount_cents bigint not null check (amount_cents > 0),
  ref          text unique check (length(ref) <= 120),
  note         text check (length(note) <= 300),
  of_event     uuid unique references zil.invoice_events (id),
  undone_at    timestamptz,
  book         jsonb not null,
  staff_id     uuid references app.staff (id) on delete set null,
  at           timestamptz not null default clock_timestamp(),
  check ((kind in ('payment', 'refund')) = (ref is not null)),
  check ((kind = 'mistake') = (of_event is not null))
);
create index invoice_events_invoice on zil.invoice_events (invoice_id, at);
create index invoice_events_at on zil.invoice_events (at);
create index invoice_events_staff on zil.invoice_events (staff_id);

alter table zil.invoices enable row level security;
alter table zil.invoice_events enable row level security;
revoke all on zil.invoices, zil.invoice_events from public, anon, authenticated, service_role;
revoke all on sequence zil.invoice_number from public, anon, authenticated, service_role;

-- ---- the numbers of one invoice ----------------------------------------------------------------------------------------------------------------
-- above zero: still to pay. Below zero: money of the customer that goes back.
create function app.invoice_balance(i zil.invoices) returns bigint language sql immutable set search_path = pg_catalog, pg_temp as $$
  select case when i.status = 'sent' then i.total_cents - i.credited_cents - (i.paid_cents - i.refunded_cents) else 0 end $$;

create function app.invoice_state(i zil.invoices) returns text language sql stable set search_path = pg_catalog, pg_temp as $$
  select case when i.status <> 'sent' then i.status when app.invoice_balance(i) < 0 then 'give_back' when app.invoice_balance(i) = 0 then case when i.paid_cents > i.refunded_cents then 'paid' else 'credited' end
    when i.due_on < app.today() then 'late' when i.paid_cents > i.refunded_cents then 'part_paid' else 'open' end $$;

-- What the invoice has put in the books so far, by account (money in is above zero, what it is for below): what was earned splits by the invoice's own tax, the rest is the customer's.
create function app.invoice_books(i zil.invoices) returns jsonb language sql stable set search_path = pg_catalog, pg_temp as $$
  select app.ledger_alloc(x.earned, jsonb_build_array(jsonb_build_object('a', '4030', 'cents', i.subtotal_cents), jsonb_build_object('a', '2200', 'cents', i.tax_cents), jsonb_build_object('a', '2210', 'cents', i.pst_cents)), -1)
      || jsonb_build_array(jsonb_build_object('a', '2400', 'cents', x.earned - x.cash), jsonb_build_object('a', '1010', 'cents', x.cash))
    from (select i.paid_cents - i.refunded_cents as cash, least(i.paid_cents - i.refunded_cents, i.total_cents - i.credited_cents) as earned) x $$;
create function app.invoice_book_diff(p_new jsonb, p_old jsonb) returns jsonb language sql immutable set search_path = pg_catalog, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('a', a, 'cents', c) order by a), '[]'::jsonb) from (
    select e ->> 'a' as a, sum(s * (e ->> 'cents')::bigint) as c from (select 1 as s, e from jsonb_array_elements(p_new) e union all select -1, e from jsonb_array_elements(p_old) e) z group by 1) y where c <> 0 $$;

-- One reference counts once, wherever it is written down and however it is typed: only its letters and digits count, so "CA-77", "ca 77" and the
-- same transfer written as a bank transfer are one. Money in and money out are kept apart. Keys made here (they have small letters) and a cheque
-- that a person marked as another one with this number ("cheque:101#ZI-1002") have no such key.
create function app.money_key(p_ref text) returns text language sql immutable set search_path = pg_catalog, pg_temp as $$
  select case when p_ref ~ '^(etransfer|bank|cheque)(_out)?:[^a-z#]*[0-9A-Z][^a-z#]*$' and p_ref !~ '-CREDIT[0-9]+$'
    then case when p_ref ~ '^[a-z]+_out:' then 'out:' else 'in:' end || regexp_replace(split_part(p_ref, ':', 2), '[^0-9A-Z]', '', 'g') end $$;
-- where a reference is written down already
create function app.money_ref_uses(p_key text) returns table (src text, ref text, order_id uuid, words text) language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select 'invoice_events', e.ref, null::uuid, 'invoice ' || i.number from zil.invoice_events e join zil.invoices i on i.id = e.invoice_id where app.money_key(e.ref) = p_key
  union all select 'payments', y.stripe_ref, y.order_id, 'order ' || o.number from zil.payments y join zil.orders o on o.id = y.order_id where app.money_key(y.stripe_ref) = p_key
  union all select 'extra_payments', y.stripe_ref, y.order_id, 'order ' || o.number from zil.extra_payments y join zil.orders o on o.id = y.order_id where app.money_key(y.stripe_ref) = p_key
  union all select 'extra_returns', r.ref, y.order_id, 'order ' || o.number from zil.extra_returns r join zil.extra_payments y on y.id = r.extra_id join zil.orders o on o.id = y.order_id where app.money_key(r.ref) = p_key
  union all select 'shop_charge_takes', t.reference, null, 'charge ' || c.number from zil.shop_charge_takes t join zil.shop_charges c on c.id = t.charge_id where app.money_key(t.reference) = p_key
  union all select 'gift_cards', g.pay_ref, null, 'gift card ' || g.number from zil.gift_cards g where app.money_key(g.pay_ref) = p_key
  -- a person types these without a kind
  union all select 'investments', v.received_reference, null, 'investment ' || v.number from zil.investments v where app.money_key('bank:' || upper(v.received_reference)) = p_key
  union all select 'investor_returns', v.paid_reference, null, 'an investor''s return' from zil.investor_returns v where app.money_key('bank_out:' || upper(v.paid_reference)) = p_key
  union all select 'partner_commissions', v.paid_reference, null, 'a partner''s commission' from zil.partner_commissions v where app.money_key('bank_out:' || upper(v.paid_reference)) = p_key
  union all select 'shop_referral_rewards', v.reference, null, 'a print shop''s reward' from zil.shop_referral_rewards v where app.money_key('bank_out:' || upper(v.reference)) = p_key $$;
-- locks-ok: these tables have a few hundred rows
create index payments_money_key on zil.payments (app.money_key(stripe_ref));
create index extra_payments_money_key on zil.extra_payments (app.money_key(stripe_ref));
create index extra_returns_money_key on zil.extra_returns (app.money_key(ref));
create index shop_charge_takes_money_key on zil.shop_charge_takes (app.money_key(reference));
create index gift_cards_money_key on zil.gift_cards (app.money_key(pay_ref));
create index invoice_events_money_key on zil.invoice_events (app.money_key(ref));

create function app.money_ref_once() returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_ref text := to_jsonb(new) ->> tg_argv[0]; v_key text := app.money_key(v_ref); v text;
begin
  if v_key is null then return new; end if;
  perform pg_advisory_xact_lock(hashtext('money_ref:' || v_key));
  -- the same row again is for the table's own rule; what an order does not owe of one e-Transfer stands beside its payment with the same reference
  select u.words into v from app.money_ref_uses(v_key) u
   where not (u.ref = v_ref and (u.src = tg_table_name or u.src in ('payments', 'extra_payments') and tg_table_name in ('payments', 'extra_payments') and u.order_id::text = to_jsonb(new) ->> 'order_id')) limit 1;
  if v is not null then raise exception 'That reference is already recorded on %.', v using errcode = '22023'; end if;
  return new;
end $$;
create trigger money_ref_once before insert on zil.payments for each row when (new.stripe_ref is not null) execute function app.money_ref_once('stripe_ref');
create trigger money_ref_once before insert on zil.extra_payments for each row execute function app.money_ref_once('stripe_ref');
create trigger money_ref_once before insert on zil.extra_returns for each row execute function app.money_ref_once('ref');
create trigger money_ref_once before insert on zil.shop_charge_takes for each row execute function app.money_ref_once('reference');
create trigger money_ref_once before update of pay_ref on zil.gift_cards for each row when (new.pay_ref is not null and new.pay_ref is distinct from old.pay_ref) execute function app.money_ref_once('pay_ref');
create trigger money_ref_once before insert on zil.invoice_events for each row when (new.ref is not null) execute function app.money_ref_once('ref');
do $$ declare f regprocedure; begin
  foreach f in array array['app.money_key(text)', 'app.money_ref_uses(text)', 'app.money_ref_once()']::regprocedure[] loop execute format('revoke all on function %s from public, anon, authenticated, service_role', f); end loop;
end $$;

-- the answer to the bank's security question, made from the page's own token as an order's is
create function app.invoice_answer(i zil.invoices) returns text language sql immutable set search_path = pg_catalog, pg_temp as $$
  select 'Z' || upper(left(encode(sha256(convert_to('etransfer:' || i.token, 'UTF8')), 'hex'), 7)) $$;

-- ---- what people read --------------------------------------------------------------------------------------------------------------------------
-- The invoice as its page and its PDF show it. Staff also get who made it, the events and the customer.
create function app.invoice_view(i zil.invoices, p_staff boolean default false) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('number', i.number, 'token', i.token, 'state', app.invoice_state(i), 'name', i.name, 'company', i.company, 'email', i.email, 'address', i.address, 'po', i.po, 'note', i.note,
      'lines', i.lines, 'subtotal_cents', i.subtotal_cents, 'tax_cents', i.tax_cents, 'pst_cents', i.pst_cents, 'total_cents', i.total_cents, 'tax_label', i.tax_label, 'no_tax_why', i.no_tax_why,
      'paid_cents', i.paid_cents, 'refunded_cents', i.refunded_cents, 'credited_cents', i.credited_cents, 'balance_cents', app.invoice_balance(i), 'due_on', i.due_on,
      'date', (i.sent_at at time zone 'America/Toronto')::date, 'void_reason', i.void_reason,
      'seller', coalesce(s ->> 'legal_name', 'Zillions'), 'seller_address', s ->> 'address', 'tax_number', nullif(s ->> 'tax_number', ''), 'contact', app.setting('site') ->> 'support_email',
      'etransfer_email', nullif(s ->> 'etransfer_email', ''), 'answer', case when app.invoice_balance(i) > 0 then app.invoice_answer(i) end,
      'payments', (select coalesce(jsonb_agg(jsonb_build_object('kind', e.kind, 'amount_cents', e.amount_cents, 'on', (e.at at time zone 'America/Toronto')::date, 'why', case when e.kind = 'credit' then e.note end) order by e.at), '[]'::jsonb)
        from zil.invoice_events e where e.invoice_id = i.id and e.undone_at is null and e.kind <> 'mistake'))
    || case when p_staff then jsonb_build_object('id', i.id, 'status', i.status, 'customer_id', i.customer_id, 'province', i.province, 'created_at', i.created_at, 'sent_at', i.sent_at, 'reminded_at', i.reminded_at, 'voided_at', i.voided_at,
      'by', (select f.name from app.staff f where f.id = i.created_by),
      'bounced', exists (select 1 from app.email_suppression x where x.address = lower(i.email) and x.reason <> 'unsubscribe'),
      'events', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'kind', e.kind, 'amount_cents', e.amount_cents, 'at', e.at, 'note', e.note, 'undone', e.undone_at is not null, 'by', f.name,
          'ref', regexp_replace(e.ref, '^[a-z_]+:|:undone:.*$|#.*$', '', 'g'), 'bank', exists (select 1 from app.bank_receipt b where b.status = 'recorded' and b.payment_ref = 'invoice:' || e.id)) order by e.at desc), '[]'::jsonb)
        from zil.invoice_events e left join app.staff f on f.id = e.staff_id where e.invoice_id = i.id)) else '{}'::jsonb end
    from (select app.setting('invoice') s) x $$;

create function app.invoice_public(p_token text) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select app.invoice_view(i) from zil.invoices i where i.token = p_token and i.status <> 'draft' $$;

-- the invoices of a customer: their account, and the customer's page for staff
create function app.invoices_of(p_customer uuid, p_staff boolean default false) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'number', i.number, 'token', case when i.status <> 'draft' then i.token end, 'state', app.invoice_state(i), 'total_cents', i.total_cents, 'balance_cents', app.invoice_balance(i), 'due_on', i.due_on, 'at', coalesce(i.sent_at, i.created_at))
      order by coalesce(i.sent_at, i.created_at) desc), '[]'::jsonb)
    from (select * from zil.invoices x where x.customer_id = p_customer and (p_staff or x.status <> 'draft') order by x.created_at desc limit 50) i $$;
create function app.account_invoices(p_customer uuid) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$ select app.invoices_of(p_customer) $$;

create function app.invoice_mail(i zil.invoices, p_template text, p_more jsonb, p_dedupe text) returns void language sql security definer set search_path = pg_catalog, pg_temp as $$
  select app.email_enqueue(p_template, i.email, jsonb_strip_nulls(jsonb_build_object('first_name', split_part(i.name, ' ', 1), 'number', i.number, 'token', i.token, 'total', app.money(i.total_cents), 'left', app.money(greatest(app.invoice_balance(i), 0)),
      'due', to_char(i.due_on, 'FMMonth FMDD, YYYY'), 'note', i.note, 'etransfer_email', nullif(app.setting('invoice') ->> 'etransfer_email', ''), 'tax', case when i.tax_cents + i.pst_cents > 0 then app.money(i.tax_cents + i.pst_cents) end, 'tax_label', i.tax_label,
      'lines', (select jsonb_agg(jsonb_build_object('name', l ->> 'what', 'detail', (l ->> 'qty') || ' x ' || case when (l ->> 'unit_cents')::bigint < 0 then '-' else '' end || app.money(abs((l ->> 'unit_cents')::bigint)), 'total', case when (l ->> 'cents')::bigint < 0 then '-' else '' end || app.money(abs((l ->> 'cents')::bigint)))) from jsonb_array_elements(i.lines) l)) || p_more),
    'transactional', p_dedupe) $$;

-- The To dos of one invoice: money to give back, and the last reminder passed. Each closes by itself.
create function app.invoice_todos(i zil.invoices) returns void language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare b bigint := app.invoice_balance(i); v_url text := '/staff/invoices/' || i.id; v_title text := 'Give back ' || app.money(-b) || ' on invoice ' || i.number;
begin
  if b < 0 then
    update app.todo set title = v_title where source = 'invoice_back:' || i.id and done_at is null;
    if not found then
      insert into app.todo (title, priority, source, kind, role, detail, url, object_id, due)
      values (v_title, 1, 'invoice_back:' || i.id, 'money', 'finance', 'More money came in than the invoice asks. Send it from the bank, then record it on the invoice. This closes by itself.', v_url, i.id::text, app.today() + 2);
    end if;
  end if;
  update app.todo set done_at = now() where done_at is null and (source = 'invoice_back:' || i.id and b >= 0 or source = 'invoice_late:' || i.id and (b <= 0 or i.due_on >= app.today()));
end $$;

-- "HST 13% (Ontario)": one place for it. The order's invoice printed 13.0000000000000000%.
create function app.tax_label(r zil.tax_rules) returns text language sql immutable set search_path = pg_catalog, pg_temp as $$
  select case when r.hst_bps > 0 then 'HST ' || trim_scale(r.hst_bps / 100.0) || '%' else 'GST ' || trim_scale(r.gst_bps / 100.0) || '%' || case when r.collect_pst and r.pst_bps > 0 then ' and PST ' || trim_scale(r.pst_bps / 100.0) || '%' else '' end end || ' (' || r.name || ')' $$;
revoke all on function app.tax_label(zil.tax_rules) from public, anon, authenticated, service_role;
select pg_temp.patch_fn('app.order_invoice(zil.orders)'::regprocedure, $o$(select case when r.hst_bps > 0 then 'HST ' || (r.hst_bps / 100.0)::text || '%' else 'GST ' || (r.gst_bps / 100.0)::text || '%' ||
                    case when r.collect_pst and r.pst_bps > 0 then ' and PST ' || (r.pst_bps / 100.0)::text || '%' else '' end end || ' (' || r.name || ')' from$o$, $n$(select app.tax_label(r) from$n$);

-- ---- writing and sending ----------------------------------------------------------------------------------------------------------------------
-- the lines, tax and totals of a draft
create function app.invoice_sums(p_id uuid) returns zil.invoices language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare i zil.invoices; t zil.tax_rules; v_sub bigint; v_tax bigint := 0; v_pst bigint := 0; v_label text;
begin
  select * into i from zil.invoices where id = p_id;
  select * into t from zil.tax_rules where province = i.province;
  select coalesce(sum((l ->> 'cents')::bigint), 0) into v_sub from jsonb_array_elements(i.lines) l;
  if i.no_tax_why is null and v_sub > 0 then
    v_tax := round(v_sub::numeric * (t.gst_bps + t.hst_bps) / 10000);
    v_pst := case when t.collect_pst then round(v_sub::numeric * t.pst_bps / 10000) else 0 end;
    v_label := app.tax_label(t);
  end if;
  update zil.invoices set subtotal_cents = v_sub, tax_cents = v_tax, pst_cents = v_pst, total_cents = v_sub + v_tax + v_pst, tax_label = v_label where id = p_id returning * into i;
  return i;
end $$;

create function app.invoice_line(p_what text, p_qty text, p_price text) returns jsonb language plpgsql immutable set search_path = pg_catalog, pg_temp as $$
declare v_what text := btrim(coalesce(p_what, '')); v_qty text := coalesce(nullif(app.amount_text(p_qty), ''), '1'); v_price text := app.amount_text(p_price); c bigint;
begin
  if length(v_what) not between 2 and 200 then raise exception 'Write what each line is for (2 to 200 characters).' using errcode = '22023'; end if;
  if v_qty !~ '^[0-9]{1,6}([.][0-9]{1,2})?$' or v_qty::numeric <= 0 then raise exception 'Give how many of "%", like 3 or 1.5.', left(v_what, 40) using errcode = '22023'; end if;
  if v_price !~ '^-?[0-9]{1,7}([.][0-9]{1,2})?$' then raise exception 'Give the price of "%" in dollars, like 480.25. A discount starts with a minus.', left(v_what, 40) using errcode = '22023'; end if;
  c := round(v_price::numeric * 100);
  if abs(round(v_qty::numeric * c)) > 1000000000 then raise exception 'That line is too large.' using errcode = '22023'; end if;
  return jsonb_build_object('what', v_what, 'qty', trim_scale(v_qty::numeric), 'unit_cents', c, 'cents', round(v_qty::numeric * c)::bigint);
end $$;

-- A new draft, or a change of one. The lines come as what_1, qty_1, price_1 and so on; an empty line is left out.
create function app.invoice_save(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare i zil.invoices; v_id uuid; v_lines jsonb := '[]'; n integer; v_due text := coalesce(btrim(p ->> 'due_on'), ''); v_email text := lower(btrim(coalesce(p ->> 'email', ''))); v_name text := btrim(coalesce(p ->> 'name', '')); v_new boolean;
  v_why text := nullif(btrim(p ->> 'no_tax_why'), ''); v_days integer := coalesce((app.setting('invoices') ->> 'due_days')::integer, 14);
begin
  if not app.money_role_ok() then raise exception 'This is for Finance and Admin.' using errcode = '42501'; end if;
  if coalesce(p ->> 'id', '') <> '' and p ->> 'id' !~ '^[0-9a-f-]{36}$' then raise exception 'That invoice was not found.' using errcode = '22023'; end if;
  v_id := coalesce(nullif(p ->> 'id', '')::uuid, gen_random_uuid());
  if length(v_name) not between 2 and 120 then raise exception 'Write who the invoice is for.' using errcode = '22023'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(v_email) > 254 then raise exception 'Write the email the invoice goes to.' using errcode = '22023'; end if;
  if not exists (select 1 from zil.tax_rules where province = p ->> 'province') then raise exception 'Choose the province. It sets the tax.' using errcode = '22023'; end if;
  if v_due = '' then v_due := (app.today() + v_days)::text; end if;
  if v_due !~ '^\d{4}-\d{2}-\d{2}$' or v_due::date < app.today() or v_due::date > app.today() + 366 then raise exception 'Choose a due day from today on, within a year.' using errcode = '22023'; end if;
  if coalesce(p ->> 'no_tax', '') in ('on', 'true') and length(coalesce(v_why, '')) < 3 then raise exception 'Say why there is no tax, like "Outside Canada". The customer reads it.' using errcode = '22023'; end if;
  if coalesce(p ->> 'no_tax', '') not in ('on', 'true') then v_why := null; end if;
  for n in select m[1]::integer from jsonb_object_keys(p) k cross join lateral regexp_match(k, '^what_([0-9]{1,2})$') m where m is not null order by 1 loop
    continue when btrim(concat(p ->> ('what_' || n), p ->> ('price_' || n))) = '';
    v_lines := v_lines || app.invoice_line(p ->> ('what_' || n), p ->> ('qty_' || n), p ->> ('price_' || n));
  end loop;
  if jsonb_array_length(v_lines) > 40 then raise exception 'At most 40 lines fit on one invoice.' using errcode = '22023'; end if;
  select * into i from zil.invoices where id = v_id for update;
  v_new := i.id is null;
  if not v_new and i.status <> 'draft' then raise exception '% was sent, so it does not change any more. Credit it, or make it void and copy it.', i.number using errcode = '22023'; end if;
  insert into zil.invoices (id, name, company, email, address, province, lines, no_tax_why, due_on, po, note, customer_id, created_by)
  values (v_id, v_name, left(nullif(btrim(p ->> 'company'), ''), 120), v_email, left(nullif(btrim(p ->> 'address'), ''), 400), p ->> 'province', v_lines, left(v_why, 200), v_due::date, left(nullif(btrim(p ->> 'po'), ''), 60), left(nullif(btrim(p ->> 'note'), ''), 600),
    (select c.id from zil.customers c where lower(c.email) = v_email and c.deleted_at is null), p_staff)
  on conflict (id) do update set name = excluded.name, company = excluded.company, email = excluded.email, address = excluded.address, province = excluded.province, lines = excluded.lines, no_tax_why = excluded.no_tax_why,
    due_on = excluded.due_on, po = excluded.po, note = excluded.note, customer_id = excluded.customer_id;
  i := app.invoice_sums(v_id);
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, case when v_new then 'invoice.new' else 'invoice.change' end, v_id::text, jsonb_build_object('total_cents', i.total_cents));
  perform app.live_bump(array['money']);
  return jsonb_build_object('ok', true, 'id', v_id, 'url', '/staff/invoices/' || v_id, 'message', 'Saved. Check it, then send it.');
end $$;

-- Everything else that happens to an invoice. A second press of the same button changes nothing.
create function app.invoice_act(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare i zil.invoices; z zil.invoices; e zil.invoice_events; v_do text := coalesce(p ->> 'do', ''); v_amt text := app.amount_text(p ->> 'amount'); v_cents bigint; b bigint; v_ref text := btrim(coalesce(p ->> 'reference', '')); v_key text; v_how text := coalesce(nullif(p ->> 'how', ''), 'etransfer');
  v_why text := left(nullif(btrim(p ->> 'reason'), ''), 300); v_other text; v_msg text; v_id uuid; v_email text := lower(btrim(coalesce(p ->> 'email', ''))); v_due text := coalesce(btrim(p ->> 'due_on'), ''); v_n integer;
begin
  if not app.money_role_ok() then raise exception 'This is for Finance and Admin.' using errcode = '42501'; end if;
  if coalesce(p ->> 'id', '') !~ '^[0-9a-f-]{36}$' then raise exception 'That invoice was not found.' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtext('app.bank_receipt'));   -- first, as every other place that records bank money
  select * into i from zil.invoices where id = (p ->> 'id')::uuid for update;
  if i.id is null then raise exception 'That invoice was not found.' using errcode = '22023'; end if;
  z := i; b := app.invoice_balance(i);

  -- a draft
  if v_do in ('line_add', 'line_remove', 'discard') then
    if i.status <> 'draft' then raise exception '% was sent, so it does not change any more. Credit it, or make it void and copy it.', i.number using errcode = '22023'; end if;
    if v_do = 'discard' then
      delete from zil.invoices where id = i.id; v_msg := 'The draft is gone.';
    elsif v_do = 'line_add' then
      if jsonb_array_length(i.lines) >= 40 then raise exception 'At most 40 lines fit on one invoice.' using errcode = '22023'; end if;
      update zil.invoices set lines = lines || app.invoice_line(p ->> 'what', p ->> 'qty', p ->> 'price') where id = i.id;
      i := app.invoice_sums(i.id); v_msg := 'Added. The total is ' || app.money(greatest(i.total_cents, 0)) || '.';
    else
      if coalesce(p ->> 'line', '') !~ '^[0-9]{1,2}$' or (p ->> 'line')::integer not between 1 and jsonb_array_length(i.lines) then raise exception 'That line is not on the invoice any more.' using errcode = '22023'; end if;
      update zil.invoices set lines = lines - ((p ->> 'line')::integer - 1) where id = i.id;
      i := app.invoice_sums(i.id); v_msg := 'The line is off.';
    end if;
  elsif v_do = 'send' then
    if i.status = 'sent' then return jsonb_build_object('ok', true, 'message', i.number || ' was sent already.'); end if;
    if i.status <> 'draft' then raise exception '% is void.', i.number using errcode = '22023'; end if;
    i := app.invoice_sums(i.id);
    if i.total_cents <= 0 then raise exception 'Add a line with a price first.' using errcode = '22023'; end if;
    if i.due_on < app.today() then raise exception 'The due day is past. Change it first.' using errcode = '22023'; end if;
    update zil.invoices set status = 'sent', sent_at = now(), number = 'ZI-' || nextval('zil.invoice_number'), customer_id = coalesce(customer_id, (select c.id from zil.customers c where lower(c.email) = i.email and c.deleted_at is null)) where id = i.id returning * into i;
    perform app.invoice_mail(i, 'customer_invoice', '{}', 'invoice:' || i.id);
    v_msg := i.number || ' is on its way to ' || i.email || '.';
  elsif v_do = 'copy' then
    insert into zil.invoices (name, company, email, address, province, customer_id, lines, no_tax_why, due_on, po, note, created_by)
    values (i.name, i.company, i.email, i.address, i.province, i.customer_id, i.lines, i.no_tax_why, app.today() + coalesce((app.setting('invoices') ->> 'due_days')::integer, 14), i.po, i.note, p_staff) returning id into v_id;
    perform app.invoice_sums(v_id); v_msg := 'A copy is ready as a draft.';
  elsif i.status <> 'sent' then
    raise exception '%', case i.status when 'void' then i.number || ' is void.' else 'Send the invoice first.' end using errcode = '22023';

  -- a sent invoice
  elsif v_do = 'resend' then
    if v_email = '' then v_email := i.email; end if;
    if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(v_email) > 254 then raise exception 'Write the email the invoice goes to.' using errcode = '22023'; end if;
    if not app.rate_check('invoice_again:' || i.id, 1, '5 minutes') then raise exception 'It was just sent. Wait five minutes before you send it again.' using errcode = '22023'; end if;
    update zil.invoices set email = v_email, customer_id = case when v_email = i.email then customer_id else (select c.id from zil.customers c where lower(c.email) = v_email and c.deleted_at is null) end where id = i.id returning * into i;
    perform app.invoice_mail(i, 'customer_invoice', '{}', 'invoice_again:' || i.id || ':' || gen_random_uuid());
    v_msg := i.number || ' is on its way to ' || i.email || ' again.';
  elsif v_do = 'due' then
    if v_due !~ '^\d{4}-\d{2}-\d{2}$' or v_due::date < app.today() or v_due::date > app.today() + 366 then raise exception 'Choose a due day from today on, within a year.' using errcode = '22023'; end if;
    update zil.invoices set due_on = v_due::date, remind_step = null where id = i.id returning * into i;
    v_msg := 'The due day is ' || to_char(i.due_on, 'FMMonth FMDD') || ' now. Reminders follow it.';
  elsif v_do = 'remind' then
    if b <= 0 then raise exception 'Nothing is open on %.', i.number using errcode = '22023'; end if;
    if 'invoice:' || i.id = any (app.invoices_maybe_paid()) then raise exception 'A bank email that may be this payment waits on Money. Settle it there first.' using errcode = '22023'; end if;
    if i.reminded_at > now() - interval '24 hours' then raise exception 'A reminder went out in the last 24 hours.' using errcode = '22023'; end if;
    update zil.invoices set reminded_at = now() where id = i.id returning * into i;
    perform app.invoice_mail(i, 'customer_invoice_reminder', jsonb_build_object('late', i.due_on < app.today()), 'invoice_remind:' || i.id || ':' || app.today());
    v_msg := 'A reminder is on its way.';
  elsif v_do = 'void' then
    if length(coalesce(v_why, '')) < 5 then raise exception 'Say why it is void. The customer reads it.' using errcode = '22023'; end if;
    if i.paid_cents > i.refunded_cents then raise exception 'Money is on this invoice. Credit it, then send the money back.' using errcode = '22023'; end if;
    update zil.invoices set status = 'void', voided_at = now(), void_reason = v_why where id = i.id returning * into i;
    perform app.invoice_mail(i, 'customer_invoice_changed', jsonb_build_object('what', 'void', 'why', v_why), 'invoice_void:' || i.id);
    v_msg := i.number || ' is void.';

  -- money
  elsif v_do in ('payment', 'refund', 'credit') then
    if v_amt <> '' and v_amt !~ '^[0-9]{1,7}([.][0-9]{1,2})?$' then raise exception 'Give the amount in dollars, like 480.25.' using errcode = '22023'; end if;
    v_cents := coalesce(round(nullif(v_amt, '')::numeric * 100)::bigint, case when v_do = 'refund' then -b else b end);
    if v_do = 'credit' then
      if length(coalesce(v_why, '')) < 5 then raise exception 'Say what the credit is for. The customer reads it.' using errcode = '22023'; end if;
      if v_amt = '' then raise exception 'Give the amount in dollars, like 480.25.' using errcode = '22023'; end if;
      if v_cents > i.total_cents - i.credited_cents then raise exception 'At most % can be credited.', app.money(i.total_cents - i.credited_cents) using errcode = '22023'; end if;
      if exists (select 1 from zil.invoice_events x where x.invoice_id = i.id and x.kind = 'credit' and x.amount_cents = v_cents and x.note = v_why and x.at > now() - interval '2 minutes') then return jsonb_build_object('ok', true, 'message', 'That credit is recorded already.'); end if;
    else
      if length(v_ref) not between 3 and 60 or v_ref !~ '[A-Za-z0-9]' then raise exception 'Write the reference the bank shows (3 to 60 characters).' using errcode = '22023'; end if;
      if v_how not in ('etransfer', 'bank', 'cheque') then raise exception 'Choose how it was paid.' using errcode = '22023'; end if;
      v_key := v_how || case when v_do = 'refund' then '_out:' else ':' end || upper(regexp_replace(v_ref, '[\s#]+', '', 'g'));
      select * into e from zil.invoice_events where ref = v_key;
      if e.invoice_id = i.id and e.amount_cents = v_cents and e.at > now() - interval '2 minutes' then return jsonb_build_object('ok', true, 'message', 'That is recorded already.'); end if;
      select u.words into v_other from app.money_ref_uses(app.money_key(v_key)) u limit 1;
      if v_other is not null and v_how = 'cheque' then
        -- two people can both send cheque 101, one person does not
        if exists (select 1 from app.money_ref_uses(app.money_key(v_key)) u where u.words = 'invoice ' || i.number) then raise exception 'That cheque is already recorded on invoice %.', i.number using errcode = '22023'; end if;
        if coalesce(p ->> 'another', '') <> 'on' then raise exception 'That number is already recorded on %. If this is somebody else''s cheque, tick "It is another cheque with this number".', v_other using errcode = '22023'; end if;
        v_key := v_key || '#' || i.number; v_other := null;
        select * into e from zil.invoice_events where ref = v_key;
        if e.id is not null and e.amount_cents = v_cents and e.at > now() - interval '2 minutes' then return jsonb_build_object('ok', true, 'message', 'That is recorded already.'); end if;
        if e.id is not null then raise exception 'That cheque is already recorded on invoice %.', i.number using errcode = '22023'; end if;
      end if;
      if v_other is not null then raise exception 'That reference is already recorded on %.', v_other using errcode = '22023'; end if;
    end if;
    if v_do = 'payment' then
      if coalesce(p ->> 'accepted', '') <> 'on' then raise exception 'Look at the bank account first. Then tick that the money is there.' using errcode = '22023'; end if;
      if b <= 0 and coalesce(p ->> 'over', '') <> 'on' then raise exception 'Nothing is open on %. If this money is really for it, tick "More than is owed".', i.number using errcode = '22023'; end if;
      if v_cents > b and coalesce(p ->> 'over', '') <> 'on' then raise exception '% is open on %. If more came in, tick "More than is owed": the rest goes back.', app.money(b), i.number using errcode = '22023'; end if;
      -- the bank's own email about the same money is settled there, so it does not count twice
      if coalesce(p ->> 'anyway', '') <> 'on' and exists (select 1 from app.bank_receipt r cross join lateral app._bank_candidates(r) c where r.status = 'new' and r.verified and r.amount_cents = v_cents
          and r.bank_reference is distinct from upper(regexp_replace(v_ref, '[^A-Za-z0-9]', '', 'g')) and c.item = 'invoice:' || i.id and (c.by_number or c.name_full)) then
        raise exception 'A bank email about % that may be this money waits on Money. Record it there. If this is another one, tick "Record it anyway".', app.money(v_cents) using errcode = '22023'; end if;
    elsif v_do = 'refund' then
      if b >= 0 then raise exception 'No money waits to go back on %. Credit the invoice first.', i.number using errcode = '22023'; end if;
      if v_cents > -b then raise exception 'At most % goes back on %.', app.money(-b), i.number using errcode = '22023'; end if;
      if coalesce(p ->> 'sent', '') <> 'on' then raise exception 'Send it from the bank first. Then tick that it left the bank account.' using errcode = '22023'; end if;
    end if;
    if coalesce(v_cents, 0) <= 0 then raise exception 'Give the amount in dollars, like 480.25.' using errcode = '22023'; end if;
    i := app.invoice_event(i, v_do, v_cents, v_key, v_why, p_staff);
    if v_do = 'payment' then
      perform app._bank_pair(r.id) from app.bank_receipt r where r.status = 'new' and v_how <> 'cheque' and r.bank_reference = upper(regexp_replace(v_ref, '[^A-Za-z0-9]', '', 'g'));
    end if;
    b := app.invoice_balance(i);
    v_msg := case v_do when 'credit' then app.money(v_cents) || ' is credited.' when 'refund' then 'Recorded. ' || app.money(v_cents) || ' went back.' else app.money(v_cents) || ' is recorded.' end
      || case when b > 0 then ' ' || app.money(b) || ' is still open.' when b < 0 then ' ' || app.money(-b) || ' goes back to the customer.' when v_do = 'payment' then ' ' || i.number || ' is paid.' else '' end;
  elsif v_do = 'mistake' then
    if coalesce(p ->> 'event', '') !~ '^[0-9a-f-]{36}$' then raise exception 'That payment was not found.' using errcode = '22023'; end if;
    select * into e from zil.invoice_events where id = (p ->> 'event')::uuid and invoice_id = i.id and kind = 'payment';
    if e.id is null then raise exception 'That payment was not found.' using errcode = '22023'; end if;
    if e.undone_at is not null then raise exception 'That payment is off the invoice already.' using errcode = '22023'; end if;
    if length(coalesce(v_why, '')) < 5 then raise exception 'Say what happened.' using errcode = '22023'; end if;
    if exists (select 1 from app.bank_receipt r where r.status = 'recorded' and r.payment_ref = 'invoice:' || e.id) then raise exception 'The bank''s own email says this money came in, so it stays.' using errcode = '22023'; end if;
    if i.paid_cents - e.amount_cents < i.refunded_cents then raise exception 'Part of this money was sent back, so it did arrive.' using errcode = '22023'; end if;
    i := app.invoice_event(i, 'mistake', e.amount_cents, null, v_why, p_staff, e.id);
    v_msg := app.money(e.amount_cents) || ' is off ' || i.number || '. ' || app.money(greatest(app.invoice_balance(i), 0)) || ' is open.';
  else raise exception 'That action is not available.' using errcode = '22023';
  end if;
  if v_do <> 'discard' and i.status <> 'draft' then perform app.invoice_todos(i); end if;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'invoice.' || v_do, i.id::text, jsonb_strip_nulls(jsonb_build_object('number', i.number, 'amount_cents', coalesce(v_cents, e.amount_cents), 'reference', v_key, 'reason', v_why, 'due_on', case when v_do = 'due' then i.due_on end, 'was_due', case when v_do = 'due' then z.due_on end)));
  perform app.live_bump(array['money', 'todos']);
  return jsonb_build_object('ok', true, 'message', v_msg) || case when v_id is not null then jsonb_build_object('url', '/staff/invoices/' || v_id, 'id', v_id) when v_do = 'discard' then jsonb_build_object('url', '/staff/invoices') else '{}'::jsonb end;
end $$;

-- One movement: the numbers, what it changes in the books, and the email. The caller holds the row.
create function app.invoice_event(i zil.invoices, p_kind text, p_cents bigint, p_ref text, p_note text, p_staff uuid, p_of uuid default null) returns zil.invoices language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare n zil.invoices; v_id uuid := gen_random_uuid(); b bigint;
begin
  update zil.invoices set paid_cents = paid_cents + case p_kind when 'payment' then p_cents when 'mistake' then -p_cents else 0 end, refunded_cents = refunded_cents + case when p_kind = 'refund' then p_cents else 0 end,
    credited_cents = credited_cents + case when p_kind = 'credit' then p_cents else 0 end where id = i.id returning * into n;
  -- the reference of a mistake is open again for the place where the money really belongs
  if p_kind = 'mistake' then update zil.invoice_events set undone_at = now(), ref = ref || ':undone:' || id where id = p_of; end if;
  insert into zil.invoice_events (id, invoice_id, kind, amount_cents, ref, note, of_event, book, staff_id) values (v_id, n.id, p_kind, p_cents, p_ref, p_note, p_of, app.invoice_book_diff(app.invoice_books(n), app.invoice_books(i)), p_staff);
  b := app.invoice_balance(n);
  if p_kind = 'payment' then perform app.invoice_mail(n, 'customer_invoice_payment', jsonb_strip_nulls(jsonb_build_object('amount', app.money(p_cents), 'done', b <= 0, 'back', case when b < 0 then app.money(-b) end)), 'invoice_pay:' || v_id);
  else perform app.invoice_mail(n, 'customer_invoice_changed', jsonb_strip_nulls(jsonb_build_object('what', p_kind, 'amount', app.money(p_cents), 'why', case when p_kind = 'credit' then p_note end, 'back', case when b < 0 then app.money(-b) end)), 'invoice_ev:' || v_id);
  end if;
  return n;
end $$;

-- the invoices that a bank email waiting for a person may be about: nobody is asked for money that may be here
create function app.invoices_maybe_paid() returns text[] language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce(array_agg(distinct c.item), '{}') from app.bank_receipt r cross join lateral app._bank_candidates(r) c where r.status = 'new' and c.item like 'invoice:%' $$;

-- ---- reminders ---------------------------------------------------------------------------------------------------------------------------------
-- Once a day. Each step is counted from the due day (minus: before it). A day that was missed is not made up: only the newest step goes.
create function app.invoices_remind() returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare i zil.invoices; s jsonb := coalesce(app.setting('invoices'), '{}'); v_before integer := greatest(coalesce((s ->> 'remind_before_days')::integer, 0), 0); v_after integer[]; v_last integer; v_step integer; v_day integer; n integer := 0; v_todo integer := 0; v_wait text[] := app.invoices_maybe_paid();
begin
  select coalesce(array_agg(x order by x), '{}') into v_after from (select distinct (e)::integer as x from jsonb_array_elements_text(case when jsonb_typeof(s -> 'remind_after_days') = 'array' then s -> 'remind_after_days' else '[]' end) e where e ~ '^[0-9]{1,3}$' and e::integer > 0) q;
  v_last := v_after[cardinality(v_after)];
  for i in select * from zil.invoices x where x.status = 'sent' and x.total_cents - x.credited_cents > x.paid_cents - x.refunded_cents and x.due_on <= app.today() + v_before order by x.due_on for update skip locked loop
    continue when 'invoice:' || i.id = any (v_wait);
    begin
      v_day := app.today() - i.due_on;
      v_step := case when v_day <= 0 then case when v_before > 0 then -v_before end else (select max(a) from unnest(v_after) a where a <= v_day) end;
      -- not the day it was sent, not twice for one step, and not while a payment may be on its way
      if v_step is not null and i.remind_step is distinct from v_step and (i.sent_at at time zone 'America/Toronto')::date < app.today() - 1 and coalesce(i.reminded_at, '-infinity') < now() - interval '20 hours'
         and not exists (select 1 from zil.invoice_events e where e.invoice_id = i.id and e.kind = 'payment' and e.at > now() - interval '2 days') then
        update zil.invoices set remind_step = v_step, reminded_at = now() where id = i.id returning * into i;
        if not app.person_only(i.email) then
          perform app.invoice_mail(i, 'customer_invoice_reminder', jsonb_build_object('late', v_day > 0), 'invoice_remind:' || i.id || ':' || app.today()); n := n + 1;
        end if;
      end if;
      -- after the last one a person takes over
      if v_day > 0 and v_day >= coalesce(v_last, 1) and not exists (select 1 from app.todo t where t.source = 'invoice_late:' || i.id and (t.done_at is null or t.created_at > now() - interval '14 days')) then
        insert into app.todo (title, priority, source, kind, role, detail, url, object_id, due)
        values ('Call about invoice ' || i.number || ': ' || app.money(app.invoice_balance(i)) || ' is ' || v_day || ' days late', 2, 'invoice_late:' || i.id, 'money', 'finance', 'Every reminder went out. Call or write, then record the payment, move the due day or credit it. This closes by itself when it is paid.', '/staff/invoices/' || i.id, i.id::text, app.today() + 2);
        v_todo := v_todo + 1;
      end if;
    exception when others then raise warning 'invoice %: %', i.id, sqlerrm;
    end;
  end loop;
  return jsonb_build_object('ok', true, 'reminded', n, 'todos', v_todo);
end $$;

-- ---- the lists ---------------------------------------------------------------------------------------------------------------------------------
create function app.invoice_staff(p_staff uuid) returns void language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
begin
  if not exists (select 1 from app.staff where id = p_staff and active and role in ('admin', 'finance', 'sales', 'support')) then raise exception 'This is for Admin, Finance, Sales and Support.' using errcode = '42501'; end if;
end $$;

-- Orders and invoices together. What is owed is narrowed by plain columns first, so the rule runs only for the few that can owe.
create or replace function app.invoices_desk(p_staff uuid, p jsonb default '{}'::jsonb) returns jsonb language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare v_show text := coalesce(nullif(p ->> 'show', ''), 'all'); v_q text := nullif(btrim(coalesce(p ->> 'q', '')), ''); v_rows jsonb; v_owing record; v_like text := '%' || replace(replace(replace(nullif(btrim(coalesce(p ->> 'q', '')), ''), '\', '\\'), '%', '\%'), '_', '\_') || '%';
begin
  perform app.invoice_staff(p_staff);
  if v_show not in ('owing', 'paid', 'all', 'written', 'draft') then v_show := 'all'; end if;
  select count(*) as n, coalesce(sum(c), 0) as cents into v_owing from (
    select app.order_owed(o) as c from zil.orders o where o.status not in ('new', 'cancelled', 'refunded') and o.total_cents + o.credited_cents > o.paid_cents
    union all select app.invoice_balance(i) from zil.invoices i where i.status = 'sent' and i.total_cents - i.credited_cents > i.paid_cents - i.refunded_cents) x where c > 0;
  with found as materialized (select c.id from zil.customers c where v_q is not null and c.email ilike v_like),
  ord as (
    select o.id, 'order' as kind, o.number, o.customer_name as name, c.email, o.status, coalesce(o.paid_at, o.created_at) as d, o.total_cents, o.paid_cents, o.refunded_cents, app.order_owed(o) as owed, null::date as due_on, '/staff/orders/' || o.id as url
      from zil.orders o join zil.customers c on c.id = o.customer_id
     where o.status <> 'new' and v_show in ('all', 'owing', 'paid')
       and (v_show = 'all' or v_show = 'owing' and o.status not in ('cancelled', 'refunded') and o.total_cents + o.credited_cents > o.paid_cents or v_show = 'paid' and o.paid_cents >= o.total_cents and app.order_owed(o) = 0)
       and (v_q is null or o.number ilike v_like or o.customer_name ilike v_like or o.customer_id in (select id from found))
     order by coalesce(o.paid_at, o.created_at) desc, o.id desc limit 200),
  inv as (
    select i.id, 'invoice', coalesce(i.number, 'Draft'), concat_ws(', ', i.name, i.company), i.email, app.invoice_state(i), coalesce(i.sent_at, i.created_at), i.total_cents, i.paid_cents, i.refunded_cents, greatest(app.invoice_balance(i), 0), i.due_on, '/staff/invoices/' || i.id
      from zil.invoices i
     where (v_show in ('all', 'written') or v_show = 'draft' and i.status = 'draft' or v_show = 'owing' and i.status = 'sent' and i.total_cents - i.credited_cents > i.paid_cents - i.refunded_cents
        or v_show = 'paid' and i.status = 'sent' and i.paid_cents > i.refunded_cents and i.total_cents - i.credited_cents <= i.paid_cents - i.refunded_cents)
       and (v_q is null or i.number ilike v_like or i.name ilike v_like or i.company ilike v_like or i.email ilike v_like)
     order by i.created_at desc, i.id desc limit 200)
  select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'kind', r.kind, 'number', r.number, 'name', r.name, 'email', r.email, 'status', r.status, 'date', r.d, 'total_cents', r.total_cents, 'paid_cents', r.paid_cents, 'refunded_cents', r.refunded_cents,
      'balance_cents', r.owed, 'due_on', r.due_on, 'url', r.url) order by r.d desc, r.id desc), '[]'::jsonb) into v_rows from (select * from ord union all select * from inv order by d desc, id desc limit 200) r;
  return jsonb_build_object('owing_count', v_owing.n, 'owing_cents', v_owing.cents, 'rows', v_rows, 'drafts', (select count(*) from zil.invoices where status = 'draft'));
end $$;

-- Who owes: one row a person, with every open order and invoice. An order is due the day its work is agreed, so it counts from there.
create function app.invoices_owing(p_staff uuid) returns jsonb language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare v jsonb;
begin
  perform app.invoice_staff(p_staff);
  with item as (
    select lower(c.email) as who, o.customer_name as name, o.customer_id, 'order' as kind, o.number, '/staff/orders/' || o.id as url, app.order_owed(o) as owed, (coalesce(o.price_changed_at, o.paid_at, o.created_at) at time zone 'America/Toronto')::date as due
      from zil.orders o join zil.customers c on c.id = o.customer_id where o.status not in ('new', 'cancelled', 'refunded') and o.total_cents + o.credited_cents > o.paid_cents
    union all select i.email, coalesce(i.company, i.name), i.customer_id, 'invoice', i.number, '/staff/invoices/' || i.id, app.invoice_balance(i), i.due_on
      from zil.invoices i where i.status = 'sent' and i.total_cents - i.credited_cents > i.paid_cents - i.refunded_cents),
  p as (select who, (array_agg(name order by due desc))[1] as name, (array_agg(customer_id) filter (where customer_id is not null))[1] as customer_id, sum(owed) as owed, min(due) as oldest,
      sum(owed) filter (where app.today() - due <= 0) as b0, sum(owed) filter (where app.today() - due between 1 and 30) as b30, sum(owed) filter (where app.today() - due between 31 and 60) as b60, sum(owed) filter (where app.today() - due > 60) as b61,
      jsonb_agg(jsonb_build_object('kind', kind, 'number', number, 'url', url, 'owed_cents', owed, 'due', due, 'days', greatest(app.today() - due, 0)) order by due, number) as items from item where owed > 0 group by who)
  select jsonb_build_object('on', app.today(), 'total_cents', coalesce(sum(owed), 0), 'not_due_cents', coalesce(sum(b0), 0), 'd30_cents', coalesce(sum(b30), 0), 'd60_cents', coalesce(sum(b60), 0), 'older_cents', coalesce(sum(b61), 0),
    'people', coalesce(jsonb_agg(jsonb_build_object('name', name, 'email', who, 'customer_id', customer_id, 'owed_cents', owed, 'oldest', oldest, 'not_due_cents', coalesce(b0, 0), 'd30_cents', coalesce(b30, 0), 'd60_cents', coalesce(b60, 0), 'older_cents', coalesce(b61, 0), 'items', items) order by oldest, who), '[]'::jsonb)) into v from p;
  return v;
end $$;

-- What a new invoice starts with: the provinces and their tax, and the person it was opened from (a customer, a partner or a print shop, by id).
create function app.invoice_start(p jsonb, p_staff uuid) returns jsonb language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare w record; v_id uuid := case when coalesce(p ->> 'who', '') ~ '^[0-9a-f-]{36}$' then (p ->> 'who')::uuid end;
begin
  if not app.money_role_ok() then raise exception 'This is for Finance and Admin.' using errcode = '42501'; end if;
  select * into w from (select c.name, null::text as company, c.email, (select o.province from zil.orders o where o.customer_id = c.id order by o.created_at desc limit 1) as province from zil.customers c where c.id = v_id and c.deleted_at is null
    union all select r.name, null, r.email, null from zil.partners r where r.id = v_id
    union all select coalesce(nullif(s.contact_name, ''), s.name), s.name, s.email, s.province from zil.print_shops s where s.id = v_id) x limit 1;
  return jsonb_build_object('new_id', gen_random_uuid(), 'due_on', app.today() + coalesce((app.setting('invoices') ->> 'due_days')::integer, 14), 'today', app.today(), 'name', w.name, 'company', w.company, 'email', w.email, 'province', coalesce(w.province, 'ON'),
    'provinces', (select jsonb_agg(jsonb_build_object('code', t.province, 'name', t.name, 'tax_bps', t.gst_bps + t.hst_bps, 'pst_bps', case when t.collect_pst then t.pst_bps else 0 end) order by t.name) from zil.tax_rules t));
end $$;
create function app.invoice_one(p_id uuid, p_staff uuid) returns jsonb language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
begin
  perform app.invoice_staff(p_staff);
  return (select app.invoice_view(i, true) from zil.invoices i where i.id = p_id);
end $$;

-- ---- the bank's own emails ---------------------------------------------------------------------------------------------------------------------
select pg_temp.patch_fn('app._mail_numbers(text)'::regprocedure, '(Z[ -]?[0-9]{1,6})', '(ZI?[ -]?[0-9]{1,6})');
select pg_temp.patch_fn('app._bank_owed()'::regprocedure, $o$ and (o.status <> 'new' or o.created_at > now() - interval '180 days')$o$, $n$ and (o.status <> 'new' or o.created_at > now() - interval '180 days')
  union all
  select 'invoice:' || i.id, i.number, array_remove(array[i.name, i.company], null), app.invoice_balance(i), null::bigint[], '/staff/invoices/' || i.id
    from zil.invoices i where i.status = 'sent' and i.total_cents - i.credited_cents > i.paid_cents - i.refunded_cents$n$);
select pg_temp.patch_fn('app._bank_paid(date)'::regprocedure, $o$not exists (select 1 from zil.payments y where y.stripe_ref = x.stripe_ref)$o$, $n$not exists (select 1 from zil.payments y where y.stripe_ref = x.stripe_ref)
  union all
  select 'invoice:' || i.id, i.number, array_remove(array[i.name, i.company], null), e.amount_cents, (e.at at time zone 'America/Toronto')::date, substring(e.ref from '^(?:etransfer|bank):([^a-z]+)$'), 'invoice:' || e.id
    from zil.invoice_events e join zil.invoices i on i.id = e.invoice_id where e.kind = 'payment' and e.undone_at is null and e.ref ~ '^(etransfer|bank):' and e.at >= p_since::timestamp at time zone 'America/Toronto'$n$);
select pg_temp.patch_fn('app._bank_record(text, bigint, date, text, uuid)'::regprocedure, $o$  select * into o from zil.orders where id = split_part(p_item, ':', 2)::uuid;$o$, $n$  if p_item like 'invoice:%' then
    declare i zil.invoices; begin
      select * into i from zil.invoices where id = split_part(p_item, ':', 2)::uuid for update;
      if i.id is null or i.status <> 'sent' then raise exception 'That invoice is not open.' using errcode = 'P0001'; end if;
      i := app.invoice_event(i, 'payment', p_amount_cents, v_key, null, p_staff);
      perform app.invoice_todos(i);
      insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'invoice.payment', i.id::text, jsonb_build_object('number', i.number, 'amount_cents', p_amount_cents, 'reference', p_bank_reference, 'from', 'bank email', 'sent', p_day));
      perform app.live_bump(array['money', 'todos']);
      return (select 'invoice:' || e.id from zil.invoice_events e where e.ref = v_key);
    end;
  end if;
  select * into o from zil.orders where id = split_part(p_item, ':', 2)::uuid;$n$);
select pg_temp.patch_fn('app._bank_words(text, timestamptz, timestamptz)'::regprocedure, $o$where o.id = split_part(p_item, ':', 2)::uuid)$o$, $n$where o.id = split_part(p_item, ':', 2)::uuid
    union all select lower(i.email), app.e164(c.phone) from zil.invoices i left join zil.customers c on c.id = i.customer_id where i.id = split_part(p_item, ':', 2)::uuid)$n$);

-- ---- the books and the month's statement -------------------------------------------------------------------------------------------------------
select pg_temp.patch_fn('app.ledger_sweep(integer)'::regprocedure, $o$    union all select 'xpay:' || x.id, 22,$o$, $n$    union all select 'inv:' || e.id, 30, e.id::text from zil.invoice_events e where e.book <> '[]'::jsonb and not exists (select 1 from j where source_key = 'inv:' || e.id)
    union all select 'xpay:' || x.id, 22,$n$);
select pg_temp.patch_fn('app.ledger_sweep(integer)'::regprocedure, $o$        when 22, 23 then$o$, $n$        when 30 then
          perform app.ledger_post(r.k, case e.kind when 'payment' then 'payment' when 'mistake' then 'reversal' else 'refund' end, app.ledger_day(e.at), i.number,
            case e.kind when 'payment' then 'Payment on invoice ' when 'refund' then 'Money given back on invoice ' when 'credit' then 'Credit on invoice ' else 'Payment that never arrived, invoice ' end || i.number, e.book)
            from zil.invoice_events e join zil.invoices i on i.id = e.invoice_id where e.id = r.i::uuid;
        when 22, 23 then$n$);
select pg_temp.patch_fn('app.statement_lines(date)'::regprocedure, $o$    union all select jsonb_build_object('gl', '4020', 'label', 'Pro plans of print shops'$o$, $n$    union all select jsonb_build_object('gl', '4030', 'label', 'Paid on invoices without an order', 'side', 'in', 'cents', sum(case when v.kind = 'payment' then v.amount_cents else -v.amount_cents end), 'count', count(*) filter (where v.kind = 'payment')) from zil.invoice_events v, w where v.kind in ('payment', 'mistake') and v.at <@ w.r having count(*) > 0
    union all select jsonb_build_object('gl', '2200', 'label', 'Sales tax inside the invoice payments', 'side', 'tax', 'cents', -sum((l ->> 'cents')::bigint), 'count', count(distinct v.id)) from zil.invoice_events v cross join lateral jsonb_array_elements(v.book) l, w where l ->> 'a' in ('2200', '2210') and v.at <@ w.r having count(*) > 0
    union all select jsonb_build_object('gl', '2400', 'label', 'Invoice money given back', 'side', 'out', 'cents', sum(v.amount_cents), 'count', count(*)) from zil.invoice_events v, w where v.kind = 'refund' and v.at <@ w.r having count(*) > 0
    union all select jsonb_build_object('gl', '4020', 'label', 'Pro plans of print shops'$n$);
-- the totals the hub reads
select pg_temp.patch_fn('app.internal_money_summary(date, date)'::regprocedure, $o$between p_from and p_to) q $o$, $n$between p_from and p_to) q,
       (select coalesce(sum(case e.kind when 'payment' then e.amount_cents when 'mistake' then -e.amount_cents end), 0)::bigint as gross, coalesce(sum(e.amount_cents) filter (where e.kind = 'refund'), 0)::bigint as refunds
        from zil.invoice_events e where (e.at at time zone 'America/Toronto')::date between p_from and p_to) v $n$);
select pg_temp.patch_fn('app.internal_money_summary(date, date)'::regprocedure, $o$'gross_cents', s.gross + q.gross, 'refunds_cents', s.refunds + q.refunds, 'fees_cents', 0, 'net_cents', s.gross + q.gross - s.refunds - q.refunds,$o$, $n$'gross_cents', s.gross + q.gross + v.gross, 'refunds_cents', s.refunds + q.refunds + v.refunds, 'fees_cents', 0, 'net_cents', s.gross + q.gross + v.gross - s.refunds - q.refunds - v.refunds,$n$);
select pg_temp.patch_fn('app.internal_money_summary(date, date)'::regprocedure, $o$'etransfer', s.other - s.gift)$o$, $n$'etransfer', s.other - s.gift + v.gross)$n$);

-- the same by day: it read the orders alone, so the days did not add up to the sum
create or replace function app.internal_money_days(p_from date, p_to date) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('day', to_char(d.day, 'YYYY-MM-DD'), 'currency', 'CAD', 'gross_cents', d.gross, 'refunds_cents', d.refunds, 'fees_cents', 0,
      'net_cents', d.gross - d.refunds, 'payouts_cents', 0, 'outstanding_cents', 0, 'orders_count', d.n, 'average_order_cents', case when d.n > 0 then d.orders / d.n else 0 end,
      'by_method', jsonb_build_object('card', d.gross - d.other, 'etransfer', d.other - d.gift) || case when d.gift <> 0 then jsonb_build_object('gift_card', d.gift) else '{}'::jsonb end) order by d.day), '[]'::jsonb)
  from (select (p.at at time zone 'America/Toronto')::date as day, coalesce(sum(p.cents) filter (where p.kind = 'payment'), 0)::bigint as gross, coalesce(sum(p.cents) filter (where p.kind = 'payment' and p.method <> 'card'), 0)::bigint as other,
               coalesce(sum(p.cents) filter (where p.kind = 'payment' and p.method = 'gift_card'), 0)::bigint as gift, coalesce(sum(p.cents) filter (where p.kind = 'payment' and p.n <> 0), 0)::bigint as orders, coalesce(sum(p.cents) filter (where p.kind = 'refund'), 0)::bigint as refunds, greatest(coalesce(sum(p.n) filter (where p.kind = 'payment'), 0), 0)::bigint as n
        from (select z.at, case z.kind when 'refund' then 'refund' else 'payment' end as kind, z.amount_cents as cents, z.method, 1 as n from zil.payments z
          union all select z.back_at, 'payment', -z.amount_cents, z.method, -1 from zil.payments z where z.kind = 'taken_back'
          union all select x.created_at, case x.kind when 'refund' then 'refund' else 'payment' end, case x.kind when 'refund' then x.amount_cents else x.captured_cents end, 'card', 0 from app.payment x where x.reference like 'PLAN-%' and x.status = 'succeeded' and x.kind in ('charge', 'refund')
          union all select e.at, case e.kind when 'refund' then 'refund' else 'payment' end, case e.kind when 'mistake' then -e.amount_cents else e.amount_cents end, 'etransfer', 0 from zil.invoice_events e where e.kind <> 'credit') p
        where (p.at at time zone 'America/Toronto')::date between p_from and p_to group by 1) d $$;
-- the company model: sales by invoice are what was earned, so money above an invoice and money given back are taken off here
select pg_temp.patch_fn('app.finance_model_actuals()'::regprocedure, $o$jsonb_array_elements(app.statement_lines(ms.m) -> 'lines') x group by 1) q)$o$, $n$(select x from jsonb_array_elements(app.statement_lines(ms.m) -> 'lines') x
          union all select jsonb_build_object('gl', '4030', 'cents', sum(coalesce((select sum((l ->> 'cents')::bigint) from jsonb_array_elements(e.book) l where l ->> 'a' = '2400'), 0) - case when e.kind = 'refund' then e.amount_cents else 0 end))
            from zil.invoice_events e where e.at >= ms.m::timestamp at time zone 'America/Toronto' and e.at < (ms.m + interval '1 month')::timestamp at time zone 'America/Toronto' having count(*) > 0) x group by 1) q)$n$);

-- ---- where a customer shows --------------------------------------------------------------------------------------------------------------------
select pg_temp.patch_fn('app.customer_page(uuid)'::regprocedure, $o$    'quotes', (select$o$, $n$    'invoices', app.invoices_of(c.id, true),
    'quotes', (select$n$);
select pg_temp.patch_fn('app.customer_remove_waits(uuid)'::regprocedure, $o$    union all select 4,$o$, $n$    union all select 3, 'Invoice ' || i.number || case when app.invoice_balance(i) > 0 then ' is not paid' else ' has money to give back' end from zil.invoices i where (i.customer_id = p_customer or lower(i.email) in (select lower(c.email) from zil.customers c where c.id = p_customer union all select e.email from zil.customer_emails e where e.customer_id = p_customer)) and app.invoice_balance(i) <> 0
    union all select 4,$n$);

-- a person whose data is removed: a draft is gone, one that never got money is blank, one with money keeps what a tax invoice must say. Every link ends.
select pg_temp.patch_fn('app.customer_remove(jsonb, uuid)'::regprocedure, $o$  -- the private order link in old emails shows the address: it ends$o$, $n$  delete from zil.invoices where status = 'draft' and (customer_id = c.id or lower(email) = any (v_mails));
  update zil.invoices set name = 'Account removed', company = null, address = null, po = null, note = null, void_reason = case when void_reason is not null then 'Account removed' end,
    lines = (select coalesce(jsonb_agg(l || '{"what": "Removed"}' order by n), '[]'::jsonb) from jsonb_array_elements(lines) with ordinality z(l, n))
    where (customer_id = c.id or lower(email) = any (v_mails)) and not exists (select 1 from zil.invoice_events e where e.invoice_id = invoices.id and e.kind = 'payment' and e.undone_at is null);
  update zil.invoices set token = encode(public.gen_random_bytes(24), 'hex'), email = v_gone where customer_id = c.id or lower(email) = any (v_mails);
  -- the private order link in old emails shows the address: it ends$n$);
-- two accounts of one person: their invoices go along, and a new sign-in email gets the next reminder
select pg_temp.patch_fn('app.customer_merge_what(zil.customers)'::regprocedure, $o$(select app.count_of(count(*), 'quote')$o$, $n$(select app.count_of(count(*), 'invoice') from zil.invoices where customer_id = g.id or lower(email) = g.email), (select app.count_of(count(*), 'quote')$n$);
select pg_temp.patch_fn('app.customer_merge_do(uuid, text, uuid)'::regprocedure, $o$  update zil.order_claims set customer_id = k.id where customer_id = g.id;$o$, $n$  update zil.invoices set customer_id = k.id where customer_id = g.id or lower(email) = g.email;
  update zil.order_claims set customer_id = k.id where customer_id = g.id;$n$);
select pg_temp.patch_fn('app.customer_mail_move(text, text, uuid)'::regprocedure, $o$  delete from zil.sign_in_tokens where email = p_from;$o$, $n$  update zil.invoices set email = p_to where lower(email) = p_from;
  delete from zil.sign_in_tokens where email = p_from;$n$);

select pg_temp.patch_fn('app.notify_class(text)'::regprocedure, $o$t like 'customer_etransfer\_%'$o$, $n$t like 'customer_etransfer\_%' or t like 'customer_invoice%'$n$);

-- A customer with an account also finds them in their updates and, when their phone allows it, as an alert
insert into zil.notice_kind (template, urgent, topic, title, body, link) values
  ('customer_invoice', false, 'orders', 'Invoice {number}', '{total}, to pay by {due}.', '/invoice/{token}'),
  ('customer_invoice_reminder', false, 'orders', '{left} is still to pay', 'Invoice {number}, to pay by {due}.', '/invoice/{token}'),
  ('customer_invoice_payment', false, 'orders', 'Payment received', 'Your payment of {amount} for invoice {number} arrived.', '/invoice/{token}'),
  ('customer_invoice_changed', false, 'orders', 'Invoice {number} changed', 'Open it to see what changed and why.', '/invoice/{token}');

select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $old$    when 'staff_do:order_charge' then$old$, $new$    when 'staff_read:invoice' then return app.invoice_one((p ->> 'id')::uuid, p_staff);
    when 'staff_read:invoice_start' then return app.invoice_start(p, p_staff);
    when 'staff_read:invoices_owing' then return app.invoices_owing(p_staff);
    when 'staff_do:invoice_save' then return app.invoice_save(p, p_staff);
    when 'staff_do:invoice_act' then return app.invoice_act(p, p_staff);
    when 'staff_do:order_charge' then$new$);

do $$ declare f record; s regprocedure; begin
  for f in select p.oid::regprocedure as s from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app' and (p.proname like 'invoice\_%' or p.proname in ('invoices_of', 'account_invoices', 'invoices_remind', 'invoices_maybe_paid', 'invoices_owing')) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.s);
  end loop;
  foreach s in array array['app.invoice_public(text)', 'app.account_invoices(uuid)', 'app.invoices_remind()']::regprocedure[] loop execute format('grant execute on function %s to service_role', s); end loop;
end $$;

update app.schema_marker set version = 250, applied_at = now();
