-- R2, part 2: the customer list with the CSV import (the old site's admin page, rebuilt behind the door), and a quote
-- for a person who is not a lead yet (the old site's manual quotes). An imported person is a customer record and
-- nothing more: no marketing consent is written for them.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare
  d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then
    raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120);
  end if;
  execute replace(d, p_old, p_new);
end $$;

alter table zil.customers
  add column imported_at timestamptz,
  add column imported_by uuid references app.staff (id) on delete set null,
  add column notes text check (notes is null or length(notes) <= 2000);
create index customers_imported_by on zil.customers (imported_by);
create index customers_name_trgm on zil.customers using gin ((coalesce(name, '') || ' ' || email) public.gin_trgm_ops);

-- Staff read the customers, newest first, with a search over name, email and phone, and each person's orders in one query.
create function app.customers_list(p jsonb default '{}'::jsonb) returns jsonb
language sql stable security definer set search_path = '' as $$
  with f as (
    select c.* from zil.customers c
    where c.deleted_at is null
      and (nullif(trim(p ->> 'q'), '') is null or (coalesce(c.name, '') || ' ' || c.email) ilike '%' || replace(replace(trim(p ->> 'q'), '%', '\%'), '_', '\_') || '%'
           or (c.phone is not null and regexp_replace(trim(p ->> 'q'), '[^0-9]', '', 'g') <> '' and c.phone like '%' || regexp_replace(trim(p ->> 'q'), '[^0-9]', '', 'g') || '%'))
    order by c.created_at desc, c.id limit least(greatest(coalesce((p ->> 'limit')::integer, 100), 1), 500))
  select jsonb_build_object('total', (select count(*) from zil.customers where deleted_at is null),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'email', f.email, 'name', f.name, 'phone', f.phone, 'created_at', f.created_at, 'imported', f.imported_at is not null, 'notes', f.notes,
      'orders', coalesce(o.n, 0), 'paid_cents', coalesce(o.paid, 0), 'last_order_at', o.last_at) order by f.created_at desc, f.id)
      from f left join (select customer_id, count(*) as n, sum(paid_cents) as paid, max(created_at) as last_at from zil.orders where customer_id in (select id from f) group by customer_id) o on o.customer_id = f.id), '[]'::jsonb)) $$;

-- Import people from a spreadsheet: [{ email, name, phone, notes }], at most 2,000 a time. A known email updates the
-- empty fields only; a bad row is skipped and listed. No consent row is written: imported people are not marketing consent.
create function app.customers_import(p_rows jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare x jsonb; n integer := 0; v_new integer := 0; v_upd integer := 0; v_skip jsonb := '[]'::jsonb; v_email text; v_was boolean; v_id uuid;
begin
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) = 0 then raise exception 'The file has no rows.' using errcode = '22023'; end if;
  if jsonb_array_length(p_rows) > 2000 then raise exception 'Import at most 2,000 people at a time.' using errcode = '22023'; end if;
  for x in select value from jsonb_array_elements(p_rows) loop
    n := n + 1;
    v_email := lower(trim(coalesce(x ->> 'email', '')));
    if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(v_email) > 200 then
      if jsonb_array_length(v_skip) < 50 then v_skip := v_skip || jsonb_build_object('row', n, 'reason', 'no valid email address'); end if;
      continue;
    end if;
    v_was := exists (select 1 from zil.customers where email = v_email);
    v_id := app.customer_upsert(v_email, left(x ->> 'name', 120), x ->> 'phone');
    if v_was then
      update zil.customers set notes = coalesce(notes, nullif(left(trim(x ->> 'notes'), 2000), '')) where id = v_id;
      v_upd := v_upd + 1;
    else
      update zil.customers set imported_at = now(), imported_by = p_staff, notes = nullif(left(trim(x ->> 'notes'), 2000), '') where id = v_id;
      v_new := v_new + 1;
    end if;
  end loop;
  perform app.activity_add('imported', 'customer', p_staff::text, v_new || ' customers imported, ' || v_upd || ' already known', '/staff/customers', p_staff, (select name from app.staff where id = p_staff));
  return jsonb_build_object('ok', true, 'created', v_new, 'updated', v_upd, 'skipped', v_skip, 'skipped_count', n - v_new - v_upd);
end $$;

-- A quote for someone who is not a lead yet: p carries name and email (and phone) in place of a lead. The lead is made
-- here, owned by the staff member, so the quote has the same history and expiry path as any other.
select pg_temp.patch_fn('app.quote_save(jsonb, uuid)'::regprocedure, $o$  select * into l from app.lead where id = (p ->> 'lead')::uuid for update;$o$,
  $n$  if nullif(p ->> 'lead', '') is null then
    if lower(trim(coalesce(p ->> 'email', ''))) !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Enter the customer''s email address.' using errcode = '22023'; end if;
    if length(trim(coalesce(p ->> 'name', ''))) < 2 then raise exception 'Enter the customer''s name.' using errcode = '22023'; end if;
    insert into app.lead (name, email, phone, message, source, kind, detail, status, owner_id, assigned_at, brand_id)
    values (left(trim(p ->> 'name'), 120), lower(trim(p ->> 'email')), nullif(trim(p ->> 'phone'), ''), 'Quote started by staff.', 'staff', 'quote', '{}'::jsonb, 'contacted', p_staff, now(), 'zillions')
    returning * into l;
    p := p || jsonb_build_object('lead', l.id);
  end if;
  select * into l from app.lead where id = (p ->> 'lead')::uuid for update;$n$);

select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    else raise exception 'That action is not available.'$o$,
  $n$    when 'staff_read:customers' then return app.customers_list(p);
    when 'admin_do:customers_import' then return app.customers_import(p -> 'rows', p_staff);
    else raise exception 'That action is not available.'$n$);

revoke all on function app.customers_list(jsonb), app.customers_import(jsonb, uuid) from public, anon, authenticated;
grant execute on function app.customers_list(jsonb), app.customers_import(jsonb, uuid) to service_role;

update app.schema_marker set version = 18, applied_at = now();
