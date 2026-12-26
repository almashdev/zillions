-- 0160: each person's sort of each list, and late and unpaid orders on Today, each with its own list (almash REQ-112).
-- The first part is @almash/kit sql/list-sorts.sql.tmpl as it is. Tests: db/tests/99_zzzzzzzz_list_sorts.sql.
-- The sort each person chose for each list (kit list, REQ-112; reference platform REQ-1336). Apply after platform.sql.tmpl.
-- No placeholders. p_person is the id of the signed-in person, which the server reads from the session, never from the browser.
create table app.list_sort (
  person text not null check (char_length(person) between 1 and 80),
  list   text not null check (list ~ '^[a-z0-9-]{2,60}$'),
  sort   text not null check (sort in ('newest', 'oldest', 'az', 'usual')),
  at     timestamptz not null default now(),
  primary key (person, list)
);
alter table app.list_sort enable row level security;
revoke all on app.list_sort from public, anon, authenticated, service_role;
grant select on app.list_sort to service_role;

create function app.list_sorts(p_person text) returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_object_agg(list, sort), '{}'::jsonb) from app.list_sort where person = p_person $$;

-- At most 300 lists a person: a new one past that takes the place of the oldest.
create function app.list_sort_save(p_person text, p_list text, p_sort text) returns void
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  insert into app.list_sort (person, list, sort) values (p_person, p_list, p_sort)
    on conflict (person, list) do update set sort = excluded.sort, at = now();
  delete from app.list_sort where person = p_person and list in
    (select list from app.list_sort where person = p_person order by at desc, list offset 300);
end $$;

revoke all on function app.list_sorts(text), app.list_sort_save(text, text, text) from public, anon, authenticated;
grant execute on function app.list_sorts(text), app.list_sort_save(text, text, text) to service_role;
-- this site reaches a table only through functions (db/tests/01_rls.sql)
revoke select on app.list_sort from service_role;

-- ================================================================ late and unpaid orders
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- Late: paid, not shipped yet, and the delivery date has passed (the rule the board had).
create function app.order_late(o zil.orders) returns boolean language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce(o.status in ('paid', 'in_production') and o.expected_to < (now() at time zone 'America/Toronto')::date, false) $$;
-- Unpaid: money is owed on an order the customer committed to: an e-Transfer, an approved quote, a part paid, or work that went on.
-- A card checkout that somebody left is not one of them: it stays under Waiting for payment.
create function app.order_unpaid(o zil.orders) returns boolean language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select o.total_cents > o.paid_cents and (o.status in ('paid', 'in_production', 'shipped', 'delivered')
    or o.status = 'new' and (o.paid_cents > 0 or exists (select 1 from zil.order_events e where e.order_id = o.id and e.kind = 'etransfer_told') or exists (select 1 from zil.quotes q where q.order_id = o.id))) $$;
revoke all on function app.order_late(zil.orders), app.order_unpaid(zil.orders) from public, anon, authenticated;

select pg_temp.patch_fn('app.orders_board()'::regprocedure, $o$x.status in ('paid', 'in_production') and x.expected_to < (now() at time zone 'America/Toronto')::date as late$o$, 'app.order_late(x) as late');
select pg_temp.patch_fn('app.orders_list(jsonb)'::regprocedure, $o$or x.status = p ->> 'status')$o$,
  $n$or x.status = p ->> 'status' or p ->> 'status' = 'late' and app.order_late(x) or p ->> 'status' = 'unpaid' and app.order_unpaid(x))$n$);
select pg_temp.patch_fn('app.staff_today(uuid)'::regprocedure, $o$
           || jsonb_build_object('k', 'Late orders', 'n', (select count(*) from jsonb_array_elements(b) x where (x ->> 'late')::boolean), 'url', '/staff/orders?view=board', 'now', true)$o$, '');
select pg_temp.patch_fn('app.staff_today(uuid)'::regprocedure, $o$  return jsonb_build_object('queues',$o$,
$n$  if v_role in ('admin', 'production', 'support', 'sales') then
    q := q || jsonb_build_object('k', 'Late orders', 'n', (select count(*) from zil.orders o where app.order_late(o)), 'url', '/staff/orders?status=late', 'now', true);
  end if;
  if v_role in ('admin', 'finance', 'support', 'sales') then
    q := q || jsonb_build_object('k', 'Unpaid orders', 'n', (select count(*) from zil.orders o where app.order_unpaid(o)), 'url', '/staff/orders?status=unpaid', 'now', false);
  end if;
  return jsonb_build_object('queues',$n$);

update app.schema_marker set version = 160, applied_at = now();
