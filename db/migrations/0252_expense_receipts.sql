-- Expenses get their receipt, who paid, and the bills that come back.
-- Until now an expense was a line of text: the receipt stayed in a mailbox, what a staff person paid out of their own pocket was not written down
-- as owed to them, and a monthly bill was forgotten until the books were closed.
--   receipt       one file an expense (PDF, PNG or JPEG), kept with the other private files and opened by Finance and Admin only.
--   who paid      the company, or a staff person. What a person paid is owed to them (the new account 2100) until Finance records that it was
--                 paid back. Nothing is sent from here.
--   bills that come back (zil.expense_repeats): each month or year, with the day. One press adds the expense, one skips it once.
--   one To do a month for Finance with what is missing of the month before: bills not added and receipts not there. It closes by itself.
-- Tests: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzz_expenses.sql.

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;


insert into zil.gl_accounts (code, name, type, note) values ('2100', 'Owed to staff for expenses', 'liability', 'What a staff person paid out of their own pocket, per person, until it is paid back');
-- wages and bank fees have a pay slip or a bank statement, not a receipt
alter table zil.expense_categories add column receipt boolean not null default true;
-- locks-ok: the list of expense categories has about a dozen rows
update zil.expense_categories set receipt = false where slug in ('wages', 'bank');

create table zil.expense_repays (
  id           uuid primary key default gen_random_uuid(),
  staff_id     uuid not null references app.staff (id),
  amount_cents bigint not null check (amount_cents > 0),
  ref          text not null unique check (length(ref) between 3 and 120),
  paid_by      uuid references app.staff (id) on delete set null,
  at           timestamptz not null default clock_timestamp(),
  undone_at    timestamptz
);
create index expense_repays_staff on zil.expense_repays (staff_id);
create index expense_repays_paid_by on zil.expense_repays (paid_by);
create index expense_repays_money_key on zil.expense_repays (app.money_key(ref));
-- one transfer out of the bank counts once: paid back to staff, or given back to a customer
select pg_temp.patch_fn('app.money_ref_uses(text)'::regprocedure, $o$  -- a person types these without a kind$o$, $n$  union all select 'expense_repays', b.ref, null, 'the pay back to ' || f.name from zil.expense_repays b join app.staff f on f.id = b.staff_id where app.money_key(b.ref) = p_key
  -- a person types these without a kind$n$);
create trigger money_ref_once before insert on zil.expense_repays for each row execute function app.money_ref_once('ref');
create table zil.expense_repeats (
  id           uuid primary key default gen_random_uuid(),
  vendor       text not null check (length(vendor) between 2 and 120),
  category     text not null references zil.expense_categories (slug),
  amount_cents bigint not null check (amount_cents between 1 and 100000000),
  tax_cents    bigint not null default 0 check (tax_cents >= 0 and tax_cents < amount_cents),
  every        text not null default 'month' check (every in ('month', 'year')),
  day          integer not null check (day between 1 and 31),
  next_on      date not null,
  note         text check (length(note) <= 300),
  active       boolean not null default true,
  created_by   uuid references app.staff (id) on delete set null,
  created_at   timestamptz not null default now()
);
create index expense_repeats_category on zil.expense_repeats (category);
create index expense_repeats_created_by on zil.expense_repeats (created_by);
create index expense_repeats_next on zil.expense_repeats (next_on) where active;
alter table zil.expenses
  add column paid_by uuid references app.staff (id),
  add column repay_id uuid references zil.expense_repays (id),
  add column repeat_id uuid references zil.expense_repeats (id) on delete set null,
  add column no_receipt boolean not null default false,
  add column receipt_key text unique check (receipt_key ~ '^receipts/[0-9]{4}/[0-9]{2}/[0-9a-f-]{36}[.](pdf|png|jpg)$'),
  add column receipt_type text check (receipt_type in ('application/pdf', 'image/png', 'image/jpeg')),
  add constraint expenses_repaid check (repay_id is null or paid_by is not null),
  add constraint expenses_receipt check ((receipt_key is null) = (receipt_type is null));
create index expenses_paid_by on zil.expenses (paid_by) where paid_by is not null;
create index expenses_repay on zil.expenses (repay_id) where repay_id is not null;
create index expenses_repeat on zil.expenses (repeat_id) where repeat_id is not null;
alter table zil.expense_repays enable row level security;
alter table zil.expense_repeats enable row level security;
revoke all on zil.expense_repays, zil.expense_repeats from public, anon, authenticated, service_role;

-- ---- who paid ----------------------------------------------------------------------------------------------------------------------------------
select pg_temp.patch_fn('app.expense_add(jsonb)'::regprocedure, $o$  insert into zil.expenses (spent_on, category, amount_cents, vendor, note, created_by)
  values (v_on, p ->> 'category', v_cents, left(btrim(p ->> 'vendor'), 120), left(nullif(btrim(p ->> 'note'), ''), 300), nullif(current_setting('app.staff_id', true), '')::uuid)$o$,
$n$  if coalesce(p ->> 'paid_by', '') <> '' and not exists (select 1 from app.staff where id::text = p ->> 'paid_by') then raise exception 'Choose who paid.' using errcode = '22023'; end if;
  insert into zil.expenses (spent_on, category, amount_cents, vendor, note, created_by, paid_by)
  values (v_on, p ->> 'category', v_cents, left(btrim(p ->> 'vendor'), 120), left(nullif(btrim(p ->> 'note'), ''), 300), nullif(current_setting('app.staff_id', true), '')::uuid, nullif(p ->> 'paid_by', '')::uuid)$n$);
select pg_temp.patch_fn('app.expense_remove(jsonb)'::regprocedure, $o$where id = (p ->> 'id')::uuid;$o$, $n$where id = (p ->> 'id')::uuid for update;$n$);
select pg_temp.patch_fn('app.expense_remove(jsonb)'::regprocedure, $o$  perform app.ledger_post('exp_rm:'$o$, $n$  if e.repay_id is not null then raise exception 'This was paid back already. Take the pay back off first.' using errcode = '22023'; end if;
  perform app.ledger_post('exp_rm:'$n$);
select pg_temp.patch_fn('app.expense_remove(jsonb)'::regprocedure, $o$jsonb_build_object('a', l.account_code, 'cents',$o$, $n$jsonb_build_object('a', l.account_code, 'party', l.party_id, 'cents',$n$);
select pg_temp.patch_fn('app.ledger_sweep(integer)'::regprocedure, $o$jsonb_build_object('a', '1010', 'cents', -xe.amount_cents)));$o$, $n$jsonb_build_object('a', case when xe.paid_by is null then '1010' else '2100' end, 'party', xe.paid_by, 'cents', -xe.amount_cents)));$n$);
select pg_temp.patch_fn('app.ledger_sweep(integer)'::regprocedure, $o$    union all select 'xpay:' || x.id, 22,$o$, $n$    union all select 'exprep:' || b.id, 28, b.id::text from zil.expense_repays b where not exists (select 1 from j where source_key = 'exprep:' || b.id)
    union all select 'exprep_undo:' || b.id, 29, b.id::text from zil.expense_repays b where b.undone_at is not null and not exists (select 1 from j where source_key = 'exprep_undo:' || b.id)
    union all select 'xpay:' || x.id, 22,$n$);
select pg_temp.patch_fn('app.ledger_sweep(integer)'::regprocedure, $o$        when 22, 23 then$o$, $n$        when 28, 29 then
          perform app.ledger_post(r.k, case when r.o = 28 then 'expense' else 'reversal' end, app.ledger_day(case when r.o = 28 then b.at else b.undone_at end), null, case when r.o = 28 then 'Paid back to staff: ' else 'Pay back that was not sent: ' end || f.name,
            jsonb_build_array(jsonb_build_object('a', '2100', 'party', b.staff_id, 'cents', case when r.o = 28 then 1 else -1 end * b.amount_cents), jsonb_build_object('a', '1010', 'cents', case when r.o = 28 then -1 else 1 end * b.amount_cents)))
            from zil.expense_repays b join app.staff f on f.id = b.staff_id where b.id = r.i::uuid;
        when 22, 23 then$n$);

-- Accounting lists who is owed, staff too
select pg_temp.patch_fn('app.ledger_report(jsonb)'::regprocedure, $o$('2000', '2300', '2510')$o$, $n$('2000', '2100', '2300', '2510')$n$);
select pg_temp.patch_fn('app.ledger_party(text, uuid)'::regprocedure, $o$    when p_code = '2300' then$o$, $n$    when p_code = '2100' then (select name from app.staff where id = p_party)
    when p_code = '2300' then$n$);

-- Pays back everything a person is owed, in one transfer. Recorded after it was sent from the bank: nothing moves from here.
create function app.expense_repay(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_who uuid; v_ref text := btrim(coalesce(p ->> 'reference', '')); v_key text; v_sum bigint; v_amt text := app.amount_text(p ->> 'amount'); v_id uuid; b zil.expense_repays; v_name text; v_used text;
begin
  if not app.money_role_ok() then raise exception 'This is for Finance and Admin.' using errcode = '42501'; end if;
  if p ->> 'do' = 'undo' then
    if coalesce(p ->> 'id', '') !~ '^[0-9a-f-]{36}$' then raise exception 'That pay back was not found.' using errcode = '22023'; end if;
    select * into b from zil.expense_repays where id = (p ->> 'id')::uuid for update;
    if b.id is null or b.undone_at is not null then raise exception 'That pay back is off already.' using errcode = '22023'; end if;
    update zil.expenses set repay_id = null where repay_id = b.id;
    update zil.expense_repays set undone_at = now(), ref = ref || ':undone:' || id where id = b.id;
    insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'expense.repay_undo', b.id::text, jsonb_build_object('amount_cents', b.amount_cents, 'staff', b.staff_id));
    return jsonb_build_object('ok', true, 'message', app.money(b.amount_cents) || ' is owed again.');
  end if;
  select id, name into v_who, v_name from app.staff where id::text = p ->> 'staff' for update;
  if v_who is null then raise exception 'Choose who is paid back.' using errcode = '22023'; end if;
  if length(v_ref) not between 3 and 60 or v_ref !~ '[A-Za-z0-9]' then raise exception 'Write the e-Transfer reference (3 to 60 characters).' using errcode = '22023'; end if;
  v_key := 'etransfer_out:' || upper(regexp_replace(v_ref, '[\s#]+', '', 'g'));
  select u.words into v_used from app.money_ref_uses(app.money_key(v_key)) u limit 1;
  if v_used is not null then raise exception 'That e-Transfer is already recorded on %.', v_used using errcode = '22023'; end if;
  perform 1 from zil.expenses where paid_by = v_who and repay_id is null for update;
  select coalesce(sum(amount_cents), 0) into v_sum from zil.expenses where paid_by = v_who and repay_id is null;
  if v_sum = 0 then raise exception 'Nothing is owed to % now.', v_name using errcode = '22023'; end if;
  -- the amount on the button is the amount that was sent: an expense added since is not swept in with it
  if v_amt !~ '^[0-9]{1,7}([.][0-9]{1,2})?$' or round(v_amt::numeric * 100) <> v_sum then raise exception '% is owed to % now. Send that amount, then record it.', app.money(v_sum), v_name using errcode = '22023'; end if;
  if coalesce(p ->> 'sent', '') <> 'on' then raise exception 'Send it from the bank first. Then tick that it left the bank account.' using errcode = '22023'; end if;
  insert into zil.expense_repays (staff_id, amount_cents, ref, paid_by) values (v_who, v_sum, v_key, p_staff) returning id into v_id;
  update zil.expenses set repay_id = v_id where paid_by = v_who and repay_id is null;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'expense.repay', v_id::text, jsonb_build_object('amount_cents', v_sum, 'staff', v_who, 'reference', v_key));
  return jsonb_build_object('ok', true, 'message', 'Recorded. ' || app.money(v_sum) || ' went back to ' || v_name || '.');
end $$;

-- ---- the receipt -------------------------------------------------------------------------------------------------------------------------------
-- The server stored the file and read its type from the bytes. The old file's key goes back, so the server can take that file away.
create function app.expense_receipt_set(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare e zil.expenses;
begin
  if not app.money_role_ok() then raise exception 'This is for Finance and Admin.' using errcode = '42501'; end if;
  if coalesce(p ->> 'id', '') !~ '^[0-9a-f-]{36}$' then raise exception 'That expense was not found.' using errcode = '22023'; end if;
  select * into e from zil.expenses where id = (p ->> 'id')::uuid for update;
  if e.id is null then raise exception 'That expense was not found.' using errcode = '22023'; end if;
  if p ->> 'do' = 'none' then
    if e.receipt_key is not null then raise exception 'This expense has its receipt.' using errcode = '22023'; end if;
    update zil.expenses set no_receipt = not no_receipt where id = e.id;
  else
    update zil.expenses set receipt_key = p ->> 'key', receipt_type = p ->> 'content_type', no_receipt = false where id = e.id;
  end if;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'expense.receipt', e.id::text, jsonb_build_object('replaced', e.receipt_key is not null, 'none', p ->> 'do' = 'none'));
  perform app.expenses_missing_todo();
  return jsonb_build_object('ok', true, 'old', e.receipt_key);
end $$;
create function app.expense_receipt(p jsonb) returns jsonb language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
begin
  if not app.money_role_ok() then raise exception 'This is for Finance and Admin.' using errcode = '42501'; end if;
  return (select jsonb_build_object('storage_key', receipt_key, 'content_type', receipt_type, 'filename', 'receipt-' || spent_on || '-' || trim(both '-' from left(regexp_replace(lower(vendor), '[^a-z0-9]+', '-', 'g'), 40)) || '.' || split_part(receipt_key, '.', 2))
    from zil.expenses where id::text = p ->> 'id' and receipt_key is not null);
end $$;

-- ---- the bills that come back ------------------------------------------------------------------------------------------------------------------
-- the same day a month or a year later; the 31st is the last day of a shorter month, and the 31st again after it
create function app.expense_repeat_next(r zil.expense_repeats) returns date language sql immutable set search_path = pg_catalog, pg_temp as $$
  select m + least(r.day, extract(day from m + interval '1 month - 1 day')::integer) - 1 from (select (date_trunc('month', r.next_on::timestamp) + case r.every when 'year' then interval '1 year' else interval '1 month' end)::date as m) x $$;

create function app.expense_repeat_act(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare r zil.expense_repeats; v_do text := coalesce(p ->> 'do', ''); v_amt text := app.amount_text(p ->> 'amount'); v_tax text := app.amount_text(p ->> 'tax'); v_on text := coalesce(btrim(p ->> 'next_on'), ''); v_msg text; x jsonb; v_cents bigint; v_late boolean;
begin
  if not app.money_role_ok() then raise exception 'This is for Finance and Admin.' using errcode = '42501'; end if;
  if v_do not in ('new', 'add', 'skip', 'stop', 'start') then raise exception 'That action is not available.' using errcode = '22023'; end if;
  if v_amt <> '' and (v_amt !~ '^[0-9]{1,7}([.][0-9]{1,2})?$' or v_amt::numeric <= 0) or v_do = 'new' and v_amt = '' then raise exception 'Give the amount in dollars, like 49.95.' using errcode = '22023'; end if;
  if v_do = 'new' then
    v_cents := round(v_amt::numeric * 100);
    if length(btrim(coalesce(p ->> 'vendor', ''))) < 2 then raise exception 'Write who is paid.' using errcode = '22023'; end if;
    if not exists (select 1 from zil.expense_categories where slug = p ->> 'category') then raise exception 'Choose a category.' using errcode = '22023'; end if;
    if v_tax <> '' and (v_tax !~ '^[0-9]{1,7}([.][0-9]{1,2})?$' or round(v_tax::numeric * 100) >= v_cents) then raise exception 'Give the GST/HST inside the amount in dollars, less than the amount.' using errcode = '22023'; end if;
    if v_on !~ '^\d{4}-\d{2}-\d{2}$' or v_on::date < app.today() - 62 or v_on::date > app.today() + 366 then raise exception 'Choose the next day it is paid.' using errcode = '22023'; end if;
    if exists (select 1 from zil.expense_repeats where active and lower(vendor) = lower(btrim(p ->> 'vendor')) and amount_cents = v_cents and next_on = v_on::date) then return jsonb_build_object('ok', true, 'message', 'That bill is on the list already.'); end if;
    insert into zil.expense_repeats (vendor, category, amount_cents, tax_cents, every, day, next_on, note, created_by)
    values (left(btrim(p ->> 'vendor'), 120), p ->> 'category', v_cents, coalesce(round(nullif(v_tax, '')::numeric * 100), 0), case when p ->> 'every' = 'year' then 'year' else 'month' end, extract(day from v_on::date), v_on::date, left(nullif(btrim(p ->> 'note'), ''), 300), p_staff) returning * into r;
    v_msg := 'On the list. Each ' || r.every || ' one press adds it.';
  else
    if coalesce(p ->> 'id', '') !~ '^[0-9a-f-]{36}$' then raise exception 'That bill was not found.' using errcode = '22023'; end if;
    select * into r from zil.expense_repeats where id = (p ->> 'id')::uuid for update;
    if r.id is null then raise exception 'That bill was not found.' using errcode = '22023'; end if;
    if v_do in ('add', 'skip') then
      -- a second press of the button of the same month
      if v_on <> r.next_on::text then return jsonb_build_object('ok', true, 'message', 'That one is done. The next is ' || to_char(r.next_on, 'FMMonth FMDD, YYYY') || '.'); end if;
      if not r.active then raise exception 'This bill is stopped.' using errcode = '22023'; end if;
    end if;
    if v_do = 'add' then
      if r.next_on > app.today() then raise exception 'It is paid on %. Add it then.', to_char(r.next_on, 'FMMonth FMDD') using errcode = '22023'; end if;
      v_cents := coalesce(round(nullif(v_amt, '')::numeric * 100)::bigint, r.amount_cents);
      if v_tax = '' then v_tax := round(r.tax_cents::numeric * v_cents / r.amount_cents / 100, 2)::text; end if;
      -- a month that is final takes nothing more: it goes in today, and says which month it was for
      v_late := exists (select 1 from zil.company_statements s where s.month = date_trunc('month', r.next_on)::date and s.status = 'final');
      x := app.expense_add(jsonb_build_object('spent_on', case when v_late then app.today() else r.next_on end, 'category', r.category, 'vendor', r.vendor, 'note', case when v_late then concat_ws('. ', 'Bill of ' || to_char(r.next_on, 'FMMonth YYYY'), r.note) else r.note end, 'amount', round(v_cents / 100.0, 2)::text, 'tax', case when v_tax::numeric > 0 then v_tax end));
      update zil.expenses set repeat_id = r.id where id = (x ->> 'id')::uuid;
      v_msg := case when v_late then to_char(r.next_on, 'FMMonth') || ' is final, so it is added with today''s date and a note' else 'Added to ' || to_char(r.next_on, 'FMMonth') end || '. Add its receipt in the list.';
    end if;
    if v_do in ('add', 'skip') then update zil.expense_repeats set next_on = app.expense_repeat_next(r) where id = r.id returning * into r; v_msg := coalesce(v_msg, 'Skipped. The next is ' || to_char(r.next_on, 'FMMonth FMDD, YYYY') || '.');
    else
      update zil.expense_repeats set active = (v_do = 'start') where id = r.id;
      -- one that starts again does not ask for the months it was stopped
      if v_do = 'start' then while r.next_on < date_trunc('month', app.today())::date loop r.next_on := app.expense_repeat_next(r); end loop; update zil.expense_repeats set next_on = r.next_on where id = r.id; end if;
      v_msg := case when v_do = 'start' then 'It is on again.' else 'Stopped. What was added stays.' end;
    end if;
  end if;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'expense_repeat.' || v_do, r.id::text, jsonb_strip_nulls(jsonb_build_object('amount_cents', v_cents, 'next_on', r.next_on)));
  perform app.expenses_missing_todo();
  return jsonb_build_object('ok', true, 'message', v_msg) || case when x is not null then jsonb_build_object('id', x ->> 'id') else '{}'::jsonb end;
end $$;

-- What is missing of the month before: bills of then that were not added, and expenses without their receipt.
create function app.expenses_missing(p_month date) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('repeats', (select count(*) from zil.expense_repeats r where r.active and r.next_on < (p_month + interval '1 month')::date),
    'receipts', (select count(*) from zil.expenses e join zil.expense_categories g on g.slug = e.category where e.spent_on >= p_month and e.spent_on < (p_month + interval '1 month')::date and g.receipt and not e.no_receipt and e.receipt_key is null)) $$;
-- one To do a month, from the day the statement is drafted. It is asked once; its words follow what is left, and it closes by itself.
create function app.expenses_missing_todo() returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_month date := (date_trunc('month', app.today()) - interval '1 month')::date; v_day integer := least(greatest(coalesce((app.setting('money') ->> 'statement_day')::integer, 1), 1), 28); m jsonb := app.expenses_missing(v_month); b integer := (m ->> 'repeats')::integer; c integer := (m ->> 'receipts')::integer; v_title text;
begin
  -- an older month's question ends with the next one
  update app.todo set done_at = now() where source like 'expenses_missing:%' and done_at is null and (source <> 'expenses_missing:' || v_month or b + c = 0);
  if b + c = 0 or extract(day from app.today()) < v_day then return m; end if;
  v_title := 'Expenses of ' || to_char(v_month, 'FMMonth') || ': ' || concat_ws(' and ', case when b > 0 then b || case b when 1 then ' bill' else ' bills' end || ' to add' end, case when c > 0 then c || case c when 1 then ' receipt is missing' else ' receipts are missing' end end);
  update app.todo set title = v_title where source = 'expenses_missing:' || v_month and done_at is null;
  if not found and not exists (select 1 from app.todo where source = 'expenses_missing:' || v_month) then
    insert into app.todo (title, priority, source, kind, role, detail, url, due)
    values (v_title, 2, 'expenses_missing:' || v_month, 'money', 'finance', 'Add the bills that came and the receipts, or mark an expense that has none. It closes by itself when nothing is missing.', '/staff/money?month=' || v_month || '#expenses', app.today() + 5);
  end if;
  return m;
end $$;

-- ---- the Money page ------------------------------------------------------------------------------------------------------------------------------
select pg_temp.patch_fn('app.money_view(jsonb)'::regprocedure, $o$'vendor', e.vendor, 'note', e.note)$o$, $n$'vendor', e.vendor, 'note', e.note, 'tax_cents', e.tax_cents, 'receipt', e.receipt_key is not null, 'no_receipt', e.no_receipt, 'receipt_due', g.receipt and not e.no_receipt and e.receipt_key is null,
                     'paid_by', (select f.name from app.staff f where f.id = e.paid_by), 'repaid_on', (select (b.at at time zone 'America/Toronto')::date from zil.expense_repays b where b.id = e.repay_id))$n$);
select pg_temp.patch_fn('app.money_view(jsonb)'::regprocedure, $o$    'categories', (select$o$, $n$    'missing', app.expenses_missing(v_month), 'today', app.today(),
    'repeats', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'vendor', r.vendor, 'category', g.label, 'amount_cents', r.amount_cents, 'every', r.every, 'next_on', r.next_on, 'due', r.active and r.next_on <= app.today(), 'active', r.active, 'note', r.note) order by r.active desc, r.next_on, r.vendor), '[]'::jsonb)
                from zil.expense_repeats r join zil.expense_categories g on g.slug = r.category),
    'people', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'name', f.name) order by f.name), '[]'::jsonb) from app.staff f where f.active),
    'owed_people', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'name', f.name, 'cents', x.c, 'count', x.n, 'since', x.d) order by x.d), '[]'::jsonb) from (select paid_by, sum(amount_cents) c, count(*) n, min(spent_on) d from zil.expenses where paid_by is not null and repay_id is null group by 1) x join app.staff f on f.id = x.paid_by),
    'repays', (select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'name', f.name, 'cents', b.amount_cents, 'on', (b.at at time zone 'America/Toronto')::date, 'ref', regexp_replace(b.ref, '^[a-z_]+:', '')) order by b.at desc), '[]'::jsonb)
                from zil.expense_repays b join app.staff f on f.id = b.staff_id where b.undone_at is null and b.at >= v_month::timestamp at time zone 'America/Toronto' and b.at < (v_month + interval '1 month')::timestamp at time zone 'America/Toronto'),
    'categories', (select$n$);

select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $old$    when 'staff_do:order_charge' then$old$, $new$    when 'staff_read:expense_receipt' then return app.expense_receipt(p);
    when 'staff_do:expense_receipt_set' then return app.expense_receipt_set(p, p_staff);
    when 'staff_do:expense_repay' then return app.expense_repay(p, p_staff);
    when 'staff_do:expense_repeat_act' then return app.expense_repeat_act(p, p_staff);
    when 'staff_do:order_charge' then$new$);

do $$ declare f regprocedure; begin
  foreach f in array array['app.expense_repay(jsonb, uuid)', 'app.expense_receipt_set(jsonb, uuid)', 'app.expense_receipt(jsonb)', 'app.expense_repeat_next(zil.expense_repeats)', 'app.expense_repeat_act(jsonb, uuid)', 'app.expenses_missing(date)', 'app.expenses_missing_todo()']::regprocedure[] loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;
grant execute on function app.expenses_missing_todo() to service_role;

update app.schema_marker set version = 252, applied_at = now();
