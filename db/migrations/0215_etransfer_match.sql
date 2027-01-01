-- 0215 An e-Transfer finds its order (REQ-150; kit 0.120.6 sql/bank-receipts.sql.tmpl, REQ-136).
--   * the bank's email about an e-Transfer is paired with the order it pays: by code, then the site's AI names one and the database checks it, then a person.
--     It is recorded by itself only when an owner switched that on. It ships OFF
--   * Finance puts a typed payment right, moves it to the right order or takes it back with a reason. The row stays, no money moves
--   * an order whose payment was taken back owes again everywhere and does not go to a print shop by itself. One in production is only flagged
--   * Finance says that an e-Transfer did not work: the customer reads why and what is still to pay
-- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzz_etransfer_match.sql
-- Bank receipts (REQ-112, reference platform REQ-1354): every Interac e-Transfer notice the business receives, paired with what a
-- customer owes. Z[ -]?[0-9]{1,6} is the business's own order or booking number, as a regular expression in capitals with an
-- optional space or dash, for instance AB[ -]?[0-9]+. Apply after alerts.sql.tmpl and payments.sql.tmpl, then write the hooks.
--
-- MONEY RULE. A payment is recorded by itself only when an owner switched it on AND the email carries Interac's own signature
-- AND the money is deposited AND it has a bank reference AND exactly one open amount fits: its number in the message and no more
-- than is owed, or (no number at all) the sender's full name and exactly the amount owed or one of its parts. A number we do not
-- know never falls back to a name. A payment a person recorded already is not recorded again. Up to $1 above what is owed counts as
-- what is owed, with the number or the full name, when no amount fits exactly: what is owed is recorded, the rest is kept in extra_cents.
-- WHO DECIDES (REQ-136, reference platform REQ-1468): the code first. After 4 minutes the site's AI may NAME an order (src/payments/
-- etransfer-judge.ts); app._bank_pick checks it and records or refuses. Then a To do for Finance: the finance agent takes it like any
-- other, reads the orders it names and leaves a note. An agent never records money. A person decides last.
create table app.bank_receipt (
  id             uuid primary key default gen_random_uuid(),
  ref            text not null unique check (length(ref) between 3 and 300),
  amount_cents   bigint not null check (amount_cents between 1 and 10000000),
  sender_name    text check (length(sender_name) <= 120),
  memo           text check (length(memo) <= 400),
  bank_reference text unique check (bank_reference ~ '^[A-Z0-9]{6,40}$'),
  sent_at        timestamptz not null,
  verified       boolean not null default false,
  sender_check   text check (length(sender_check) <= 200),
  deposited      boolean not null default false,
  received_at    timestamptz not null default now(),
  status         text not null default 'new' check (status in ('new', 'recorded', 'ignored')),
  item           text,
  payment_ref    text unique,
  how            text check (how in ('by itself', 'by the site''s AI', 'by a person', 'recorded before')),
  note           text check (length(note) <= 500),
  asked_at       timestamptz,
  extra_cents    bigint not null default 0 check (extra_cents between 0 and 100),
  payer_of       text, -- the customer it was for, as app._bank_name writes it: who paid for one customer before is known
  ai_at          timestamptz, -- when the site's AI was done with it: it named one, none, or did not answer
  ai_said        text check (length(ai_said) <= 500),
  settled_by     uuid,
  settled_at     timestamptz,
  check ((status = 'recorded') = (payment_ref is not null)),
  check ((status = 'new') = (settled_at is null))
);
create index bank_receipt_new on app.bank_receipt (received_at) where status = 'new';
create index bank_receipt_sender on app.bank_receipt (lower(sender_name)) where status = 'recorded';
create table app.bank_receipt_setting (
  only_one   boolean primary key default true check (only_one),
  by_itself  boolean not null default false,
  changed_by uuid,
  changed_at timestamptz
);
insert into app.bank_receipt_setting default values;
alter table app.bank_receipt enable row level security;
alter table app.bank_receipt_setting enable row level security;
revoke all on app.bank_receipt, app.bank_receipt_setting from public, anon, authenticated;

-- ---- the business writes these again with its own tables (same signatures)
-- what can be paid now: one row for each open amount. parts: the amounts it may be paid in, when it has parts.
create function app._bank_owed() returns table (item text, number text, names text[], owed_cents bigint, parts bigint[], url text)
language sql stable set search_path = app, pg_temp as $$ select null::text, null::text, null::text[], null::bigint, null::bigint[], null::text where false $$;
-- e-Transfers and bank payments people recorded by hand since that day
create function app._bank_paid(p_since date) returns table (item text, number text, names text[], amount_cents bigint, paid_on date, bank_ref text, payment_ref text)
language sql stable set search_path = app, pg_temp as $$ select null::text, null::text, null::text[], null::bigint, null::date, null::text, null::text where false $$;
-- Record it the way a person would and answer the payment's own id. It locks the item, checks again what is owed, and raises when
-- it does not fit. The payment keeps the bank reference, and _bank_paid gives it back. p_staff is null when it is recorded by itself.
create function app._bank_record(p_item text, p_amount_cents bigint, p_day date, p_bank_reference text, p_staff uuid) returns text
language plpgsql set search_path = app, pg_temp as $$ begin raise exception 'This business does not record bank payments here yet.' using errcode = 'P0001'; end $$;
-- What was written with the customer of one item between two moments: mine is true when WE wrote it. Facts to weigh, never proof by itself.
create function app._bank_words(p_item text, p_from timestamptz, p_to timestamptz) returns table (at timestamptz, mine boolean, body text)
language sql stable set search_path = app, pg_temp as $$ select null::timestamptz, null::boolean, null::text where false $$;
create function app._bank_todo(p_ref text, p_title text, p_detail text) returns void
language sql set search_path = app, pg_temp as $$
  insert into app.todo (title, priority, source) select p_title || ' ' || p_detail, 1, 'bank_receipt:' || p_ref
   where not exists (select 1 from app.todo where source = 'bank_receipt:' || p_ref and done_at is null) $$;
create function app._bank_todo_close(p_ref text) returns void
language sql set search_path = app, pg_temp as $$ update app.todo set done_at = now() where source = 'bank_receipt:' || p_ref and done_at is null $$;

-- ---- reading a message and a name
create or replace function app._mail_numbers(p_text text) returns text[]
language sql immutable set search_path = pg_catalog, pg_temp as $$
  select coalesce(array_agg(distinct regexp_replace(m[1], '[^A-Z0-9]', '', 'g')), '{}')
    from regexp_matches(upper(left(coalesce(p_text, ''), 4000)), '(?:^|[^A-Z0-9])(Z[ -]?[0-9]{1,6})(?![A-Z0-9])', 'g') m $$;
-- the words of a name in one order, without accents or marks; null when it is not a full name
create function app._bank_name(p_name text) returns text
language sql immutable set search_path = pg_catalog, pg_temp as $$
  select case when count(*) >= 2 then string_agg(w, ' ' order by w) end
    from regexp_split_to_table(regexp_replace(translate(lower(coalesce(p_name, '')), 'àâäáãéèêëíîïóôöõúùûüçñ''.', 'aaaaaeeeeiiioooouuuucn'), '[^a-z]+', ' ', 'g'), ' ') w where w <> '' $$;

-- payments a person recorded by hand that may be this one: the same amount for the same number or person, not tied to an email
create function app._bank_hand(r app.bank_receipt) returns table (item text, number text, bank_ref text, paid_on date, payment_ref text)
language sql stable set search_path = app, pg_temp as $$
  select p.item, p.number, p.bank_ref, p.paid_on, p.payment_ref from app._bank_paid((r.sent_at at time zone 'America/Toronto')::date - 3) p
   where p.amount_cents = r.amount_cents
     and upper(regexp_replace(coalesce(p.bank_ref, ''), '[^A-Za-z0-9]', '', 'g')) is distinct from r.bank_reference
     and not exists (select 1 from app.bank_receipt b where b.payment_ref = p.payment_ref)
     and (regexp_replace(upper(p.number), '[^A-Z0-9]', '', 'g') = any (app._mail_numbers(r.memo)) or exists (select 1 from unnest(p.names) n where app._bank_name(n) = app._bank_name(r.sender_name))) $$;
create function app._bank_by_hand(r app.bank_receipt) returns int
language sql stable set search_path = app, pg_temp as $$ select count(*)::int from app._bank_hand(r) $$;

-- Written down by hand around that day or later for this customer, with no bank email of its own: it may be this money with another amount, day or
-- order. Then nothing is recorded without a person. Null when there is none.
create function app._bank_typed(r app.bank_receipt, p_number text, p_names text[]) returns text
language sql stable set search_path = app, pg_temp as $$
  select '$' || to_char(p.amount_cents / 100.0, 'FM999999990.00') || coalesce(' on ' || p.number, '') from app._bank_paid((r.sent_at at time zone 'America/Toronto')::date - 5) p
   where (p.number = p_number or exists (select 1 from unnest(p.names) a join unnest(p_names) b on app._bank_name(a) = app._bank_name(b)))
     and not exists (select 1 from app.bank_receipt x where x.payment_ref = p.payment_ref or x.bank_reference = nullif(upper(regexp_replace(coalesce(p.bank_ref, ''), '[^A-Za-z0-9]', '', 'g')), ''))
   order by abs(p.amount_cents - r.amount_cents) limit 1 $$;
-- one of these customers, when the sender's earlier e-Transfers were for that one customer and nobody else
create function app._bank_payer(r app.bank_receipt, p_names text[]) returns boolean
language sql stable set search_path = app, pg_temp as $$
  select coalesce(count(distinct x.payer_of) = 1 and bool_and(x.payer_of = any (select app._bank_name(n) from unnest(p_names) n)), false)
    from app.bank_receipt x where x.status = 'recorded' and x.verified and x.payer_of is not null and x.id <> r.id
     and app._bank_name(r.sender_name) is not null and lower(x.sender_name) = lower(r.sender_name) $$;

-- Every open amount this receipt may be for, with the signs that tie it. over: what was sent above what is owed (0: exact, or a part).
-- quoted, said and timing come from the customer's OWN words (quoted: names the amount as money within three days; said: within a day;
-- timing: they wrote at all around then, which proves nothing and is only shown).
create function app._bank_candidates(r app.bank_receipt) returns table (item text, number text, url text, names text[], owed_cents bigint, by_number boolean, name_full boolean, name_part boolean, quoted boolean, said boolean, timing boolean, fits boolean, over bigint, signs int, why text)
language sql stable set search_path = app, pg_temp as $$
  with o as (
    select x.*, coalesce(regexp_replace(upper(x.number), '[^A-Z0-9]', '', 'g') = any (app._mail_numbers(r.memo)), false) as num, exists (select 1 from unnest(x.names) n where app._bank_name(n) = app._bank_name(r.sender_name)) or r.amount_cents = x.owed_cents and app._bank_payer(r, x.names) as nf,
      exists (select 1 from unnest(x.names) n, regexp_split_to_table(regexp_replace(lower(n), '[^a-z]+', ' ', 'g'), ' ') w where length(w) >= 3 and w not in ('inc', 'ltd', 'corp', 'limited', 'company', 'group', 'services', 'the', 'and') and w = any (regexp_split_to_array(regexp_replace(lower(coalesce(r.sender_name, '')), '[^a-z]+', ' ', 'g'), ' '))) as np,
      r.amount_cents = x.owed_cents or coalesce(r.amount_cents = any (x.parts) and r.amount_cents <= x.owed_cents, false) as ex
      from app._bank_owed() x where x.owed_cents > 0),
  k as (
    select o.*, (r.amount_cents - o.owed_cents) as ov, w.quoted as q, w.said as sd, w.timing as t from o
      cross join lateral (select coalesce(bool_or(hit), false) as quoted, coalesce(bool_or(hit and z.at between r.sent_at - interval '24 hours' and r.sent_at + interval '2 hours'), false) as said, coalesce(bool_or(z.at between r.sent_at - interval '24 hours' and r.sent_at + interval '2 hours'), false) as timing
        from (select a.at, a.body ~* replace('(\$ ?AMT|(sent|send|sending|pay|paid|payment|transfer|transferred|transfered) [^0-9.]{0,30}AMT|(^|[^0-9.,])AMT ?(\$|dollars|bucks|cad))($|[^0-9.,]|[.,]($|[^0-9]))', 'AMT', regexp_replace((r.amount_cents / 100)::text, '(\d)(\d{3})$', '\1,?\2') || case when r.amount_cents % 100 = 0 then '(\.00)?' else '\.' || lpad((r.amount_cents % 100)::text, 2, '0') end) as hit
                from app._bank_words(o.item, r.sent_at - interval '72 hours', r.sent_at + interval '2 hours') a where not a.mine) z) w
     where o.num or o.nf or o.np or o.ex or w.quoted)
  select k.item, k.number, k.url, k.names, k.owed_cents, k.num, k.nf, k.np, k.q, k.sd, k.t, k.ex or k.ov between 1 and 100, greatest(k.ov, 0), k.np::int + k.q::int + k.ex::int,
    concat_ws(', ', case when k.num then 'its number is in the message' end, case when k.nf then 'the sender is known as this customer' when k.np then 'the sender shares a name with this customer' end,
      case when k.ex then 'the amount is what is owed' when k.ov between 1 and 100 then 'the amount is $' || to_char(k.ov / 100.0, 'FM0.00') || ' over what is owed' when k.ov > 0 then 'the amount is more than is owed' else 'the amount is less than is owed' end,
      case when k.q then 'the customer wrote this amount to us' when k.t then 'the customer wrote to us around that time' end) from k $$;

-- the sender is somebody else we know: the customer of another open amount that this fits
create function app._bank_someone_else(r app.bank_receipt, p_item text, p_names text[]) returns text
language sql stable set search_path = app, pg_temp as $$
  select coalesce(k.number, 'another order') from app._bank_candidates(r) k where k.item <> p_item and k.name_full and k.fits and not coalesce(k.names && p_names, false) order by k.over limit 1 $$;

-- What fits this receipt: {do: record | already | ask, item, number, url, payment_ref, why}. Changes nothing.
create function app._bank_judge(r app.bank_receipt) returns jsonb
language plpgsql stable set search_path = app, pg_temp as $$
declare v_nums text[] := app._mail_numbers(r.memo); v_day date := (r.sent_at at time zone 'America/Toronto')::date; v_n int; v record; o record; v_fit jsonb; v_who text;
begin
  -- a person recorded it before the email was read
  if r.bank_reference is not null then
    select p.* into v from app._bank_paid(v_day - 60) p where upper(regexp_replace(p.bank_ref, '[^A-Za-z0-9]', '', 'g')) = r.bank_reference limit 1;
    if found then
      if v.amount_cents = r.amount_cents and not exists (select 1 from app.bank_receipt b where b.payment_ref = v.payment_ref) then
        return jsonb_build_object('do', 'already', 'item', v.item, 'number', v.number, 'payment_ref', v.payment_ref);
      end if;
      return jsonb_build_object('do', 'ask', 'why', 'A payment with this bank reference is recorded already, and it does not match this one.');
    end if;
  end if;
  if cardinality(v_nums) > 1 then return jsonb_build_object('do', 'ask', 'why', 'The message names more than one number.'); end if;
  if cardinality(v_nums) = 1 then
    select count(*) over () as n, x.* into o from app._bank_owed() x where regexp_replace(upper(x.number), '[^A-Z0-9]', '', 'g') = v_nums[1] and x.owed_cents > 0 limit 1;
  else
    -- an exact amount wins over one that is up to $1 below what was sent
    select count(*) over () as n, k.* into o from app._bank_candidates(r) k where k.name_full and k.fits
       and (k.over = 0 or not exists (select 1 from app._bank_candidates(r) e where e.name_full and e.fits and e.over = 0)) limit 1;
  end if;
  if o.item is not null and o.n = 1 then v_fit := jsonb_build_object('item', o.item, 'number', o.number, 'url', o.url); end if;
  -- Recorded by hand, not tied to an email yet. It is this payment for certain only when it has no reference of its own, was
  -- recorded on the day it arrived or later, and nothing else is owed there. Every other likeness is a question for a person.
  v_n := app._bank_by_hand(r);
  if v_n = 1 and o.item is null then
    select p.* into v from app._bank_hand(r) p where nullif(btrim(p.bank_ref), '') is null and p.paid_on >= v_day;
    if v.payment_ref is not null then return jsonb_build_object('do', 'already', 'item', v.item, 'number', v.number, 'payment_ref', v.payment_ref); end if;
  end if;
  if v_n > 0 then
    return jsonb_build_object('do', 'ask', 'why', 'A person recorded the same amount by hand. It may be this payment.') || coalesce(v_fit, '{}');
  end if;
  if o.item is null then
    return jsonb_build_object('do', 'ask', 'why', case when cardinality(v_nums) = 1 then 'The number in the message is not waiting for a payment.' else 'No open amount fits the sender and the amount.' end);
  elsif o.n > 1 then
    return jsonb_build_object('do', 'ask', 'why', 'It fits more than one open amount.');
  elsif cardinality(v_nums) = 1 and r.amount_cents > o.owed_cents + 100 then
    return v_fit || jsonb_build_object('do', 'ask', 'why', 'It is more than what is owed.');
  elsif cardinality(v_nums) = 0 and r.memo ~ '[0-9]{3,}' then
    return v_fit || jsonb_build_object('do', 'ask', 'why', 'The message has a number we do not know.');
  end if;
  v_who := app._bank_typed(r, o.number, o.names);
  if v_who is not null then return v_fit || jsonb_build_object('do', 'ask', 'why', v_who || ' was written down by hand around that day, with no bank email of its own. It may be this payment.'); end if;
  if cardinality(v_nums) = 1 and not coalesce((select k.name_full from app._bank_candidates(r) k where k.item = o.item), false) then
    v_who := app._bank_someone_else(r, o.item, o.names);
    if v_who is not null then return v_fit || jsonb_build_object('do', 'ask', 'why', 'The sender is the customer of ' || v_who || ', which this amount fits too.'); end if;
  end if;
  return v_fit || jsonb_build_object('do', 'record');
end $$;

-- What stops it from being recorded without a person: null when nothing does. Once a person was asked, or five days after it was sent, only
-- a person records it: by then they may have written it down elsewhere, and a new order may fit old money.
create function app._bank_missing(r app.bank_receipt) returns text
language sql stable set search_path = app, pg_temp as $$
  select case when not r.verified then case when r.sender_check like 'The email is more than%' then r.sender_check else 'It is not proven that this email is from Interac.' end
    when not r.deposited then 'The e-Transfer still has to be accepted.'
    when r.bank_reference is null then case when r.sender_check like 'Its bank reference%' then r.sender_check || ' Look there first.' else 'The email has no bank reference.' end
    when not (select by_itself from app.bank_receipt_setting) then 'Recording by itself is off.'
    when r.asked_at is not null or r.sent_at < now() - interval '5 days' then 'A person decides this one.' end $$;

create function app._bank_unproven_close() returns void
language plpgsql set search_path = app, pg_temp as $$
begin
  if not exists (select 1 from app.bank_receipt where status = 'new' and not verified) then perform app._bank_todo_close('unproven'); end if;
end $$;

-- Records one receipt on one item: never more than is owed, up to $1 above it is kept beside the payment.
create function app._bank_write(r app.bank_receipt, p_item text, p_how text, p_note text, p_staff uuid) returns text
language plpgsql set search_path = app, pg_temp as $$
declare o record; v_pay text; v_extra bigint;
begin
  select x.* into o from app._bank_owed() x where x.item = p_item limit 1;
  if o.item is null then raise exception 'It is not owed any more.' using errcode = 'P0001'; end if;
  v_extra := greatest(r.amount_cents - o.owed_cents, 0);
  if v_extra > 100 then raise exception 'It is more than what is owed.' using errcode = 'P0001'; end if;
  v_pay := app._bank_record(p_item, r.amount_cents - v_extra, (r.sent_at at time zone 'America/Toronto')::date, r.bank_reference, p_staff);
  if v_pay is null then raise exception 'The payment was not recorded.' using errcode = 'P0001'; end if;
  update app.bank_receipt set status = 'recorded', item = p_item, payment_ref = v_pay, how = p_how, note = left(p_note, 500), extra_cents = v_extra, payer_of = app._bank_name(o.names[1]), settled_by = p_staff, settled_at = now() where id = r.id;
  return v_pay;
end $$;

-- Pair one receipt. One at a time in the whole business, so two emails can never both pay the same amount.
create function app._bank_pair(p_id uuid) returns text
language plpgsql set search_path = app, pg_temp as $$
declare r app.bank_receipt; j jsonb; v_pay text;
begin
  perform pg_advisory_xact_lock(hashtext('app.bank_receipt'));
  select * into r from app.bank_receipt where id = p_id for update;
  if r.id is null or r.status <> 'new' then return r.status; end if;
  j := app._bank_judge(r);
  if j ->> 'do' = 'already' and r.verified then
    update app.bank_receipt set status = 'recorded', item = j ->> 'item', payment_ref = j ->> 'payment_ref', how = 'recorded before', note = null, settled_at = now() where id = r.id;
  elsif j ->> 'do' = 'record' and app._bank_missing(r) is null then
    begin
      v_pay := app._bank_write(r, j ->> 'item', 'by itself', null, null);
      -- a person may have recorded it between the look and the lock on the order
      if app._bank_by_hand(r) > 0 then raise exception 'A person recorded the same amount just now.' using errcode = 'P0001'; end if;
    exception when others then
      update app.bank_receipt set note = left('It could not be recorded: ' || sqlerrm, 500) where id = r.id;
      return 'new';
    end;
    insert into app.audit_log (actor, action, subject, detail) values ('system', 'bank_receipt.by_itself', r.id::text, jsonb_build_object('item', j ->> 'item', 'payment', v_pay, 'amount_cents', r.amount_cents));
  else
    update app.bank_receipt set note = concat_ws(' ', j ->> 'why', app._bank_missing(r)) where id = r.id;
    return 'new';
  end if;
  perform app._bank_todo_close(r.id::text);
  perform app._bank_unproven_close();
  return 'recorded';
end $$;

-- The site's AI named an order. It decides nothing: recorded with these checks, or refused with the reason. A shared first name, an amount
-- alone, or words WE wrote are no proof.
create function app._bank_pick(p_id uuid, p_item text, p_why text) returns text
language plpgsql set search_path = app, pg_temp as $$
declare r app.bank_receipt; k record; v text; v_pay text; v_why text := left(btrim(regexp_replace(coalesce(p_why, ''), '\s+', ' ', 'g')), 160);
begin
  perform pg_advisory_xact_lock(hashtext('app.bank_receipt'));
  select * into r from app.bank_receipt where id = p_id for update;
  if r.id is null or r.status <> 'new' then raise exception 'It is settled already.' using errcode = 'P0001'; end if;
  v := app._bank_missing(r);
  if v is not null then raise exception '%', v using errcode = 'P0001'; end if;
  if length(v_why) < 10 then raise exception 'It gave no reason.' using errcode = 'P0001'; end if;
  select x.* into k from app._bank_candidates(r) x where x.item = p_item;
  if k.item is null then raise exception 'Nothing ties it to that order.' using errcode = 'P0001'; end if;
  if cardinality(app._mail_numbers(r.memo)) > 1 or not k.by_number and (cardinality(app._mail_numbers(r.memo)) = 1 or r.memo ~ '[0-9]{3,}') then raise exception 'The message names another number.' using errcode = 'P0001'; end if;
  if r.bank_reference is not null and exists (select 1 from app._bank_paid((r.sent_at at time zone 'America/Toronto')::date - 60) p where upper(regexp_replace(p.bank_ref, '[^A-Za-z0-9]', '', 'g')) = r.bank_reference) then raise exception 'Its bank reference is on a payment already.' using errcode = 'P0001'; end if;
  if app._bank_by_hand(r) > 0 then raise exception 'A person recorded the same amount by hand.' using errcode = 'P0001'; end if;
  v := app._bank_typed(r, k.number, k.names);
  if v is not null then raise exception '% was written down by hand around that day, with no bank email of its own.', v using errcode = 'P0001'; end if;
  if k.over > 100 then raise exception 'It is more than what is owed.' using errcode = 'P0001'; end if;
  if not (k.by_number or k.name_full) then
    if k.over > 0 or not k.fits then raise exception 'Without the name or the number the amount must be exact.' using errcode = 'P0001'; end if;
    if not (k.name_part and k.quoted) then raise exception 'It needs a shared name and the customer''s own words about this amount (found: %).', k.why using errcode = 'P0001'; end if;
    select coalesce(x.number, 'Another order') into v from app._bank_candidates(r) x where x.item <> k.item and x.fits and x.over = 0 and not k.said limit 1;
    if v is not null then raise exception '% fits as well.', v using errcode = 'P0001'; end if;
  elsif not k.fits and not k.by_number and not k.said then raise exception 'It is not the amount owed, and the customer did not write that they send this much.' using errcode = 'P0001';
  end if;
  if not k.name_full then
    v := app._bank_someone_else(r, k.item, k.names);
    if v is not null then raise exception 'The sender is the customer of %.', v using errcode = 'P0001'; end if;
  end if;
  select coalesce(x.number, 'Another order') into v from app._bank_candidates(r) x where x.item <> k.item and x.over <= 100 and (x.by_number, x.name_full, x.signs) >= (k.by_number, k.name_full, k.signs) limit 1;
  if v is not null then raise exception '% fits as well.', v using errcode = 'P0001'; end if;
  v_pay := app._bank_write(r, k.item, 'by the site''s AI', v_why || ' (' || k.why || ')', null);
  if app._bank_by_hand(r) > 0 then raise exception 'A person recorded the same amount just now.' using errcode = 'P0001'; end if;
  insert into app.audit_log (actor, action, subject, detail) values ('system', 'bank_receipt.by_ai', r.id::text, jsonb_build_object('item', k.item, 'payment', v_pay, 'amount_cents', r.amount_cents, 'why', v_why));
  perform app._bank_todo_close(r.id::text);
  perform app._bank_unproven_close();
  return v_pay;
end $$;

-- What waits for the site's AI, with everything it may choose from. Proven ones only, between minute 4 and 20.
create function app.bank_receipt_ai_due() returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'sender', r.sender_name, 'amount_cents', r.amount_cents, 'message', r.memo, 'sent', to_char(r.sent_at at time zone 'America/Toronto', 'Mon FMDD HH24:MI'), 'code', r.note, 'orders', c.list)), '[]')
    from (select * from app.bank_receipt b where b.status = 'new' and b.ai_at is null and b.asked_at is null and app._bank_missing(b) is null and b.received_at between now() - interval '20 minutes' and now() - interval '4 minutes' order by b.received_at limit 5) r
    cross join lateral (select jsonb_agg(jsonb_build_object('order', k.number, 'customer', k.names[1], 'owed_cents', k.owed_cents, 'found', k.why,
        'words', (select jsonb_agg(to_char(w.at at time zone 'America/Toronto', 'Mon FMDD HH24:MI') || case when w.mine then ' us: ' else ' customer: ' end || left(w.body, 240) order by w.at)
                    from (select * from app._bank_words(k.item, r.sent_at - interval '72 hours', r.sent_at + interval '2 hours') order by at desc limit 10) w)) order by k.by_number desc, k.name_full desc, k.signs desc) as list
      from (select * from app._bank_candidates(r::app.bank_receipt) x where x.over <= 100 order by x.by_number desc, x.name_full desc, x.signs desc limit 10) k) c
   where c.list is not null $$;
-- p: id, order (the number it named, or null), why.
create function app.bank_receipt_ai_said(p jsonb) returns boolean
language plpgsql security definer set search_path = app, pg_temp as $$
declare r app.bank_receipt; v_items text[]; v_said text; v_ok boolean := false;
begin
  perform pg_advisory_xact_lock(hashtext('app.bank_receipt'));
  select * into r from app.bank_receipt where id = (p ->> 'id')::uuid for update;
  if r.id is null or r.status <> 'new' or r.ai_at is not null then return false; end if;
  select array_agg(x.item) into v_items from app._bank_owed() x where x.number = p ->> 'order';
  if cardinality(v_items) = 1 then
    begin perform app._bank_pick(r.id, v_items[1], p ->> 'why'); v_ok := true; v_said := p ->> 'order';
    exception when others then v_said := (p ->> 'order') || ' looked right to the site''s AI, and was not recorded: ' || sqlerrm; end;
  elsif v_items is not null then v_said := (p ->> 'order') || ' has more than one open amount.';
  else v_said := coalesce('The site''s AI: ' || nullif(btrim(p ->> 'why'), ''), 'The site''s AI found no clear order.');
  end if;
  update app.bank_receipt set ai_at = now(), ai_said = left(v_said, 500) where id = r.id;
  return v_ok;
end $$;

-- An email arrived. p: ref (its message id), amount_cents, sender_name, memo, bank_reference, sent_at, verified, sender_check, deposited.
create function app.bank_receipt_take(p jsonb) returns text
language plpgsql security definer set search_path = app, pg_temp as $$
declare r app.bank_receipt; v app.bank_receipt; v_sent timestamptz := least(coalesce((p ->> 'sent_at')::timestamptz, now()), now());
begin
  v.ref := left(p ->> 'ref', 300); v.amount_cents := (p ->> 'amount_cents')::bigint; v.sender_name := nullif(left(btrim(p ->> 'sender_name'), 120), ''); v.memo := nullif(left(btrim(p ->> 'memo'), 400), '');
  v.bank_reference := nullif(left(regexp_replace(upper(coalesce(p ->> 'bank_reference', '')), '[^A-Z0-9]', '', 'g'), 40), ''); v.verified := coalesce((p ->> 'verified')::boolean, false); v.deposited := coalesce((p ->> 'deposited')::boolean, false);
  if length(v.bank_reference) < 6 then v.bank_reference := null; end if;
  v.sender_check := left(p ->> 'sender_check', 200);
  -- never by itself: a person looks at the date first
  if v_sent < now() - interval '30 days' then v.verified := false; v.sender_check := 'The email is more than 30 days old.'; end if;
  perform pg_advisory_xact_lock(hashtext('app.bank_receipt'));
  select * into r from app.bank_receipt where ref = v.ref;
  if r.id is not null then return 'repeat'; end if;
  -- Interac writes twice about one transfer (sent, then deposited). Only a proven email changes a receipt we have.
  select * into r from app.bank_receipt where bank_reference = v.bank_reference for update;
  if r.id is not null then
    -- closed by a person as not real: the real one opens it again
    if not v.verified or r.status = 'recorded' or (r.status = 'ignored' and r.verified and (r.deposited or not v.deposited)) then return 'repeat'; end if;
    if not r.verified then
      update app.bank_receipt set status = 'new', how = null, note = null, settled_by = null, settled_at = null, asked_at = null, received_at = now(), ref = v.ref, amount_cents = v.amount_cents, sender_name = v.sender_name, memo = v.memo, sent_at = v_sent, verified = true, sender_check = v.sender_check, deposited = v.deposited where id = r.id;
    elsif r.amount_cents = v.amount_cents then
      -- accepted now: looked at again from the start
      update app.bank_receipt set status = 'new', how = null, settled_by = null, settled_at = null, asked_at = case when v.deposited and not r.deposited then null else asked_at end, received_at = case when v.deposited and not r.deposited then now() else received_at end, deposited = r.deposited or v.deposited, memo = coalesce(r.memo, v.memo), sender_name = coalesce(r.sender_name, v.sender_name) where id = r.id;
    else -- the same reference with another amount: kept without it, for a person
      insert into app.bank_receipt (ref, amount_cents, sender_name, memo, sent_at, verified, sender_check, deposited) values (v.ref, v.amount_cents, v.sender_name, v.memo, v_sent, true, 'Its bank reference is on another receipt.', v.deposited) returning * into r;
    end if;
  else
    insert into app.bank_receipt (ref, amount_cents, sender_name, memo, bank_reference, sent_at, verified, sender_check, deposited)
    values (v.ref, v.amount_cents, v.sender_name, v.memo, v.bank_reference, v_sent, v.verified, v.sender_check, v.deposited) returning * into r;
  end if;
  return app._bank_pair(r.id);
end $$;

-- Every few minutes: pair again what waits, then ask a person about each one that waited ten minutes. Emails that are not proven
-- share one To do, so nobody can fill the list with false ones.
create function app.bank_receipt_tick() returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare r app.bank_receipt; j jsonb; v_done int := 0; v_asked int := 0; v_new int;
begin
  for r in select * from app.bank_receipt where status = 'new' order by asked_at is null desc, verified desc, received_at limit 200 loop
    if app._bank_pair(r.id) = 'recorded' then v_done := v_done + 1; continue; end if;
    -- asked again once a day: a To do that somebody closed without settling it comes back (app._bank_todo does nothing while one is open)
    if r.asked_at > now() - interval '1 day' or r.received_at > now() - interval '10 minutes' then continue; end if;
    select * into r from app.bank_receipt where id = r.id;
    -- the site's AI looks first, when there is an order to choose from
    if r.ai_at is null and app._bank_missing(r) is null and r.received_at > now() - interval '20 minutes' and exists (select 1 from app._bank_candidates(r) k where k.over <= 100) then continue; end if;
    if r.verified then
      j := app._bank_judge(r);
      perform app._bank_todo(r.id::text, case when r.deposited then 'Record' else 'Accept' end || ' the e-Transfer of $' || to_char(r.amount_cents / 100.0, 'FM999999990.00') || coalesce(' for ' || (j ->> 'number'), '') || '.',
        concat_ws(' ', r.note, r.ai_said, 'It may be: ' || (select string_agg(k.number || ' (' || k.why || ')', '; ' order by k.by_number desc, k.name_full desc, k.signs desc) from (select * from app._bank_candidates(r) x order by x.by_number desc, x.name_full desc, x.signs desc limit 3) k) || '.'));
    else
      perform app._bank_todo('unproven', 'Look at the e-Transfer emails that are not proven to be from Interac.', 'Check the bank account first. Record only money that is there.');
    end if;
    update app.bank_receipt set asked_at = now() where id = r.id;
    v_asked := v_asked + 1;
  end loop;
  select count(*) into v_new from app.bank_receipt where status = 'new';
  return jsonb_build_object('recorded', v_done, 'asked', v_asked, 'waiting', v_new);
end $$;

-- An owner, or a role that may record payments by hand.
create function app._bank_may(p_staff uuid) returns boolean
language sql stable set search_path = app, pg_temp as $$ select exists (select 1 from app.staff s where s.id = p_staff and s.active and (s.owner or s.role in ('admin', 'finance'))) $$;

-- A person settles one. p: id, do = record (item) or ignore (note).
create function app.bank_receipt_settle(p jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare r app.bank_receipt; o record; v_pay text; v_note text := nullif(left(btrim(p ->> 'note'), 500), '');
begin
  if not app._bank_may(p_staff) then raise exception 'You do not have access.' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtext('app.bank_receipt'));
  select * into r from app.bank_receipt where id = (p ->> 'id')::uuid for update;
  if r.id is null then raise exception 'There is no such e-Transfer.' using errcode = 'P0002'; end if;
  if r.status <> 'new' then raise exception 'This e-Transfer is settled already.' using errcode = '22023'; end if;
  if p ->> 'do' = 'record' then
    select x.* into o from app._bank_owed() x where x.item = p ->> 'item' limit 1;
    if o.item is null then raise exception 'Choose an amount that is still owed.' using errcode = '22023'; end if;
    if r.amount_cents > o.owed_cents + 100 then raise exception 'It is more than what is owed. Record it on its own page, then close this one with a note.' using errcode = '22023'; end if;
    v_pay := app._bank_write(r, o.item, 'by a person', v_note, p_staff);
  elsif p ->> 'do' = 'ignore' then
    if coalesce(length(v_note), 0) < 3 then raise exception 'Write why it is closed.' using errcode = '22023'; end if;
    update app.bank_receipt set status = 'ignored', how = 'by a person', note = v_note, settled_by = p_staff, settled_at = now() where id = r.id;
  else raise exception 'Choose what to do.' using errcode = '22023';
  end if;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'bank_receipt.' || (p ->> 'do'), r.id::text, jsonb_build_object('item', p ->> 'item', 'payment', v_pay, 'amount_cents', r.amount_cents));
  perform app._bank_todo_close(r.id::text);
  perform app._bank_unproven_close();
  return jsonb_build_object('ok', true);
end $$;

create function app.bank_receipt_switch(p_on boolean, p_staff uuid) returns void
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if not exists (select 1 from app.staff where id = p_staff and active and owner) then raise exception 'Only an owner changes this.' using errcode = '42501'; end if;
  update app.bank_receipt_setting set by_itself = coalesce(p_on, false), changed_by = p_staff, changed_at = now();
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'bank_receipt.switch', 'by_itself', jsonb_build_object('on', coalesce(p_on, false)));
end $$;

create function app.bank_receipt_list(p_staff uuid) returns jsonb
language plpgsql stable security definer set search_path = app, pg_temp as $$
begin
  if not app._bank_may(p_staff) then raise exception 'You do not have access.' using errcode = '42501'; end if;
  return jsonb_build_object('by_itself', (select by_itself from app.bank_receipt_setting), 'owner', (select owner from app.staff where id = p_staff),
    'waiting', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'amount_cents', r.amount_cents, 'sender', r.sender_name, 'memo', r.memo, 'bank_reference', r.bank_reference, 'at', r.sent_at,
        'verified', r.verified, 'deposited', r.deposited, 'why', coalesce(nullif(concat_ws(' ', j ->> 'why', app._bank_missing(r), r.ai_said), ''), r.note), 'item', j ->> 'item', 'number', j ->> 'number', 'url', j ->> 'url') order by r.verified desc, r.received_at desc), '[]')
      from (select * from app.bank_receipt where status = 'new' order by verified desc, received_at desc limit 100) r cross join lateral app._bank_judge(r::app.bank_receipt) j),
    'open', (select coalesce(jsonb_agg(jsonb_build_object('item', x.item, 'number', x.number, 'name', x.names[1], 'owed_cents', x.owed_cents) order by x.number), '[]') from (select * from app._bank_owed() limit 500) x),
    'settled', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'amount_cents', r.amount_cents, 'sender', r.sender_name, 'item', r.item, 'status', r.status, 'how', r.how, 'note', r.note, 'extra_cents', r.extra_cents, 'at', r.settled_at) order by r.settled_at desc), '[]')
      from (select * from app.bank_receipt where status <> 'new' order by settled_at desc limit 50) r));
end $$;

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'app'::regnamespace and (p.proname like '\_bank\_%' or p.proname like 'bank\_receipt\_%' or p.proname = '_mail_numbers') loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

-- ---- this site's own tables: the money of an order, and never a second way to record it (app.order_money_in below)
create or replace function app._bank_owed() returns table (item text, number text, names text[], owed_cents bigint, parts bigint[], url text)
language sql stable set search_path = app, pg_temp as $$
  select 'order:' || o.id, o.number, array_remove(array[o.customer_name, c.name], null), app.order_due(o), null::bigint[], '/staff/orders/' || o.id || '#payment'
    from zil.orders o join zil.customers c on c.id = o.customer_id join zil.tenants t on t.id = o.tenant_id and t.is_zillions
   where o.status not in ('cancelled', 'refunded') and o.total_cents + o.credited_cents > o.paid_cents and app.order_due(o) > 0 and (o.status <> 'new' or o.created_at > now() - interval '180 days') $$;

create or replace function app._bank_paid(p_since date) returns table (item text, number text, names text[], amount_cents bigint, paid_on date, bank_ref text, payment_ref text)
language sql stable set search_path = app, pg_temp as $$
  -- a key with small letters was made here, for a payment without a bank reference
  select 'order:' || o.id, o.number, array_remove(array[o.customer_name, c.name], null), y.amount_cents, (y.at at time zone 'America/Toronto')::date, substring(y.stripe_ref from '^etransfer:([^a-z]+)$'), y.id::text
    from zil.payments y join zil.orders o on o.id = y.order_id join zil.customers c on c.id = o.customer_id
   where y.kind = 'payment' and y.method = 'etransfer' and y.at >= p_since::timestamp at time zone 'America/Toronto' $$;

create or replace function app._bank_record(p_item text, p_amount_cents bigint, p_day date, p_bank_reference text, p_staff uuid) returns text
language plpgsql set search_path = app, pg_temp as $$
declare o zil.orders; v_key text := 'etransfer:' || coalesce(p_bank_reference, 'none-' || gen_random_uuid());
begin
  select * into o from zil.orders where id = split_part(p_item, ':', 2)::uuid;
  if o.id is null then raise exception 'That order does not exist.' using errcode = 'P0001'; end if;
  perform app.promo_lock(o.promo_code, o.customer_id);
  perform 1 from zil.orders where id = o.id for update;
  o := app.order_money_in(o.id, p_amount_cents, v_key, p_staff);
  insert into app.audit_log (actor, action, subject, detail) values (coalesce(p_staff::text, 'system'), 'order.payment', o.id::text, jsonb_build_object('amount_cents', p_amount_cents, 'reference', p_bank_reference, 'method', 'etransfer', 'from', 'bank email', 'sent', p_day));
  return (select id::text from zil.payments where stripe_ref = v_key);
end $$;

create or replace function app._bank_words(p_item text, p_from timestamptz, p_to timestamptz) returns table (at timestamptz, mine boolean, body text)
language sql stable set search_path = app, pg_temp as $$
  with k as (select lower(c.email) as email, app.e164(c.phone) as phone from zil.orders o join zil.customers c on c.id = o.customer_id where o.id = split_part(p_item, ':', 2)::uuid)
  select m.at, m.sender <> 'visitor', m.body from k join app.chat_conversation t on lower(t.email) = k.email join app.chat_message m on m.conversation_id = t.id where m.at between p_from and p_to
  union all
  select m.at, m.direction = 'out', m.body from k join app.phone_thread t on t.phone = k.phone join app.phone_message m on m.thread_id = t.id where k.phone is not null and m.at between p_from and p_to
  union all
  select i.received_at, false, concat_ws(': ', nullif(i.subject, ''), left(i.body, 1000)) from k join app.inbound_mail i on lower(i.from_address) = k.email and i.proven where i.received_at between p_from and p_to $$;

create or replace function app._bank_todo(p_ref text, p_title text, p_detail text) returns void
language plpgsql set search_path = app, pg_temp as $$
begin
  if exists (select 1 from app.todo where source = 'bank_receipt:' || p_ref and done_at is null) then return; end if;
  insert into app.todo (title, detail, priority, source, kind, role, url, object_id, due) values (p_title, p_detail, 1, 'bank_receipt:' || p_ref, 'money', 'finance', '/staff/money', p_ref, app.today());
end $$;

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- ---- one way for an e-Transfer to get on an order: typed by Finance, from the bank's email, or put right from another order
-- The row of a payment taken back stays: it says when, by whom and why, and its reference can be used again.
alter table zil.payments drop constraint payments_kind_check, add constraint payments_kind_check check (kind in ('payment', 'refund', 'taken_back')),
  add column back_at timestamptz, add column back_by uuid references app.staff (id) on delete set null, add column back_why text check (length(back_why) <= 300), add column back_ref text,
  add constraint payments_back_check check ((kind = 'taken_back') = (back_at is not null));
create index payments_back_by on zil.payments (back_by) where back_by is not null;
-- since when a payment of this order is taken back and the rest is not in again
alter table zil.orders add column payment_back_at timestamptz,
  -- the code this order lost, what it took off, and the order that used it: given back when the money of that order moves here
  add column promo_lost text, add column promo_lost_cents bigint, add column promo_lost_to uuid;

-- an order that is put right in its own amount tells it in one email: app.no_receipt is on for that moment
select pg_temp.patch_fn('app.order_settled(uuid, bigint, text, text, text, uuid)'::regprocedure, $o$v_vars || jsonb_build_object('method', case when p_method = 'card' then 'Card' else 'Interac e-Transfer' end), 'transactional', 'receipt:' || o.id);$o$,
  $n$v_vars || jsonb_build_object('received', app.money(p_amount), 'method', case when p_method = 'card' then 'Card' else 'Interac e-Transfer' end), 'transactional', 'receipt:' || o.id) where coalesce(current_setting('app.no_receipt', true), '') <> 'on';$n$);
select pg_temp.patch_fn('app.order_balance_paid(uuid, bigint, text, text, uuid)'::regprocedure, $o$'transactional', 'receipt:' || v_pay);$o$, $n$'transactional', 'receipt:' || v_pay) where coalesce(current_setting('app.no_receipt', true), '') <> 'on';$n$);

-- a code that goes to another order leaves every order with nothing paid: one that waits for its first payment, and one whose payment was taken back
select pg_temp.patch_fn('app.order_drop_discount(text, uuid, uuid)'::regprocedure, $o$where status = 'new' and paid_cents = 0$o$, $n$where (status = 'new' or payment_back_at is not null) and paid_cents = 0$n$);
select pg_temp.patch_fn('app.order_drop_discount(text, uuid, uuid)'::regprocedure, $o$set promo_code = null, discount_cents$o$, $n$set promo_lost = o.promo_code, promo_lost_cents = o.discount_cents, promo_lost_to = p_except, promo_code = null, discount_cents$n$);

create function app.order_money_in(p_order uuid, p_cents bigint, p_key text, p_staff uuid) returns zil.orders
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare o zil.orders; v_due bigint; v_pay uuid;
begin
  select * into o from zil.orders where id = p_order for update;
  v_due := app.order_due(o);
  if o.status = 'cancelled' then raise exception 'This order is cancelled. Send the money back, or ask the customer to order again.' using errcode = '22023'; end if;
  if o.status = 'refunded' or o.status <> 'new' and v_due = 0 then raise exception 'This order is already paid. Send the money back to the customer.' using errcode = '22023'; end if;
  if p_cents > v_due then raise exception 'The order owes %. Record that amount and send the rest back.', app.money(v_due) using errcode = '22023'; end if;
  if o.status <> 'new' then return app.order_balance_paid(o.id, p_cents, 'etransfer', p_key, p_staff); end if;
  if p_cents = v_due then return app.order_settled(o.id, p_cents, 'etransfer', p_key, null, p_staff); end if;
  -- banks cap one e-Transfer, so a large order may arrive in parts
  insert into zil.payments (order_id, kind, amount_cents, method, stripe_ref) values (o.id, 'payment', p_cents, 'etransfer', p_key) returning id into v_pay;
  update zil.orders set paid_cents = paid_cents + p_cents where id = o.id returning * into o;
  -- the price is promised once money is in: the code is used now, and comes off the other orders that carry it
  if o.promo_code is not null then
    perform app.promo_use(o.promo_code, o.id);
    perform app.order_drop_discount(o.promo_code, case when app.promo_shared(o.promo_code) then o.customer_id end, o.id);
  end if;
  insert into zil.order_events (order_id, kind, staff_id, note) values (o.id, 'payment_part', p_staff, app.money(p_cents) || ' by e-Transfer, ' || app.money(app.order_due(o)) || ' still to come');
  perform app.email_enqueue('customer_payment_receipt', (select email from zil.customers where id = o.customer_id),
    app.order_email_vars(o) || jsonb_build_object('received', app.money(p_cents), 'method', 'Interac e-Transfer', 'left', app.money(app.order_due(o))), 'transactional', 'receipt:' || v_pay) where coalesce(current_setting('app.no_receipt', true), '') <> 'on';
  perform app.live_bump(array['orders', 'money']);
  return o;
end $$;

-- the same money is not written down twice: a bank email that has it, or one that waits, is named first
select pg_temp.patch_fn('app.order_payment(jsonb, uuid)'::regprocedure, $o$    v_due := app.order_due(o);
    if o.status = 'cancelled' then raise exception 'This order is cancelled. Send the money back, or ask the customer to order again.' using errcode = '22023'; end if;
    if o.status <> 'new' and v_due = 0 then raise exception 'This order is already paid. Send the money back to the customer.' using errcode = '22023'; end if;
    if v_cents > v_due then raise exception 'The order owes %. Record that amount and send the rest back.', app.money(v_due) using errcode = '22023'; end if;
    if o.status <> 'new' then
      o := app.order_balance_paid(o.id, v_cents, 'etransfer', v_key, p_staff);
    elsif v_cents = v_due then
      o := app.order_settled(o.id, v_cents, 'etransfer', v_key, null, p_staff);
    else
      -- banks cap one e-Transfer, so a large order may arrive in parts
      insert into zil.payments (order_id, kind, amount_cents, method, stripe_ref) values (o.id, 'payment', v_cents, 'etransfer', v_key);
      update zil.orders set paid_cents = paid_cents + v_cents where id = o.id returning * into o;
      -- the price is promised once money is in: the code is used now, and comes off the other orders that carry it
      if o.promo_code is not null then
        perform app.promo_use(o.promo_code, o.id);
        perform app.order_drop_discount(o.promo_code, case when app.promo_shared(o.promo_code) then o.customer_id end, o.id);
      end if;
      insert into zil.order_events (order_id, kind, staff_id, note) values (o.id, 'payment_part', p_staff, app.money(v_cents) || ' by e-Transfer, ' || app.money(o.total_cents - o.paid_cents) || ' still to come');
      perform app.live_bump(array['orders', 'money']);
    end if;
$o$, $n$    if coalesce(p ->> 'anyway', '') not in ('on', 'true') and v_cents <= app.order_due(o) then
      if exists (select 1 from app.bank_receipt b join zil.payments z on z.id::text = b.payment_ref where b.status = 'recorded' and z.order_id = o.id and v_cents in (b.amount_cents, z.amount_cents)) then
        raise exception 'An e-Transfer of % is on this order already, from its bank email. If this is another one, tick "Record it anyway".', app.money(v_cents) using errcode = '22023'; end if;
      if exists (select 1 from app.bank_receipt b cross join lateral app._bank_candidates(b) c where b.status = 'new' and b.verified and b.amount_cents between v_cents and v_cents + 100
          and b.bank_reference is distinct from upper(regexp_replace(v_ref, '[^A-Za-z0-9]', '', 'g')) and c.item = 'order:' || o.id and (c.by_number or c.name_full)) then
        raise exception 'A bank email about % that may be this money waits on Money. Record it there. If this is another one, tick "Record it anyway".', app.money(v_cents) using errcode = '22023'; end if;
    end if;
    o := app.order_money_in(o.id, v_cents, v_key, p_staff);
$n$);
select pg_temp.patch_fn('app.order_payment(jsonb, uuid)'::regprocedure, $o$v_due bigint; v_in bigint;$o$, $n$v_in bigint;$n$);
select pg_temp.patch_fn('app.order_payment(jsonb, uuid)'::regprocedure, $o$else -amount_cents end), 0)$o$, $n$when kind = 'refund' then -amount_cents end), 0)$n$);

-- ---- a payment that is taken back: the order owes again, and waits
-- Paid on paper, but a payment was taken back and money is open: it does not go to a print shop by itself. One in production is only flagged.
create function app.order_held(o zil.orders) returns boolean language sql immutable security definer set search_path = pg_catalog, pg_temp as $$
  select o.status = 'paid' and o.payment_back_at is not null and app.order_due(o) > 0 $$;
-- Since when "the e-Transfer was sent" counts: after the last payment, the last one taken back and the last one that did not work.
create function app.order_sent_base(p_order uuid) returns timestamptz language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select greatest('-infinity', (select max(greatest(y.at, y.back_at)) from zil.payments y where y.order_id = p_order), (select max(e.at) from zil.order_events e where e.order_id = p_order and e.kind = 'etransfer_declined')) $$;
select pg_temp.patch_fn(f, $o$coalesce((select max(y.at) from zil.payments y where y.order_id = o.id), '-infinity')$o$, $n$app.order_sent_base(o.id)$n$)
  from unnest(array['app.order_said_sent(zil.orders)', 'app.order_progress(text)', 'app.order_etransfer_sent(text, text)']::regprocedure[]) f;
select pg_temp.patch_fn('app.order_cancel_unpaid(text)'::regprocedure, $o$kind = 'etransfer_sent')$o$, $n$kind = 'etransfer_sent' and at >= app.order_sent_base(o.id))$n$);
select pg_temp.patch_fn('app.order_progress(text)'::regprocedure, $o$'paid_at', o.paid_at,$o$, $n$'paid_at', case when not app.order_held(o) then o.paid_at end, 'held', app.order_held(o),$n$);
select pg_temp.patch_fn('app.order_unpaid(zil.orders)'::regprocedure, $o$e.kind = 'etransfer_told')$o$, $n$e.kind in ('etransfer_told', 'payment_back'))$n$);
select pg_temp.patch_fn('app.order_json(zil.orders, boolean)'::regprocedure, $o$'owed_cents', app.order_due(o),$o$, $n$'owed_cents', app.order_due(o), 'held', app.order_held(o),$n$);
select pg_temp.patch_fn('app.orders_list(jsonb)'::regprocedure, $o$'expected_to', o.expected_to)$o$, $n$'expected_to', o.expected_to, 'held', app.order_held((select h from zil.orders h where h.id = o.id)))$n$);
select pg_temp.patch_fn('app.order_detail(uuid)'::regprocedure, $o$case when y.kind = 'payment' then y.amount_cents else -y.amount_cents end$o$, $n$case y.kind when 'payment' then y.amount_cents when 'refund' then -y.amount_cents end$n$);
select pg_temp.patch_fn('app.order_detail(uuid)'::regprocedure, $o$'method', p.method, 'at', p.at)$o$, $n$'method', p.method, 'at', p.at, 'id', p.id, 'reference', substring(coalesce(p.stripe_ref, p.back_ref) from '^etransfer(?:_out)?:([^a-z]+)$'), 'back_at', p.back_at, 'back_why', p.back_why, 'back_by', (select s.name from app.staff s where s.id = p.back_by))$n$);
select pg_temp.patch_fn(p.oid::regprocedure, $o$from zil.payments pm where pm.order_id = o.id$o$, $n$from zil.payments pm where pm.order_id = o.id and pm.kind <> 'taken_back'$n$) from pg_proc p where p.oid = 'app.dispute_kit'::regproc;

select pg_temp.patch_fn('app.order_json(zil.orders, boolean)'::regprocedure, $o$'held', app.order_held(o),$o$, $n$'held', app.order_held(o), 'payment_back', o.payment_back_at is not null,$n$);
select pg_temp.patch_fn(p.oid::regprocedure, $o$'number', o.number, 'status', o.status,$o$, $n$'number', o.number, 'held', app.order_held(o), 'status', o.status,$n$) from pg_proc p where p.oid = 'app.customer_page'::regproc;
select pg_temp.patch_fn('app.orders_owed_chase()'::regprocedure, $o$'started', o.status <> 'new',$o$, $n$'started', o.status <> 'new' and not app.order_held(o),$n$);
-- it is not late while it waits for the customer's money, and it stands with the orders that wait for the customer
select pg_temp.patch_fn('app.order_late(zil.orders)'::regprocedure, $o$select coalesce($o$, $n$select not app.order_held(o) and coalesce($n$);
select pg_temp.patch_fn('app.orders_board()'::regprocedure, $o$app.order_late(x) as late$o$, $n$app.order_late(x) as late, app.order_held(x) as held$n$);
select pg_temp.patch_fn('app.orders_board()'::regprocedure, $o$app.proof_print_by(x) as print_by$o$, $n$case when not app.order_held(x) then app.proof_print_by(x) end as print_by$n$);
select pg_temp.patch_fn('app.orders_board()'::regprocedure, $o$when o.proof = 'approved' then 'ready'$o$, $n$when o.held then 'customer' when o.proof = 'approved' then 'ready'$n$);
select pg_temp.patch_fn('app.orders_board()'::regprocedure, $o$'late', late,$o$, $n$'late', late, 'held', held,$n$);

-- nothing moves a waiting order on: not a person, not a signed proof, not a route, not a purchase order
select pg_temp.patch_fn('app.order_status_guard()'::regprocedure, $o$  new.updated_at := now();$o$, $n$  if old.status = 'paid' and new.status = 'in_production' and app.order_held(old) then
    raise exception 'Order % waits for %: a payment was taken back. It goes into production when the rest is in.', old.number, app.money(app.order_due(old)) using errcode = '22023';
  end if;
  new.updated_at := now();$n$);
select pg_temp.patch_fn('app.proof_signed()'::regprocedure, $o$  if o.status = 'paid' then$o$, $n$  if o.status = 'paid' and not app.order_held(o) then$n$);
select pg_temp.patch_fn('app.job_route(uuid, uuid, text, uuid, uuid)'::regprocedure, $o$  select * into t from zil.tenants where id = o.tenant_id;$o$, $n$  if app.order_held(o) then raise exception 'Order % waits for %: a payment was taken back. Nothing goes to a print shop until the rest is in.', o.number, app.money(app.order_due(o)) using errcode = '22023'; end if;
  select * into t from zil.tenants where id = o.tenant_id;$n$);
select pg_temp.patch_fn('app.po_send(uuid, text, uuid)'::regprocedure, $o$  select * into pr from zil.blank_providers where id = po.provider_id;
  select * into j from zil.fulfilment_jobs where id = po.job_id;$o$, $n$  select * into pr from zil.blank_providers where id = po.provider_id;
  select * into j from zil.fulfilment_jobs where id = po.job_id;
  if app.job_held(j.order_id) then raise exception 'This order waits for its payment: a payment was taken back. The blanks are ordered when the rest is in.' using errcode = '22023'; end if;$n$);
select pg_temp.patch_fn('app.proofs_watch(timestamptz)'::regprocedure, $o$      where o.status = 'paid' and$o$, $n$      where o.status = 'paid' and not app.order_held(o) and$n$);
-- its jobs are not late and not in the shop's list while they wait, and the supplier does not get its blanks
create function app.job_held(p_order uuid) returns boolean language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select exists (select 1 from zil.orders o where o.id = p_order and app.order_held(o)) $$;
select pg_temp.patch_fn('app.shop_week_mail(timestamptz)'::regprocedure, $o$j.status not in ('unrouted', 'shipped', 'delivered', 'cancelled')$o$, $n$j.status not in ('unrouted', 'shipped', 'delivered', 'cancelled') and not app.job_held(j.order_id)$n$);
select pg_temp.patch_fn('app.glance_facts(text)'::regprocedure, $o$ship_due < v_today and status not in ('shipped', 'delivered', 'cancelled')$o$, $n$ship_due < v_today and status not in ('shipped', 'delivered', 'cancelled') and not app.job_held(order_id)$n$);
select pg_temp.patch_fn('app.glance_facts(text)'::regprocedure, $o$status not in ('unrouted', 'shipped', 'delivered', 'cancelled')$o$, $n$status not in ('unrouted', 'shipped', 'delivered', 'cancelled') and not app.job_held(order_id)$n$);
select pg_temp.patch_fn('app.glance_facts(text)'::regprocedure, $o$select o.id, o.number, o.status, o.expected_to as due$o$, $n$select o.id, o.number, case when app.order_held(o) then 'new' else o.status end as status, o.expected_to as due$n$);
select pg_temp.patch_fn('app.glance_facts(text)'::regprocedure, $o$when o.status = 'new' then 1$o$, $n$when o.status = 'new' or app.order_held(o) then 1$n$);
select pg_temp.patch_fn('app.fulfilment_list(jsonb)'::regprocedure, $o$ship_due < app.today() and status not in ('shipped', 'delivered', 'cancelled')$o$, $n$ship_due < app.today() and status not in ('shipped', 'delivered', 'cancelled') and not app.job_held(order_id)$n$);
select pg_temp.patch_fn('app.fulfilment_list(jsonb)'::regprocedure, $o$x.ship_due < app.today() and x.status not in ('shipped', 'delivered', 'cancelled')$o$, $n$x.ship_due < app.today() and x.status not in ('shipped', 'delivered', 'cancelled') and not app.job_held(x.order_id)$n$);
select pg_temp.patch_fn('app.job_staff_json(zil.fulfilment_jobs)'::regprocedure, $o$j.ship_due < app.today() and$o$, $n$j.ship_due < app.today() and not app.order_held(o) and$n$);
select pg_temp.patch_fn(p.oid::regprocedure, $o$where p_role = 'production' and j.ship_due < (now()$o$, $n$where p_role = 'production' and not app.job_held(j.order_id) and j.ship_due < (now()$n$) from pg_proc p where p.oid = 'app._agent_work'::regproc;
select pg_temp.patch_fn('app.sanmar_po_next()'::regprocedure, $o$and p.provider_ref is null and$o$, $n$and p.provider_ref is null and not exists (select 1 from zil.fulfilment_jobs f where f.id = p.job_id and app.job_held(f.order_id)) and$n$);
-- the hub reads it as an order that waits for its payment
select pg_temp.patch_fn('app.internal_orders(integer, timestamptz, uuid, uuid)'::regprocedure, $o$'status', o.status, 'status_group', app.status_group(o.status)$o$, $n$'status', case when app.order_held(o::zil.orders) then 'new' else o.status end, 'status_group', app.status_group(case when app.order_held(o::zil.orders) then 'new' else o.status end)$n$);
-- the hub's money: a payment counts on its day and comes off on the day it was taken back, so a day that passed stays as it was
select pg_temp.patch_fn(f, $o$from zil.payments p where$o$, $n$from (select z.at, case z.kind when 'refund' then 'refund' else 'payment' end as kind, z.amount_cents, z.method, 1 as n from zil.payments z
          union all select z.back_at, 'payment', -z.amount_cents, z.method, -1 from zil.payments z where z.kind = 'taken_back') p where$n$) from unnest(array['app.internal_money_days(date, date)', 'app.internal_money_summary(date, date)']::regprocedure[]) f;
select pg_temp.patch_fn(f, $o$count(*) filter (where p.kind = 'payment')::bigint$o$, $n$greatest(coalesce(sum(p.n) filter (where p.kind = 'payment'), 0), 0)::bigint$n$) from unnest(array['app.internal_money_days(date, date)', 'app.internal_money_summary(date, date)']::regprocedure[]) f;
select pg_temp.patch_fn('app.fulfilment_tick()'::regprocedure, $o$f.ship_due + v_grace < app.today() and f.issue is null loop$o$, $n$f.ship_due + v_grace < app.today() and f.issue is null and not app.job_held(f.order_id) loop$n$);
select pg_temp.patch_fn(p.oid::regprocedure, $o$p_role = 'production' and o.status = 'paid' and$o$, $n$p_role = 'production' and o.status = 'paid' and not app.order_held(o) and$n$) from pg_proc p where p.oid = 'app._agent_work'::regproc;

-- The rest is in (or nothing is owed any more): the days it waited come on top, and an approved proof starts production now.
create function app.order_hold_over() returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_days integer := greatest(app.today() - (new.payment_back_at at time zone 'America/Toronto')::date, 0);
begin
  if app.order_due(new) > 0 then return null; end if;
  update zil.orders set payment_back_at = null, expected_from = expected_from + case when new.status = 'paid' then v_days else 0 end, expected_to = expected_to + case when new.status = 'paid' then v_days else 0 end where id = new.id;
  update app.todo set done_at = now() where source in ('payment_back:' || new.id, case when new.status not in ('cancelled', 'refunded') then 'partner_back:' || new.id end) and done_at is null;
  if new.status = 'paid' then
    update zil.fulfilment_jobs set print_due = print_due + v_days, ship_due = ship_due + v_days where order_id = new.id and status not in ('cancelled', 'shipped', 'delivered') and v_days > 0;
    if (select f.status from zil.order_proofs f where f.order_id = new.id and f.status <> 'replaced' order by f.version desc limit 1) = 'approved' then
      update zil.orders set status = 'in_production' where id = new.id;
      insert into zil.order_events (order_id, kind, from_status, to_status, note) values (new.id, 'status', 'paid', 'in_production', 'The rest is paid and the artwork is approved');
    end if;
  end if;
  return null;
end $$;
create trigger order_hold_over after update on zil.orders for each row when (new.payment_back_at is not null) execute function app.order_hold_over();

-- ---- an e-Transfer on the wrong order, with a wrong amount, or that was never there
/* p: id, payment_id, reason; to: the number of the order it belongs to; amount: what it should have said. With neither it is only taken back.
   No money moves: only what the order and the books say. */
create function app.order_payment_fix(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare y zil.payments; o zil.orders; t zil.orders; v_why text := left(nullif(btrim(p ->> 'reason'), ''), 300); v_to text := regexp_replace(upper(coalesce(p ->> 'to', '')), '[^A-Z0-9]', '', 'g');
  v_amt text := replace(replace(btrim(coalesce(p ->> 'amount', '')), ',', ''), '$', ''); v_cents bigint; v_target uuid; v_key text; v_base bigint; v_new uuid; v_blanks boolean; v_disc bigint; v_tax bigint; v_over bigint; x record; b app.bank_receipt;
begin
  if not app.money_role_ok() then raise exception 'This is for Finance and Admin.' using errcode = '42501'; end if;
  if coalesce(p ->> 'id', '') !~ '^[0-9a-f-]{36}$' or coalesce(p ->> 'payment_id', '') !~ '^[0-9a-f-]{36}$' then raise exception 'That payment was not found.' using errcode = '22023'; end if;
  if length(coalesce(v_why, '')) < 5 then raise exception 'Say why it is put right.' using errcode = '22023'; end if;
  if v_to <> '' then
    select id into v_target from zil.orders where regexp_replace(upper(number), '[^A-Z0-9]', '', 'g') = v_to;
    if v_target is null then raise exception 'There is no order %.', upper(btrim(p ->> 'to')) using errcode = '22023'; end if;
    if v_target = (p ->> 'id')::uuid then raise exception 'That is the same order.' using errcode = '22023'; end if;
  end if;
  if v_amt <> '' and v_amt !~ '^[0-9]{1,7}([.][0-9]{1,2})?$' then raise exception 'Give the amount in dollars, like 480.25.' using errcode = '22023'; end if;
  v_cents := round(nullif(v_amt, '')::numeric * 100)::bigint;
  if v_cents <= 0 then raise exception 'Give the amount in dollars, like 480.25.' using errcode = '22023'; end if;
  -- the same order of locks as a bank email and a payment typed by hand
  perform pg_advisory_xact_lock(hashtext('app.bank_receipt'));
  for x in select z.promo_code, z.customer_id from zil.orders z where z.id in ((p ->> 'id')::uuid, v_target) order by z.customer_id, z.promo_code loop perform app.promo_lock(x.promo_code, x.customer_id); end loop;
  perform 1 from zil.orders where id in ((p ->> 'id')::uuid, v_target) order by id for update;
  select * into o from zil.orders where id = (p ->> 'id')::uuid;
  select * into y from zil.payments where id = (p ->> 'payment_id')::uuid and order_id = o.id for update;
  if y.id is null then raise exception 'That payment was not found.' using errcode = '22023'; end if;
  if y.kind <> 'payment' or y.method <> 'etransfer' or y.stripe_ref is null then raise exception 'Only an e-Transfer that is on the order now is put right here. A card payment is refunded in the card account.' using errcode = '22023'; end if;
  if o.status = 'refunded' then raise exception 'This order is closed: its money went back already.' using errcode = '22023'; end if;
  if o.status = 'cancelled' and v_target is null and v_cents is not null then raise exception 'This order is cancelled, so its amount stays. Move the payment or take it back.' using errcode = '22023'; end if;
  if exists (select 1 from zil.order_claims k where k.order_id = o.id and k.status = 'refund_pending') then raise exception 'A refund on this order is still open. Finish that first.' using errcode = '22023'; end if;
  if (select coalesce(sum(case z.kind when 'payment' then z.amount_cents when 'refund' then -z.amount_cents end), 0) from zil.payments z where z.order_id = o.id and z.method = 'etransfer') < y.amount_cents then
    raise exception 'Part of this money was sent back, so it cannot be taken back.' using errcode = '22023'; end if;
  select * into b from app.bank_receipt where payment_ref = y.id::text for update;
  if v_cents = y.amount_cents and v_target is null then raise exception 'It says % already.', app.money(v_cents) using errcode = '22023'; end if;
  if b.id is not null and v_cents <> y.amount_cents then raise exception 'The amount comes from the bank''s own email, so it stays. Move the payment or take it back.' using errcode = '22023'; end if;

  v_key := y.stripe_ref;
  update zil.payments set kind = 'taken_back', stripe_ref = null, back_ref = v_key, back_at = now(), back_by = p_staff, back_why = v_why where id = y.id;
  if b.id is not null then update app.bank_receipt set status = 'ignored', payment_ref = null, note = left('Taken back: ' || v_why, 500) where id = b.id; end if;
  -- it owes again from today: the page, the links, the bank emails and the reminders all read this
  update zil.orders set paid_cents = paid_cents - y.amount_cents, price_changed_at = now(), payment_back_at = case when status not in ('new', 'cancelled') then coalesce(payment_back_at, now()) end where id = o.id returning * into o;
  v_base := round(y.amount_cents::numeric * (o.subtotal_cents - o.discount_cents) / o.total_cents)::bigint;
  update zil.partner_commissions set base_cents = greatest(base_cents - v_base, 0), amount_cents = greatest(amount_cents - round(v_base * pct / 100.0)::bigint, 0) where order_id = o.id and status in ('pending', 'approved');
  insert into zil.order_events (order_id, kind, staff_id, note) values (o.id, 'payment_back', p_staff, 'e-Transfer of ' || app.money(y.amount_cents) || ' taken back: ' || v_why);

  if v_target is not null or v_cents is not null then
    -- both orders carried one code, this order used it and nothing is paid here any more: the code and its price go along with the money
    select * into t from zil.orders where id = v_target;
    if o.paid_cents = 0 and t.status = 'new' and t.promo_code is null and t.promo_lost = o.promo_code and t.promo_lost_to = o.id then
      v_disc := least(t.discount_cents + t.promo_lost_cents, t.subtotal_cents);
      v_tax := round((t.subtotal_cents - v_disc + t.shipping_cents) * (app.order_totals(t.subtotal_cents, 0, t.province) ->> 'tax_rate_bps')::integer / 10000.0);
      if t.subtotal_cents - v_disc + t.shipping_cents + v_tax - t.paid_cents >= coalesce(v_cents, y.amount_cents) then
        update zil.promo_codes set used_at = null, used_order_id = null where code = o.promo_code and used_order_id = o.id;
        delete from zil.customer_referrals where order_id = o.id and rewarded_at is null;
        update zil.orders set promo_code = t.promo_lost, promo_lost = null, promo_lost_cents = null, promo_lost_to = null, discount_cents = v_disc, tax_cents = v_tax, total_cents = t.subtotal_cents - v_disc + t.shipping_cents + v_tax,
          stripe_session_id = case when stripe_session_id like 'int\_%' then null else stripe_session_id end where id = t.id;
        insert into zil.order_events (order_id, kind, staff_id, note) values (t.id, 'repriced', p_staff, 'Code ' || o.promo_code || ' came back from order ' || o.number || ' with its payment. The total is ' || app.money(t.subtotal_cents - v_disc + t.shipping_cents + v_tax) || ' again.');
      end if;
    end if;
    perform set_config('app.no_receipt', case when v_target is null then 'on' else '' end, true);   -- the same order: the email below says the right amount
    t := app.order_money_in(coalesce(v_target, o.id), coalesce(v_cents, y.amount_cents), v_key, p_staff);
    perform set_config('app.no_receipt', '', true);
    select id into v_new from zil.payments where stripe_ref = v_key;
    if b.id is not null then
      update app.bank_receipt set status = 'recorded', payment_ref = v_new::text, item = 'order:' || t.id, payer_of = app._bank_name(t.customer_name), note = left('Moved from ' || o.number || ': ' || v_why, 500) where id = b.id;
    end if;
    insert into zil.order_events (order_id, kind, staff_id, note) values (t.id, 'payment_moved', p_staff, app.money(coalesce(v_cents, y.amount_cents)) || case when v_target is null then ' is the right amount' else ' moved here from ' || o.number end || ': ' || v_why);
    select * into o from zil.orders where id = o.id;
  end if;
  perform app.order_credit_todo(o);
  -- a cancelled order has less to send back, or nothing
  if o.status = 'cancelled' then
    if o.paid_cents <= o.refunded_cents then update app.todo set done_at = now() where source = 'order_refund:' || o.id and done_at is null;
    else update app.todo set title = 'Refund ' || app.money(o.paid_cents - o.refunded_cents) || ' on cancelled order ' || o.number
           where source = 'order_refund:' || o.id and done_at is null and replace(substring(title from '^Refund [$]([0-9,.]+) '), ',', '')::numeric * 100 > o.paid_cents - o.refunded_cents; end if;
  end if;
  -- a partner was paid for money that is gone: nobody takes it back by itself
  select sum(k.amount_cents) filter (where k.status = 'paid') - round((o.paid_cents - o.refunded_cents)::numeric * (o.subtotal_cents - o.discount_cents) / greatest(o.total_cents, 1) * max(k.pct) filter (where k.status = 'paid') / 100.0)
    into v_over from zil.partner_commissions k where k.order_id = o.id;
  if v_over > 0 then
    update app.todo set done_at = now() where source = 'partner_back:' || o.id and done_at is null;
    insert into app.todo (title, detail, priority, source, kind, role, url, object_id, due)
    select n.name || ' was paid ' || app.money(v_over) || ' too much for order ' || o.number, 'A payment of this order was taken back after the commission was paid. Ask the partner for it, or agree to take it off their next one. This closes by itself when the order is paid again.',
      2, 'partner_back:' || o.id, 'money', 'finance', '/staff/partners', o.id::text, app.today() + 3
      from zil.partner_commissions k join zil.partners n on n.id = k.partner_id where k.order_id = o.id and k.status = 'paid' order by k.created_at limit 1;
  end if;

  -- work that began is not stopped by itself: a person decides
  v_blanks := exists (select 1 from zil.blank_purchase_orders q join zil.fulfilment_jobs f on f.id = q.job_id where f.order_id = o.id and q.status not in ('draft', 'cancelled'));
  if o.payment_back_at is not null and (o.status <> 'paid' or v_blanks) then
    update app.todo set done_at = now() where source = 'payment_back:' || o.id and done_at is null;
    insert into app.todo (title, detail, priority, source, kind, role, url, object_id, due)
    values (case o.status when 'paid' then 'Blanks are ordered for ' when 'in_production' then 'In production: ' else 'Already sent: ' end || o.number || ', and ' || app.money(app.order_due(o)) || ' is open again',
      'A payment was taken back. ' || case o.status when 'paid' then 'The order waits and goes into production by itself when the rest is in. Ask the supplier to hold the blanks if that is needed.'
        when 'in_production' then 'Nothing was stopped. Talk to Finance, then decide if the print shop goes on.' else 'The customer was emailed what is still to pay. Follow it up.' end, 1, 'payment_back:' || o.id, 'money',
      case when o.status in ('paid', 'in_production') then 'production' else 'finance' end, '/staff/orders/' || o.id || '#payment', o.id::text, app.today());
  end if;
  perform app.email_enqueue('customer_payment_corrected', (select email from zil.customers where id = o.customer_id), app.order_email_vars(o) || jsonb_build_object('removed', app.money(y.amount_cents), 'received', app.money(o.paid_cents - o.refunded_cents),
    'right_amount', case when v_target is null and v_cents is not null then app.money(v_cents) end, 'moved_to', case when t.id <> o.id and t.customer_id = o.customer_id then t.number end,
    'left', case when app.order_due(o) > 0 then app.money(app.order_due(o)) end, 'waits', app.order_held(o) or o.status = 'new'), 'transactional', 'payfix:' || y.id);
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'order.payment_fix', o.id::text, jsonb_build_object('payment', y.id, 'amount_cents', y.amount_cents, 'reference', v_key, 'to', t.number, 'right_cents', v_cents, 'reason', v_why));
  perform app.activity_add('changed', 'order', o.id::text, app.money(y.amount_cents) || ' taken back on order ' || o.number || case when v_target is not null then ', recorded on ' || t.number when v_cents is not null then ', ' || app.money(v_cents) || ' recorded' else '' end || ': ' || v_why, '/staff/orders/' || o.id, p_staff);
  perform app.live_bump(array['orders', 'money', 'fulfilment', 'todos']);
  return jsonb_build_object('ok', true, 'status', o.status, 'owed_cents', app.order_due(o), 'message', case when v_target is not null then 'Moved to ' || t.number || '.' when v_cents is not null then 'The payment says ' || app.money(v_cents) || ' now.' else 'Taken back.' end
    || case when app.order_due(o) > 0 then ' ' || app.money(app.order_due(o)) || ' is open on ' || o.number || '.' else '' end);
end $$;

-- ---- an e-Transfer that did not work: the customer reads why, and what is still to pay
create function app.order_etransfer_declined(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare o zil.orders; c zil.customers; v_why text := left(nullif(btrim(p ->> 'reason'), ''), 300); v_due bigint; v_err text; v_event bigint;
begin
  if not app.money_role_ok() then raise exception 'This is for Finance and Admin.' using errcode = '42501'; end if;
  if coalesce(p ->> 'id', '') !~ '^[0-9a-f-]{36}$' then raise exception 'That order does not exist.' using errcode = '22023'; end if;
  select * into o from zil.orders where id = (p ->> 'id')::uuid for update;
  if not found then raise exception 'That order does not exist.' using errcode = '22023'; end if;
  select * into c from zil.customers where id = o.customer_id;
  if length(coalesce(v_why, '')) < 5 then raise exception 'Say what went wrong. The customer reads it.' using errcode = '22023'; end if;
  v_err := app.contact_out_error(v_why, c.email, c.phone);
  if v_err is not null then raise exception '%', v_err using errcode = '22023'; end if;
  v_due := app.order_due(o);
  if v_due <= 0 then raise exception 'Nothing is open on this order, so there is no e-Transfer to send again.' using errcode = '22023'; end if;
  if app.order_invoice(o) ->> 'etransfer_email' is null then raise exception 'This order is not paid to us by e-Transfer.' using errcode = '22023'; end if;
  -- the money may be here: a customer told to send it again would pay twice
  if exists (select 1 from app.bank_receipt b cross join lateral app._bank_candidates(b) k where b.status = 'new' and k.item = 'order:' || o.id and (k.by_number or k.name_full or k.fits and cardinality(app._mail_numbers(b.memo)) = 0)) then
    raise exception 'An e-Transfer that may be for this order waits on Money. Settle that one first, so the customer does not pay twice.' using errcode = '22023'; end if;
  if not app.rate_check('etno:' || o.id, 1, '10 minutes') then raise exception 'The customer was just told. Wait ten minutes before you tell them again.' using errcode = '22023'; end if;
  insert into zil.order_events (order_id, kind, staff_id, note) values (o.id, 'etransfer_declined', p_staff, 'The e-Transfer did not work: ' || v_why) returning id into v_event;
  update app.todo set done_at = now() where source = 'etransfer_in:' || o.id and done_at is null;
  update zil.orders set etransfer_answer = null where id = o.id and etransfer_answer is not null;
  perform app.email_enqueue('customer_etransfer_declined', c.email, app.order_email_vars(o) || jsonb_build_object('amount', app.money(v_due), 'reason', v_why), 'transactional', 'etransfer_no:' || v_event);
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'order.etransfer_declined', o.id::text, jsonb_build_object('owed_cents', v_due, 'reason', v_why));
  perform app.activity_add('declined', 'order', o.id::text, 'e-Transfer on order ' || o.number || ' did not work: the customer was told', '/staff/orders/' || o.id, p_staff);
  perform app.live_bump(array['orders', 'money', 'todos']);
  return jsonb_build_object('ok', true);
end $$;

-- ---- the books: a payment that was posted is turned round on the day it is taken back
select pg_temp.patch_fn('app.ledger_sweep(integer)'::regprocedure, $o$    order by 2 limit v_lim$o$, $n$    union all select 'payback:' || y.id, 25, y.id::text from zil.payments y where y.kind = 'taken_back' and exists (select 1 from j where source_key = 'pay:' || y.id) and not exists (select 1 from j where source_key = 'payback:' || y.id)
    order by 2 limit v_lim$n$);
-- a commission that goes down, up and down again is booked each time: the number of the change is part of its key
select pg_temp.patch_fn('app.ledger_sweep(integer)'::regprocedure, $o$'pc_adj:' || c.id || ':' || c.amount_cents, 21$o$, $n$'pc_adj:' || c.id || ':' || c.amount_cents || ':' || (select count(*) from j where source_key like 'pc_adj:' || c.id || ':%'), 21$n$);
select pg_temp.patch_fn('app.ledger_sweep(integer)'::regprocedure, $o$        when 24 then
$o$, $n$        when 25 then
          select * into xy from zil.payments where id = r.i::uuid;
          select * into xo from zil.orders where id = xy.order_id;
          select jsonb_agg(jsonb_build_object('a', l.account_code, 'party', l.party_id, 'cents', l.credit_cents - l.debit_cents)) into v_lines from zil.journal_lines l join zil.journal n on n.id = l.journal_id where n.source_key = 'pay:' || xy.id;
          perform app.ledger_post(r.k, 'reversal', app.ledger_day(xy.back_at), xo.number, 'Payment taken back on order ' || xo.number, v_lines);
        when 24 then
$n$);
-- the month's statement: one taken back in the same month never was; one from an earlier month comes off in the month it is taken back
select pg_temp.patch_fn('app.statement_lines(date)'::regprocedure, $o$paid as (select y.kind, y.amount_cents,$o$, $n$paid as (select case y.kind when 'taken_back' then 'payment' else y.kind end as kind, y.amount_cents,$n$);
select pg_temp.patch_fn('app.statement_lines(date)'::regprocedure, $o$w where y.at <@ w.r)$o$, $n$w where y.at <@ w.r and not (y.kind = 'taken_back' and y.back_at <@ w.r)),
  back as (select y.amount_cents, o.tax_cents, o.total_cents from zil.payments y join zil.orders o on o.id = y.order_id, w where y.kind = 'taken_back' and y.back_at <@ w.r and y.at < lower(w.r))$n$);
select pg_temp.patch_fn('app.statement_lines(date)'::regprocedure, $o$'count', count(*)) from paid where kind = 'payment'
$o$, $n$'count', count(*)) from paid where kind = 'payment'
    union all select jsonb_build_object('gl', '2200', 'label', 'Sales tax inside payments of earlier months taken back', 'side', 'tax', 'cents', -sum(round(amount_cents::numeric * tax_cents / nullif(total_cents, 0)))::bigint, 'count', count(*)) from back having count(*) > 0
    union all select jsonb_build_object('gl', '4900', 'label', 'Payments of earlier months taken back', 'side', 'out', 'cents', sum(amount_cents), 'count', count(*)) from back having count(*) > 0
$n$);

-- ---- what the customer reads in the app
-- locks-ok: two rows into a small settings table, and no row of an order or a payment is rewritten here
insert into zil.notice_kind (template, urgent, topic, title, body, link, text_body) values
  ('customer_etransfer_declined', true, 'orders', 'Your e-Transfer did not work', '{amount} is still to pay on order {order_number}. Look at what went wrong, then send it again.', '/account/orders/{order_number}', 'Your e-Transfer for order {order_number} did not work. {amount} is still to pay. The reason is in our email.'),
  ('customer_payment_corrected', false, 'orders', 'We put a payment right', 'We took a payment off order {order_number}, or changed its amount. This change takes no money from you.', '/account/orders/{order_number}', null);

select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    when 'staff_do:order_payment' then$o$, $n$    when 'staff_do:order_payment_fix' then return app.order_payment_fix(p, p_staff);
    when 'staff_do:order_etransfer_declined' then return app.order_etransfer_declined(p, p_staff);
    when 'staff_read:bank_receipts' then return app.bank_receipt_list(p_staff);
    when 'staff_do:bank_receipt_settle' then return app.bank_receipt_settle(p, p_staff);
    when 'staff_do:bank_receipt_switch' then perform app.bank_receipt_switch((p ->> 'on')::boolean, p_staff); return jsonb_build_object('ok', true);
    when 'staff_do:order_payment' then$n$);

do $$
declare f regprocedure;
begin
  foreach f in array array['app._bank_may(uuid)', 'app.order_money_in(uuid, bigint, text, uuid)', 'app.order_held(zil.orders)', 'app.job_held(uuid)', 'app.order_sent_base(uuid)', 'app.order_hold_over()', 'app.order_payment_fix(jsonb, uuid)', 'app.order_etransfer_declined(jsonb, uuid)']::regprocedure[] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

update app.schema_marker set version = 215, applied_at = now();
