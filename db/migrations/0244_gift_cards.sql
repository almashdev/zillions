-- 0244: gift cards, the whole path, switched off by the setting gift_cards.enabled until an Admin turns it on.
-- A person asks for a card of an amount, for themselves or for someone else, and pays it by e-Transfer like an order.
-- Nothing exists before Finance says the money is in: then the card is worth its amount, and its code is made on the day
-- it is sent and goes only into that email. The database keeps a fingerprint of the code, never the code, so a lost email
-- is answered with a new code and the old one stops. On an order a card pays like any payment (tax stays right); what is
-- left stays on the card, and a refund goes back to it. In the books a card is money we owe until it is used (account 2450).
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into zil.settings (key, value, label) values ('gift_cards', '{"enabled": false, "amounts": [25, 50, 100, 250], "smallest_cents": 1000, "largest_cents": 50000}', 'Gift cards: on or off, the amounts offered in dollars, and the smallest and largest') on conflict (key) do nothing;
insert into zil.gl_accounts (code, name, type, note) values ('2450', 'Gift cards not used yet', 'liability', 'Gift cards paid for, less what was used on orders') on conflict (code) do nothing;

create sequence zil.gift_card_number_seq start 10001;
create table zil.gift_cards (
  id uuid primary key default gen_random_uuid(),
  number text not null unique default 'GC-' || nextval('zil.gift_card_number_seq'),
  token text not null unique default encode(public.gen_random_bytes(24), 'hex'),
  -- waiting for money, active (also when used up), cancelled before it was paid, void (taken back by Finance)
  status text not null default 'waiting' check (status in ('waiting', 'active', 'cancelled', 'void')),
  cents bigint not null check (cents > 0),
  balance_cents bigint not null default 0 check (balance_cents between 0 and cents),
  buyer_name text not null, buyer_email text not null,
  for_name text, for_email text not null, message text check (char_length(message) <= 300),
  send_on date,
  said_at timestamptz,                 -- the buyer says the e-Transfer was sent
  pay_ref text unique, paid_at timestamptz, paid_by uuid references app.staff(id),
  code_hash text unique check (code_hash ~ '^[0-9a-f]{64}$'), code_end text, sent_at timestamptz, trouble text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (status <> 'waiting' or (balance_cents = 0 and code_hash is null)),
  check (status not in ('cancelled', 'void') or balance_cents = 0)
);
create index gift_cards_paid_by_idx on zil.gift_cards (paid_by);
create index gift_cards_buyer_idx on zil.gift_cards (buyer_email);
create index gift_cards_to_send_idx on zil.gift_cards (send_on) where status = 'active' and code_hash is null;
-- every cent in and out of a card; the balance is their sum
create table zil.gift_card_moves (
  id uuid primary key default gen_random_uuid(),
  card_id uuid not null references zil.gift_cards(id),
  kind text not null check (kind in ('issue', 'use', 'back', 'void')),
  cents bigint not null check (cents <> 0 and (cents > 0) = (kind in ('issue', 'back'))),
  order_id uuid references zil.orders(id),
  staff_id uuid references app.staff(id),
  note text check (char_length(note) <= 300), at timestamptz not null default now(),
  check ((order_id is not null) = (kind in ('use', 'back')))
);
create index gift_card_moves_card_idx on zil.gift_card_moves (card_id, at);
create index gift_card_moves_order_idx on zil.gift_card_moves (order_id);
create index gift_card_moves_staff_idx on zil.gift_card_moves (staff_id);
create unique index gift_card_moves_issue on zil.gift_card_moves (card_id) where kind = 'issue';
alter table zil.gift_cards enable row level security; alter table zil.gift_card_moves enable row level security;
revoke all on zil.gift_cards, zil.gift_card_moves from public, anon, authenticated, service_role;
revoke all on sequence zil.gift_card_number_seq from public, anon, authenticated, service_role;

/* The one way a balance changes: the row is locked by the caller, the move is written, the sum follows. */
create function app.gift_card_move(p_card uuid, p_kind text, p_cents bigint, p_order uuid, p_staff uuid, p_note text default null) returns uuid
language plpgsql security definer set search_path to 'pg_catalog', 'pg_temp' as $$
declare v uuid;
begin
  insert into zil.gift_card_moves (card_id, kind, cents, order_id, staff_id, note) values (p_card, p_kind, p_cents, p_order, p_staff, p_note) returning id into v;
  update zil.gift_cards set balance_cents = (select sum(m.cents) from zil.gift_card_moves m where m.card_id = p_card), updated_at = now() where id = p_card;
  return v;
end $$;

/* What the public page needs: is a card sold now, for which amounts, and is there one to check the balance of. */
create function app.gift_cards_public() returns jsonb
language sql stable security definer set search_path to 'pg_catalog', 'pg_temp' as $$
  select jsonb_build_object('enabled', coalesce((s ->> 'enabled')::boolean, false) and nullif(app.setting('invoice') ->> 'etransfer_email', '') is not null,
    'amounts_cents', (select coalesce(jsonb_agg(round(a::numeric * 100)::bigint order by n), '[]') from jsonb_array_elements_text(s -> 'amounts') with ordinality x(a, n)), 'min_cents', (s ->> 'smallest_cents')::bigint, 'max_cents', (s ->> 'largest_cents')::bigint,
    'used', exists (select 1 from zil.gift_cards where status = 'active')) from (select app.setting('gift_cards') s) x $$;

create function app.gift_card_answer(p_token text) returns text
language sql immutable set search_path to 'pg_catalog', 'pg_temp' as $$ select 'Z' || upper(left(encode(sha256(convert_to('gift:' || p_token, 'UTF8')), 'hex'), 7)) $$;

/* A person asks for a card. Nothing is worth anything yet. */
create function app.gift_card_request(p jsonb) returns jsonb
language plpgsql security definer set search_path to 'pg_catalog', 'pg_temp' as $$
declare s jsonb := app.gift_cards_public(); g zil.gift_cards; v_cents bigint; v_mail text := app.email_norm(p ->> 'email'); v_name text := btrim(coalesce(p ->> 'name', '')); v_gift boolean := p ->> 'for' = 'other';
  v_to text := app.email_norm(case when p ->> 'for' = 'other' then p ->> 'for_email' else p ->> 'email' end); v_msg text := nullif(btrim(coalesce(p ->> 'message', '')), ''); v_day date; v_ok constant text := '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$';
begin
  if not (s ->> 'enabled')::boolean then raise exception 'Gift cards are not sold right now.' using errcode = '22023'; end if;
  if coalesce(p ->> 'dollars', '') !~ '^[0-9]{1,5}$' then raise exception 'Choose an amount in whole dollars.' using errcode = '22023'; end if;
  v_cents := (p ->> 'dollars')::bigint * 100;
  if v_cents not between (s ->> 'min_cents')::bigint and (s ->> 'max_cents')::bigint then raise exception 'A gift card is between % and %.', app.money((s ->> 'min_cents')::bigint), app.money((s ->> 'max_cents')::bigint) using errcode = '22023'; end if;
  if char_length(v_name) not between 2 and 100 then raise exception 'Enter your name.' using errcode = '22023'; end if;
  if coalesce(v_mail, '') !~ v_ok then raise exception 'Enter your email.' using errcode = '22023'; end if;
  if v_gift and char_length(btrim(coalesce(p ->> 'for_name', ''))) not between 2 and 100 then raise exception 'Enter the name of the person who gets it.' using errcode = '22023'; end if;
  if coalesce(v_to, '') !~ v_ok then raise exception 'Enter the email of the person who gets it.' using errcode = '22023'; end if;
  if char_length(v_msg) > 300 then raise exception 'Keep the message under 300 characters.' using errcode = '22023'; end if;
  if concat_ws(' ', v_msg, v_name, p ->> 'for_name') ~* '(https?:|www[.]|[a-z0-9][.](com|ca|net|org|io|co|info|ink|xyz|ru|cn)([^a-z]|$))' then raise exception 'Leave web addresses out of the names and the message.' using errcode = '22023'; end if;
  if nullif(p ->> 'send_on', '') is not null then
    if p ->> 'send_on' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise exception 'Choose the day to send it.' using errcode = '22023'; end if;
    v_day := (p ->> 'send_on')::date;
    if v_day not between app.today() and app.today() + 365 then raise exception 'Choose a day from today up to a year from now.' using errcode = '22023'; end if;
  end if;
  perform pg_advisory_xact_lock(hashtext('app.gift_card_request'), hashtext(v_mail));
  if (select count(*) from zil.gift_cards where buyer_email = v_mail and status = 'waiting') >= 5 then raise exception 'Five gift cards wait for your payment already. Pay those first, or write to us.' using errcode = '22023'; end if;
  insert into zil.gift_cards (cents, buyer_name, buyer_email, for_name, for_email, message, send_on)
  values (v_cents, v_name, v_mail, case when v_gift then btrim(p ->> 'for_name') end, v_to, case when v_gift then v_msg end, case when v_gift then v_day end) returning * into g;
  perform app.email_enqueue('customer_gift_card_pay', g.buyer_email, jsonb_build_object('first_name', split_part(g.buyer_name, ' ', 1), 'number', g.number, 'token', g.token, 'amount', app.money(g.cents)), 'transactional', 'gift_pay:' || g.id);
  perform app.live_bump(array['gift_cards']);
  return jsonb_build_object('ok', true, 'token', g.token);
end $$;

/* The buyer's page. It never shows the code. */
create function app.gift_card_by_token(p_token text) returns jsonb
language sql stable security definer set search_path to 'pg_catalog', 'pg_temp' as $$
  select jsonb_build_object('number', g.number, 'status', g.status, 'cents', g.cents, 'first_name', split_part(g.buyer_name, ' ', 1), 'for_name', g.for_name, 'for_email', g.for_email, 'send_on', g.send_on, 'said_at', g.said_at, 'sent_at', g.sent_at,
    'etransfer_email', case when g.status = 'waiting' then nullif(app.setting('invoice') ->> 'etransfer_email', '') end, 'answer', case when g.status = 'waiting' then app.gift_card_answer(g.token) end, 'contact', app.setting('site') ->> 'support_email')
  from zil.gift_cards g where g.token = p_token and length(p_token) = 48 $$;

/* "I sent it": one To do for Finance, who accept the money by hand. */
create function app.gift_card_said(p_token text) returns jsonb
language plpgsql security definer set search_path to 'pg_catalog', 'pg_temp' as $$
declare g zil.gift_cards;
begin
  select * into g from zil.gift_cards where token = p_token and length(p_token) = 48 for update;
  if g.id is null then raise exception 'This gift card could not be found.' using errcode = 'P0002'; end if;
  if g.status <> 'waiting' or g.said_at is not null then return jsonb_build_object('ok', true); end if;
  update zil.gift_cards set said_at = now(), updated_at = now() where id = g.id;
  insert into app.todo (title, detail, priority, source, kind, role, url, object_id, due)
  values ('Accept the e-Transfer of ' || app.money(g.cents) || ' for gift card ' || g.number, 'The buyer says it was sent. Open the Interac email in our inbox and deposit it with the security answer beside the card. When the money is in the bank account, record it there: only then is the card made and sent.',
    1, 'gift_card:' || g.id, 'money', 'finance', '/staff/gift-cards?on=' || g.id, g.id::text, app.today());
  perform app.live_bump(array['gift_cards', 'todos']);
  return jsonb_build_object('ok', true);
end $$;

/* Every minute: cards that are paid and whose day has come, for the server to write the email with a fresh code. A card
   asked for a month ago and never paid is closed. */
create function app.gift_cards_due() returns jsonb
language plpgsql security definer set search_path to 'pg_catalog', 'pg_temp' as $$
begin
  update zil.gift_cards set status = 'cancelled', updated_at = now() where status = 'waiting' and created_at < now() - interval '30 days' and (said_at is null or said_at < now() - interval '30 days');
  update app.todo t set done_at = now() from zil.gift_cards g where t.source = 'gift_card:' || g.id and g.status <> 'waiting' and t.done_at is null;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'to', g.for_email, 'to_name', g.for_name, 'from_name', g.buyer_name, 'message', g.message, 'amount', app.money(g.balance_cents)) order by g.paid_at), '[]')
    from (select * from zil.gift_cards where status = 'active' and code_hash is null and trouble is null and balance_cents > 0
            and (send_on is null or send_on < app.today() or send_on = app.today() and extract(hour from now() at time zone 'America/Toronto') >= 9) order by paid_at limit 20) g);
end $$;

/* The code's fingerprint and the finished email, in one step: a code is never lost and never sent twice. */
create function app.gift_card_deliver(p_id uuid, p_hash text, p_end text, p_subject text, p_html text, p_text text) returns boolean
language plpgsql security definer set search_path to 'pg_catalog', 'pg_temp' as $$
declare g zil.gift_cards; v_job uuid;
begin
  select * into g from zil.gift_cards where id = p_id for update;
  if g.status is distinct from 'active' or g.code_hash is not null or g.balance_cents = 0 then return false; end if;
  if app.email_may_send(g.for_email, 'transactional') then v_job := app.email_enqueue('customer_gift_card', g.for_email, '{}', 'transactional', 'gift_card:' || g.id || ':' || left(p_hash, 12)); end if;
  if v_job is null then
    update zil.gift_cards set trouble = 'This address does not take our email.', updated_at = now() where id = g.id;
    insert into app.todo (title, detail, priority, source, kind, role, url, object_id, due)
    values ('Gift card ' || g.number || ' could not be emailed', 'The address does not take our email. Ask the buyer for another one and put it right beside the card. It is then sent by itself.', 1, 'gift_mail:' || g.id, 'money', 'support', '/staff/gift-cards?on=' || g.id, g.id::text, app.today());
    return false;
  end if;
  perform app.email_job_done(v_job, p_subject, p_html, p_text);
  update zil.gift_cards set code_hash = p_hash, code_end = p_end, sent_at = now(), updated_at = now() where id = g.id;
  perform app.live_bump(array['gift_cards']);
  return true;
end $$;

/* What is on a card, by its code. */
create function app.gift_card_balance(p_hash text) returns jsonb
language sql stable security definer set search_path to 'pg_catalog', 'pg_temp' as $$
  select jsonb_build_object('end', code_end, 'balance_cents', balance_cents) from zil.gift_cards where code_hash = p_hash and status = 'active' $$;

/* How a payment came in, in words. order_money_in writes an e-Transfer unless this transaction says another way. */
create function app.pay_method() returns text language sql stable set search_path to '' as $$ select coalesce(nullif(current_setting('app.pay_method', true), ''), 'etransfer') $$;
create function app.pay_by(p_method text) returns text language sql immutable set search_path to '' as $$ select case p_method when 'card' then ' by card' when 'gift_card' then ' by gift card' else ' by e-Transfer' end $$;
create function app.pay_name(p_method text) returns text language sql immutable set search_path to '' as $$ select case p_method when 'card' then 'Card' when 'gift_card' then 'Gift card' else 'Interac e-Transfer' end $$;
select pg_temp.patch_fn('app.order_money_in(uuid, bigint, text, uuid)'::regprocedure, $o$p_cents, 'etransfer', p_key$o$, $n$p_cents, app.pay_method(), p_key$n$);
select pg_temp.patch_fn('app.order_money_in(uuid, bigint, text, uuid)'::regprocedure, $o$' by e-Transfer, '$o$, $n$app.pay_by(app.pay_method()) || ', '$n$);
select pg_temp.patch_fn('app.order_money_in(uuid, bigint, text, uuid)'::regprocedure, $o$'method', 'Interac e-Transfer'$o$, $n$'method', app.pay_name(app.pay_method())$n$);
select pg_temp.patch_fn('app.order_settled(uuid, bigint, text, text, text, uuid)'::regprocedure, $o$app.money(p_amount) || ' by e-Transfer'$o$, $n$app.money(p_amount) || app.pay_by(p_method)$n$);
select pg_temp.patch_fn('app.order_settled(uuid, bigint, text, text, text, uuid)'::regprocedure, $o$case when p_method = 'card' then 'Card' else 'Interac e-Transfer' end$o$, $n$app.pay_name(p_method)$n$);
select pg_temp.patch_fn('app.order_balance_paid(uuid, bigint, text, text, uuid)'::regprocedure, $o$case when p_method = 'card' then ' by card' else ' by e-Transfer' end$o$, $n$app.pay_by(p_method)$n$);
select pg_temp.patch_fn('app.order_balance_paid(uuid, bigint, text, text, uuid)'::regprocedure, $o$case when p_method = 'card' then 'Card' else 'Interac e-Transfer' end$o$, $n$app.pay_name(p_method)$n$);
select pg_temp.patch_fn('app.order_refunded(uuid, bigint, text, text, uuid)'::regprocedure, $o$case when p_method <> 'card' then ' by e-Transfer' else '' end$o$, $n$case p_method when 'card' then '' when 'gift_card' then ' to the gift card' else ' by e-Transfer' end$n$);

/* Pay an order with a card: the order's own lock order first, then the card, so two orders never spend the same money. */
create function app.gift_card_pay(p_token text, p_hash text) returns jsonb
language plpgsql security definer set search_path to 'pg_catalog', 'pg_temp' as $$
declare o zil.orders; g zil.gift_cards; v_cents bigint; v_move uuid;
begin
  select * into o from zil.orders where token = p_token and length(p_token) >= 32;
  if o.id is null then raise exception 'This order could not be found.' using errcode = 'P0002'; end if;
  perform app.promo_lock(o.promo_code, o.customer_id);
  select * into o from zil.orders where id = o.id for update;
  if not exists (select 1 from zil.tenants where id = o.tenant_id and is_zillions) then raise exception 'A Zillions gift card pays for orders on zillions.ink only.' using errcode = '22023'; end if;
  if app.order_due(o) = 0 then raise exception 'This order has nothing to pay. Your gift card was not used.' using errcode = '22023'; end if;
  select * into g from zil.gift_cards where code_hash = p_hash and status = 'active' for update;
  if g.id is null then raise exception 'We do not know this gift card code. Check it in the email: 16 letters and numbers.' using errcode = '22023'; end if;
  v_cents := least(g.balance_cents, app.order_due(o));
  if v_cents = 0 then raise exception 'This gift card is used up.' using errcode = '22023'; end if;
  v_move := app.gift_card_move(g.id, 'use', -v_cents, o.id, null);
  perform set_config('app.pay_method', 'gift_card', true);
  o := app.order_money_in(o.id, v_cents, 'gift:' || v_move, null);
  perform set_config('app.pay_method', '', true);
  insert into app.audit_log (actor, action, subject, detail) values ('customer', 'gift_card.used', g.id::text, jsonb_build_object('order', o.number, 'cents', v_cents));
  perform app.live_bump(array['gift_cards']);
  return jsonb_build_object('ok', true, 'order_id', o.id, 'paid_cents', v_cents, 'left_cents', g.balance_cents - v_cents, 'due_cents', app.order_due(o));
end $$;

/* What gift cards paid on an order and did not get back. */
create function app.order_gift_cents(p_order uuid) returns bigint
language sql stable security definer set search_path to 'pg_catalog', 'pg_temp' as $$
  select coalesce(sum(case kind when 'payment' then amount_cents when 'refund' then -amount_cents end), 0)::bigint from zil.payments where order_id = p_order and method = 'gift_card' $$;

/* Finance gives back what a gift card paid: to the card it came from (the last one first). `was` is what the page showed as
   refunded, so the same press twice gives back once. */
create function app.gift_card_back(p jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path to 'pg_catalog', 'pg_temp' as $$
declare o zil.orders; v_cents bigint; v_in bigint; v_left bigint; v_part bigint; r record; v_ref uuid := gen_random_uuid();
begin
  if not app.money_role_ok() then raise exception 'This is for Finance and Admin.' using errcode = '42501'; end if;
  if coalesce(p ->> 'id', '') !~ '^[0-9a-f-]{36}$' then raise exception 'That order does not exist.' using errcode = '22023'; end if;
  if app.amount_text(p ->> 'amount') !~ '^[0-9]{1,7}([.][0-9]{1,2})?$' then raise exception 'Give the amount in dollars, like 25.00.' using errcode = '22023'; end if;
  v_cents := round(app.amount_text(p ->> 'amount')::numeric * 100)::bigint;
  if v_cents <= 0 then raise exception 'Give the amount in dollars, like 25.00.' using errcode = '22023'; end if;
  select * into o from zil.orders where id = (p ->> 'id')::uuid for update;
  if o.id is null then raise exception 'That order does not exist.' using errcode = '22023'; end if;
  v_in := app.order_gift_cents(o.id);
  if coalesce(p ->> 'was', '') <> v_in::text then raise exception 'This order changed since you opened the page. Load it again and look before you give money back.' using errcode = '22023'; end if;
  if v_cents > v_in then raise exception 'At most % was paid by gift card and did not go back yet.', app.money(v_in) using errcode = '22023'; end if;
  v_left := v_cents;
  for r in select g.id, g.number, -sum(m.cents) as used from zil.gift_card_moves m join zil.gift_cards g on g.id = m.card_id where m.order_id = o.id group by g.id, g.number having sum(m.cents) < 0 order by max(m.at) desc, g.id loop
    exit when v_left = 0;
    perform 1 from zil.gift_cards where id = r.id for update;
    v_part := least(r.used, v_left); v_left := v_left - v_part;
    update zil.gift_cards set status = 'active' where id = r.id and status = 'void';
    perform app.gift_card_move(r.id, 'back', v_part, o.id, p_staff);
  end loop;
  if v_left > 0 then raise exception 'The gift cards of this order do not add up. Ask an Admin to look at it.' using errcode = '22023'; end if;
  o := app.order_refunded(o.id, v_cents, 'gift_card', 'gift_back:' || v_ref, p_staff);
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'order.gift_card_back', o.id::text, jsonb_build_object('amount_cents', v_cents));
  perform app.live_bump(array['gift_cards']);
  return jsonb_build_object('ok', true, 'message', app.money(v_cents) || ' is back on the gift card. The same code works again.');
end $$;

/* One e-Transfer pays one thing. The bank writes its reference with letters and numbers only, a person may type a space or a dash. */
create function app.etransfer_ref(p text) returns text language sql immutable set search_path to '' as $$ select pg_catalog.upper(pg_catalog.regexp_replace(coalesce(p, ''), '[^A-Za-z0-9]', '', 'g')) $$;
/* The gift card that this e-Transfer paid. Whoever records the same reference at this moment waits for us. Ask it in a statement of its own. */
create function app.gift_card_of_ref(p_ref text) returns text
language plpgsql security definer set search_path to 'pg_catalog', 'pg_temp' as $$
begin
  perform pg_advisory_xact_lock(hashtext('etransfer:' || app.etransfer_ref(p_ref)));
  return (select g.number from zil.gift_cards g where app.etransfer_ref(substr(g.pay_ref, 11)) = app.etransfer_ref(p_ref) limit 1);
end $$;

/* The staff page. */
create function app.gift_cards_staff(p jsonb) returns jsonb
language plpgsql stable security definer set search_path to 'pg_catalog', 'pg_temp' as $$
declare v_show text := coalesce(nullif(p ->> 'show', ''), 'open'); v_q text := nullif(lower(btrim(p ->> 'q')), '');
begin
  if not (app.money_role_ok() or app.staff_role_in(array['support'])) then raise exception 'This is for Finance, Support and Admin.' using errcode = '42501'; end if;
  return jsonb_build_object('enabled', (app.gift_cards_public() ->> 'enabled')::boolean, 'owed_cents', (select coalesce(sum(balance_cents), 0) from zil.gift_cards), 'waiting', (select count(*) from zil.gift_cards where status = 'waiting'),
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'number', g.number, 'status', g.status, 'cents', g.cents, 'balance_cents', g.balance_cents, 'buyer_name', g.buyer_name, 'buyer_email', g.buyer_email, 'for_name', g.for_name, 'for_email', g.for_email,
        'message', g.message, 'send_on', g.send_on, 'said_at', g.said_at, 'paid_at', g.paid_at, 'sent_at', g.sent_at, 'code_end', g.code_end, 'trouble', g.trouble, 'created_at', g.created_at,
        'answer', case when g.status in ('waiting', 'cancelled') and app.money_role_ok() then app.gift_card_answer(g.token) end, 'pay_ref', case when app.money_role_ok() then substr(g.pay_ref, 11) end,
        'moves', (select coalesce(jsonb_agg(jsonb_build_object('kind', m.kind, 'cents', m.cents, 'at', m.at, 'order_id', m.order_id, 'order', o.number, 'by', s.name, 'note', m.note) order by m.at, m.id), '[]')
                    from zil.gift_card_moves m left join zil.orders o on o.id = m.order_id left join app.staff s on s.id = m.staff_id where m.card_id = g.id)) order by g.created_at desc), '[]')
      from (select * from zil.gift_cards g where case when p ->> 'on' ~ '^[0-9a-f-]{36}$' then g.id = (p ->> 'on')::uuid
                when v_q is not null then position(v_q in lower(concat_ws(' ', g.number, g.buyer_name, g.buyer_email, g.for_name, g.for_email, g.code_end))) > 0
                when v_show = 'open' then g.status = 'waiting' or g.status = 'active' and g.balance_cents > 0 else true end order by g.created_at desc limit 100) g));
end $$;

/* What staff do with a card. paid and void: Finance and Admin. The rest also Support. */
create function app.gift_card_do(p jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path to 'pg_catalog', 'pg_temp' as $$
declare g zil.gift_cards; v_do text := p ->> 'do'; v_key text := 'etransfer:' || upper(regexp_replace(coalesce(p ->> 'reference', ''), '\s+', '', 'g')); v_ref text := app.etransfer_ref(p ->> 'reference'); v_got bigint; v_other text; v_why text := nullif(btrim(coalesce(p ->> 'reason', '')), ''); v_mail text; v_say text;
begin
  if not (app.money_role_ok() or v_do in ('resend', 'email', 'cancel') and app.staff_role_in(array['support'])) then raise exception 'This is for Finance and Admin.' using errcode = '42501'; end if;
  if v_do = 'paid' then perform pg_advisory_xact_lock(hashtext('app.bank_receipt')); end if;   -- the bank's emails first, as everywhere
  select * into g from zil.gift_cards where id::text = p ->> 'id' for update;
  if g.id is null then raise exception 'That gift card does not exist.' using errcode = '22023'; end if;
  if v_do = 'paid' then
    if g.status not in ('waiting', 'cancelled') then raise exception 'This gift card is paid already.' using errcode = '22023'; end if;
    if coalesce(p ->> 'accepted', '') not in ('on', 'true') then raise exception 'Accept the e-Transfer first. Then tick that the money is in the bank account.' using errcode = '22023'; end if;
    if char_length(v_key) not between 13 and 70 then raise exception 'Write the e-Transfer reference (3 to 60 characters).' using errcode = '22023'; end if;
    v_other := app.gift_card_of_ref(v_ref);
    if v_other is null then
      select x.number into v_other from zil.payments y join zil.orders x on x.id = y.order_id where y.stripe_ref in (v_key, 'etransfer:' || v_ref)
        union all select x.number from zil.extra_payments y join zil.orders x on x.id = y.order_id where y.stripe_ref in (v_key, 'etransfer:' || v_ref)
        union all select c.number from zil.shop_charge_takes y join zil.shop_charges c on c.id = y.charge_id where y.reference in (v_key, 'etransfer:' || v_ref) limit 1;
    end if;
    if v_other is not null then raise exception 'That e-Transfer is already recorded on %.', case when v_other like 'GC-%' then 'gift card ' when v_other like 'FEE-%' then 'charge ' else 'order ' end || v_other using errcode = '22023'; end if;
    select b.amount_cents into v_got from app.bank_receipt b where b.bank_reference = v_ref and b.verified and b.amount_cents < g.cents;
    if found then raise exception 'The bank email of that e-Transfer says %, and this card is %. Ask the buyer for the rest first.', app.money(v_got), app.money(g.cents) using errcode = '22023'; end if;
    update zil.gift_cards set status = 'active', pay_ref = v_key, paid_at = now(), paid_by = p_staff where id = g.id;
    perform app.gift_card_move(g.id, 'issue', g.cents, null, p_staff);
    -- the bank's own email about this e-Transfer is settled with it
    perform app._bank_pair(b.id) from app.bank_receipt b where b.status = 'new' and b.bank_reference = v_ref;
    update app.todo set done_at = now() where source = 'gift_card:' || g.id and done_at is null;
    perform app.email_enqueue('customer_gift_card_paid', g.buyer_email, jsonb_build_object('first_name', split_part(g.buyer_name, ' ', 1), 'number', g.number, 'amount', app.money(g.cents), 'for_name', g.for_name,
      'send_on', case when g.send_on > app.today() then to_char(g.send_on, 'FMMonth FMDD, YYYY') end), 'transactional', 'gift_paid:' || g.id);
    v_say := case when g.send_on > app.today() then 'Recorded. The card is sent on ' || to_char(g.send_on, 'FMMonth FMDD') || '.' else 'Recorded. The card is on its way by email.' end;
  elsif v_do = 'cancel' then
    if g.status <> 'waiting' then raise exception 'Only a card that is not paid can be cancelled here.' using errcode = '22023'; end if;
    update zil.gift_cards set status = 'cancelled', updated_at = now() where id = g.id;
    update app.todo set done_at = now() where source = 'gift_card:' || g.id and done_at is null;
    v_say := 'Cancelled. The buyer is not emailed.';
  elsif v_do in ('resend', 'email') then
    if g.status = 'void' or g.status = 'cancelled' or g.status = 'active' and g.balance_cents = 0 then raise exception 'There is nothing on this card, so it is not sent.' using errcode = '22023'; end if;
    if v_do = 'email' then
      v_mail := app.email_norm(p ->> 'email');
      if coalesce(v_mail, '') !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' then raise exception 'Enter the email of the person who gets it.' using errcode = '22023'; end if;
      update zil.gift_cards set for_email = v_mail where id = g.id;
    elsif g.status <> 'active' or g.code_hash is null and g.trouble is null then raise exception 'This card was not sent yet. It goes by itself when it is paid and its day comes.' using errcode = '22023'; end if;
    -- a new code is made with the next email, and the old one stops here
    update zil.gift_cards set code_hash = null, code_end = null, sent_at = null, trouble = null, send_on = case when g.sent_at is not null then null else send_on end, updated_at = now() where id = g.id;
    update app.todo set done_at = now() where source = 'gift_mail:' || g.id and done_at is null;
    v_say := case when g.sent_at is not null then 'A new code is on its way. The old code stopped.' else 'Saved. The card goes to ' || coalesce(v_mail, g.for_email) || '.' end;
  elsif v_do = 'void' then
    if g.status <> 'active' or g.balance_cents = 0 then raise exception 'There is nothing on this card to take back.' using errcode = '22023'; end if;
    if char_length(coalesce(v_why, '')) not between 5 and 300 then raise exception 'Say why the card is taken back.' using errcode = '22023'; end if;
    if coalesce(p ->> 'sent', '') not in ('on', 'true') then raise exception 'Send the money back from the bank first, or make sure it never arrived. Then tick the box.' using errcode = '22023'; end if;
    perform app.gift_card_move(g.id, 'void', -g.balance_cents, null, p_staff, v_why);
    update zil.gift_cards set status = 'void', updated_at = now() where id = g.id;
    v_say := 'Taken back. ' || app.money(g.balance_cents) || ' is off the card and out of the books, and its code stopped.';
  else raise exception 'That action is not available.' using errcode = '22023';
  end if;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'gift_card.' || v_do, g.id::text, jsonb_strip_nulls(jsonb_build_object('number', g.number, 'reason', v_why, 'cents', case when v_do in ('paid', 'void') then case v_do when 'paid' then g.cents else g.balance_cents end end)));
  perform app.activity_add('changed', 'gift_card', g.id::text, 'Gift card ' || g.number || ': ' || case v_do when 'paid' then app.money(g.cents) || ' received' when 'cancel' then 'cancelled' when 'resend' then 'sent again with a new code' when 'email' then 'another email address' else 'taken back, ' || v_why end, '/staff/gift-cards?on=' || g.id, p_staff);
  perform app.live_bump(array['gift_cards', 'money', 'todos']);
  return jsonb_build_object('ok', true, 'message', v_say);
end $$;

-- an e-Transfer that paid a gift card does not pay an order too
select pg_temp.patch_fn('app.order_payment(jsonb, uuid)'::regprocedure, $o$  if v_other is not null then$o$, $n$  if v_other is null and v_do = 'payment' then v_other := app.gift_card_of_ref(v_ref); end if;
  if v_other is not null then$n$);
-- nor from the bank's email
select pg_temp.patch_fn('app._bank_record(text, bigint, date, text, uuid)'::regprocedure, $o$  o := app.order_money_in(o.id, p_amount_cents$o$, $n$  if p_bank_reference is not null and app.gift_card_of_ref(p_bank_reference) is not null then raise exception 'That e-Transfer is already recorded on gift card %.', app.gift_card_of_ref(p_bank_reference) using errcode = '22023'; end if;
  o := app.order_money_in(o.id, p_amount_cents$n$);
-- nor a charge of a print shop
select pg_temp.patch_fn('app.shop_charge_act(jsonb, uuid)'::regprocedure, $o$    if exists (select 1 from zil.shop_charge_takes where reference = v_key)$o$, $n$    if app.gift_card_of_ref(v_ref) is not null or exists (select 1 from zil.shop_charge_takes where reference = v_key)$n$);
-- a card that is paid is a payment by hand: its bank email, now or later, is settled with it and never waits for an order
select pg_temp.patch_fn('app._bank_paid(date)'::regprocedure, $o$  union all
  select 'order:' || o.id, o.number, array_remove(array[o.customer_name, c.name], null), x.amount_cents,$o$, $n$  union all
  select 'gift:' || g.id, g.number, array[g.buyer_name], g.cents, (g.paid_at at time zone 'America/Toronto')::date, substring(g.pay_ref from '^etransfer:([^a-z]+)$'), 'gift:' || g.id
    from zil.gift_cards g where g.pay_ref is not null and g.paid_at >= p_since::timestamp at time zone 'America/Toronto'
  union all
  select 'order:' || o.id, o.number, array_remove(array[o.customer_name, c.name], null), x.amount_cents,$n$);
select pg_temp.patch_fn('app.order_payment(jsonb, uuid)'::regprocedure, $o$'That e-Transfer is already recorded on order %.', v_other$o$, $n$'That e-Transfer is already recorded on %.', case when v_other like 'GC-%' then 'gift card ' else 'order ' end || v_other$n$);
select pg_temp.patch_fn('app.order_detail(uuid)'::regprocedure, $o$    'extra_payments', (select$o$, $n$    'gift_cents', app.order_gift_cents(o.id),
    'extra_payments', (select$n$);
-- a part that went back is off the refund a cancelled order waits for, whichever way it went
select pg_temp.patch_fn('app.order_refunded(uuid, bigint, text, text, uuid)'::regprocedure, $o$  perform app.order_credit_todo(o);$o$, $n$  update app.todo t set done_at = case when x.c <= p_amount then now() end, title = case when x.c <= p_amount then t.title else 'Refund ' || app.money(x.c - p_amount) || ' on cancelled order ' || o.number end
    from (select k.id, round(replace(substring(k.title from '^Refund [$]([0-9,.]+) '), ',', '')::numeric * 100)::bigint c from app.todo k where k.source = 'order_refund:' || o.id and k.done_at is null and k.title ~ '^Refund [$]') x where t.id = x.id;
  perform app.order_credit_todo(o);$n$);
-- the To dos about a refund say where the gift card's part goes
select pg_temp.patch_fn('app.order_cancel_refund()'::regprocedure, $o$Send an e-Transfer back, then record it on the order.'$o$, $n$Send an e-Transfer back, then record it on the order.' || case when app.order_gift_cents(new.id) > 0 then ' What a gift card paid goes back to the card, on the order.' else '' end$n$);
select pg_temp.patch_fn('app.order_credit_todo(zil.orders)'::regprocedure, $o$this closes by itself when the refund is recorded.'$o$, $n$this closes by itself when the refund is recorded.' || case when app.order_gift_cents(o.id) > 0 then ' What a gift card paid goes back to the card, on the order.' else '' end$n$);
-- the email with a code is emptied once it is sent
select pg_temp.patch_fn('app.outbox_result(uuid, text, text, text, text, timestamp with time zone)'::regprocedure, $o$template like 'document\_%'$o$, $n$(template like 'document\_%' or template = 'customer_gift_card')$n$);
select pg_temp.patch_fn('app.notify_class(text)'::regprocedure, $o$t like 'customer_payment\_%' or$o$, $n$t like 'customer_payment\_%' or t like 'customer_gift\_%' or$n$);
-- the money the hub reads: what gift cards paid is its own line
select pg_temp.patch_fn('app.internal_money_summary(date, date)'::regprocedure, $o$coalesce(sum(p.amount_cents) filter (where p.kind = 'refund'), 0)::bigint as refunds,$o$, $n$coalesce(sum(p.amount_cents) filter (where p.kind = 'payment' and p.method = 'gift_card'), 0)::bigint as gift, coalesce(sum(p.amount_cents) filter (where p.kind = 'refund'), 0)::bigint as refunds,$n$);
select pg_temp.patch_fn('app.internal_money_summary(date, date)'::regprocedure, $o$'etransfer', s.other)$o$, $n$'etransfer', s.other - s.gift) || case when s.gift > 0 then jsonb_build_object('gift_card', s.gift) else '{}'::jsonb end$n$);
-- the books: a card sold is owed, a card used pays the order from what is owed
select pg_temp.patch_fn('app.ledger_sweep(integer)'::regprocedure, $o$case when xy.method = 'card' then '1000' else '1010' end;$o$, $n$case xy.method when 'card' then '1000' when 'gift_card' then '2450' else '1010' end;$n$);
select pg_temp.patch_fn('app.ledger_sweep(integer)'::regprocedure, $o$case when xy.method = 'card' then 'Card payment for order ' else$o$, $n$case xy.method when 'card' then 'Card payment for order ' when 'gift_card' then 'Gift card used on order ' else$n$);
select pg_temp.patch_fn('app.ledger_sweep(integer)'::regprocedure, $o$    union all select 'payback:' || y.id, 25,$o$, $n$    union all select 'gift:' || m.id, 27, m.id::text from zil.gift_card_moves m where m.kind in ('issue', 'void') and not exists (select 1 from j where source_key = 'gift:' || m.id)
    union all select 'payback:' || y.id, 25,$n$);
select pg_temp.patch_fn('app.ledger_sweep(integer)'::regprocedure, $o$        when 22, 23 then$o$, $n$        when 27 then
          perform app.ledger_post(r.k, case when m.kind = 'issue' then 'payment' else 'refund' end, app.ledger_day(m.at), g.number, case when m.kind = 'issue' then 'Gift card sold ' else 'Gift card taken back ' end || g.number,
            jsonb_build_array(jsonb_build_object('a', '1010', 'cents', m.cents), jsonb_build_object('a', '2450', 'cents', -m.cents))) from zil.gift_card_moves m join zil.gift_cards g on g.id = m.card_id where m.id = r.i::uuid;
        when 22, 23 then$n$);
-- a new sign-in email or a joined account takes the cards along; a removed account leaves no name or address behind
select pg_temp.patch_fn('app.customer_mail_move(text, text, uuid)'::regprocedure, $o$  delete from zil.sign_in_tokens where email = p_from;$o$, $n$  update zil.gift_cards set buyer_email = p_to where buyer_email = p_from;
  update zil.gift_cards set for_email = p_to where for_email = p_from;
  delete from zil.sign_in_tokens where email = p_from;$n$);
select pg_temp.patch_fn('app.customer_remove(jsonb, uuid)'::regprocedure, $o$  delete from zil.product_news_send where email = c.email;$o$, $n$  delete from zil.product_news_send where email = c.email;
  update zil.gift_cards set status = 'cancelled' where status = 'waiting' and buyer_email = any (v_mails);
  update zil.gift_cards set buyer_name = 'Removed', buyer_email = 'removed@agents.invalid' where buyer_email = any (v_mails);
  -- a card that was not sent yet still has to reach them; one that was sent works by its code alone
  update zil.gift_cards set for_name = null, for_email = 'removed@agents.invalid', message = null where for_email = any (v_mails) and (sent_at is not null or status <> 'active');$n$);
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    when 'staff_do:customer_merge' then$o$, $n$    when 'staff_read:gift_cards' then return app.gift_cards_staff(p);
    when 'staff_do:gift_card' then return app.gift_card_do(p, p_staff);
    when 'staff_do:gift_card_back' then return app.gift_card_back(p, p_staff);
    when 'staff_do:customer_merge' then$n$);

revoke all on function app.gift_card_move(uuid, text, bigint, uuid, uuid, text), app.gift_cards_public(), app.gift_card_answer(text), app.gift_card_request(jsonb), app.gift_card_by_token(text), app.gift_card_said(text), app.gift_cards_due(), app.gift_card_deliver(uuid, text, text, text, text, text),
  app.gift_card_balance(text), app.pay_method(), app.pay_by(text), app.pay_name(text), app.gift_card_pay(text, text), app.order_gift_cents(uuid), app.gift_card_back(jsonb, uuid), app.gift_cards_staff(jsonb), app.gift_card_do(jsonb, uuid), app.etransfer_ref(text), app.gift_card_of_ref(text) from public, anon, authenticated, service_role;
grant execute on function app.gift_cards_public(), app.gift_card_request(jsonb), app.gift_card_by_token(text), app.gift_card_said(text), app.gift_cards_due(), app.gift_card_deliver(uuid, text, text, text, text, text), app.gift_card_balance(text), app.gift_card_pay(text, text) to service_role;
update app.schema_marker set version = 244, applied_at = now();
