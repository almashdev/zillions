-- 0234 Staff lists stay fast with years of work in them (REQ-156, failed-page-told).
-- Measured on a made-up database with 20,000 orders, 20,000 leads and 20,000 conversations. Each change gives the same answer as before:
-- a cheap condition goes before the rule that is asked for every row, and what is looked up often has an index.
-- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzz_fast_lists.sql (the same rows, and no rule asked for a row that cannot match)
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- every To do that closes by itself is found by its source
create index todo_source on app.todo (source) where source is not null;
create index orders_paid_at on zil.orders (paid_at) where paid_at is not null;
create index orders_invoiced on zil.orders ((coalesce(paid_at, created_at)) desc, id desc) where status <> 'new';
create index notification_outbox_failed on app.notification_outbox (created_at) where status = 'failed';
create index alert_staff_all on app.alert (staff_id, created_at desc, id desc);

-- ---- orders: late and unpaid ------------------------------------------------------------------------------------------------------------
-- app.order_late and app.order_unpaid stay the rule; an order that is done is not asked about
select pg_temp.patch_fn('app.orders_list(jsonb)'::regprocedure, $o$p ->> 'status' = 'late' and app.order_late(x) or p ->> 'status' = 'unpaid' and app.order_unpaid(x)$o$,
  $n$p ->> 'status' = 'late' and x.status in ('paid', 'in_production') and x.expected_to < app.today() and app.order_late(x) or p ->> 'status' = 'unpaid' and x.total_cents > x.paid_cents and app.order_unpaid(x)$n$);
select pg_temp.patch_fn('app.staff_today(uuid)'::regprocedure, $o$from zil.orders o where app.order_late(o))$o$, $n$from zil.orders o where o.status in ('paid', 'in_production') and o.expected_to < v_today and app.order_late(o))$n$);
select pg_temp.patch_fn('app.staff_today(uuid)'::regprocedure, $o$from zil.orders o where app.order_unpaid(o))$o$, $n$from zil.orders o where o.total_cents > o.paid_cents and app.order_unpaid(o))$n$);

-- ---- data checks: only people with an open order -------------------------------------------------------------------------------------------
-- the checks ran for every customer before the open orders were looked at
select pg_temp.patch_fn('app.data_checks_view()'::regprocedure, $o$from zil.customers c cross join lateral$o$,
  $n$from (select x.* from zil.customers x where x.id in (select o.customer_id from zil.orders o where o.status in ('paid', 'in_production')) offset 0) c cross join lateral$n$);

-- ---- the inbox ---------------------------------------------------------------------------------------------------------------------------------------
-- "thanks" and "ok" end a conversation. The first word decides for nearly every message, so the whole text is read only when it can be one
create or replace function app.message_is_closing(p_body text) returns boolean
language sql immutable set search_path = pg_catalog as $$
  select case when left(regexp_replace(p_body, '^[^[:alnum:]]+', ''), 200) !~* '^($|ok|k|alright|all|great|perfect|cool|awesome|got|sounds|no|thank|thx|ty|so|a|very|will|bye|have)' then false else
    lower(regexp_replace(coalesce(p_body, ''), '[^[:alnum:]]+', ' ', 'g')) ~
    '^ *((ok|okay|k|kk|alright|all right|great|perfect|cool|awesome|got it|sounds good|no problem|thanks|thank you|thank u|thx|ty|so much|a lot|very much|will do|bye|have a (good|great|nice) (day|night|one)) *)+$' end $$;
-- asked several times for each conversation: without a setting of its own it becomes part of the query
alter function app._inbox_is_person(text) reset search_path;

update app.schema_marker set version = 234, applied_at = now();
