-- The hub's Today and Reports read open_leads, open_orders and unanswered. Zillions sent leads_new and orders_open only, so the hub showed
-- no counts for it (REQ-142). The old names stay. Open: a lead nobody has won, lost or set aside. Unanswered: still new after an hour.
create or replace function app.internal_counts() returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('leads_new', l.fresh, 'leads_unassigned', l.unassigned, 'open_leads', l.open, 'unanswered', l.unanswered,
    'orders_open', o.open, 'open_orders', o.open, 'todos_open', (select count(*) from app.todo where done_at is null),
    'alerts_open', (select count(distinct (code, url)) from app.alert where read_at is null))
    from (select count(*) filter (where status = 'new') as fresh, count(*) filter (where status = 'new' and owner_id is null) as unassigned,
                 count(*) as open, count(*) filter (where status = 'new' and created_at < now() - interval '1 hour') as unanswered
            from app.lead where status in ('new', 'contacted')) l,
         (select count(*) as open from zil.orders where status in ('paid', 'in_production', 'shipped')) o $$;

update app.schema_marker set version = 199, applied_at = now();
