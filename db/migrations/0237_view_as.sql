-- 0237: "View as". An Admin opens the account of a customer or a print shop exactly as that person sees it, and can
-- change nothing there. The reason is asked for and kept, the view ends by itself after 30 minutes, and both the start
-- and the end stand in the record of changes. While it is open the website reads through a READ ONLY transaction, so
-- the database itself refuses every change (src/server/db.ts); nothing is sent to the customer about it.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

create table zil.customer_views (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references zil.customers(id) on delete cascade,
  staff_id uuid not null references app.staff(id),
  reason text not null check (char_length(reason) between 3 and 300),
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '30 minutes',
  ended_at timestamptz
);
create index customer_views_customer_idx on zil.customer_views (customer_id);
create index customer_views_staff_idx on zil.customer_views (staff_id);
alter table zil.customer_views enable row level security;
revoke all on zil.customer_views from public, anon, authenticated, service_role;

/* Opens a view. One at a time for each Admin: a new one ends the one before. */
create function app.view_as_start(p jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path to 'pg_catalog', 'pg_temp' as $$
declare c zil.customers; v_why text := btrim(coalesce(p ->> 'reason', ''));
begin
  select * into c from zil.customers where id = (p ->> 'id')::uuid and deleted_at is null;
  if c.id is null then raise exception 'That account is not there any more.' using errcode = '22023'; end if;
  if char_length(v_why) < 3 then raise exception 'Write why you open this account.' using errcode = '22023'; end if;
  update zil.customer_views set ended_at = now() where staff_id = p_staff and ended_at is null and expires_at > now();
  insert into zil.customer_views (customer_id, staff_id, reason, token_hash) values (c.id, p_staff, left(v_why, 300), p ->> 'token_hash');
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'customer.view_as', c.id::text, jsonb_build_object('reason', left(v_why, 300)));
  return jsonb_build_object('ok', true, 'shop', exists (select 1 from zil.print_shop_members m where m.email = c.email));
end $$;

/* Who is being viewed: only while the view is open and the person who opened it is still an active Admin. */
create function app.view_as(p_token_hash text) returns jsonb
language sql stable security definer set search_path to 'pg_catalog', 'pg_temp' as $$
  select jsonb_build_object('id', c.id, 'email', c.email, 'name', c.name, 'until', v.expires_at)
  from zil.customer_views v join zil.customers c on c.id = v.customer_id join app.staff s on s.id = v.staff_id
  where v.token_hash = p_token_hash and v.ended_at is null and v.expires_at > now() and c.deleted_at is null
    and s.active and s.suspended_at is null and (s.owner or s.role = 'admin') $$;

/* Ends a view and says whose account it was. Pressed twice, it changes nothing the second time. */
create function app.view_as_end(p_token_hash text) returns uuid
language plpgsql security definer set search_path to 'pg_catalog', 'pg_temp' as $$
declare v zil.customer_views;
begin
  update zil.customer_views set ended_at = now() where token_hash = p_token_hash and ended_at is null returning * into v;
  if v.id is not null then
    insert into app.audit_log (actor, action, subject, detail) values (v.staff_id::text, 'customer.view_as_ended', v.customer_id::text, '{}');
    return v.customer_id;
  end if;
  return (select customer_id from zil.customer_views where token_hash = p_token_hash);
end $$;

select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    when 'admin_do:customers_import' then$o$, $n$    when 'admin_do:view_as' then return app.view_as_start(p, p_staff);
    when 'admin_do:customers_import' then$n$);
revoke all on function app.view_as_start(jsonb, uuid), app.view_as(text), app.view_as_end(text) from public, anon, authenticated, service_role;
grant execute on function app.view_as(text), app.view_as_end(text) to service_role;
-- a friend code is made on the person's own first visit: a view cannot write one, so it shows that there is none yet
select pg_temp.patch_fn('app.customer_referral(uuid)'::regprocedure, $o$  if v_code is null then$o$, $n$  if v_code is null and current_setting('transaction_read_only') = 'on' then v_code := 'ZF...';
  elsif v_code is null then$n$);
update app.schema_marker set version = 237, applied_at = now();
