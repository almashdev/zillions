-- Put at the top of any migration that changes a function in place. Migrations are history (spec section 4): an applied
-- migration is never edited, so a change to a function is a new migration that wraps or patches it. patch_fn stops the
-- migration when the old text is not found, so a change another migration made to the same function is noticed instead
-- of overwritten.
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

-- A new function that must be callable by the same roles as the one it replaces.
create function pg_temp.copy_grants(p_new regprocedure, p_old regprocedure) returns void
language plpgsql as $$
declare g text;
begin
  execute format('revoke all on function %s from public, anon, authenticated', p_new);
  foreach g in array array['anon', 'authenticated', 'service_role'] loop
    if has_function_privilege(g, p_old, 'execute') then execute format('grant execute on function %s to %I', p_new, g); end if;
  end loop;
end $$;

-- 0022: what the reference platform's release 44 changed that applies to Zillions (ported in shape from carmacars 2790:
-- Sales reads only their own leads, two restrictive policies; here the door's read models and the hub's list, since staff
-- reach the data only through the door). A Sales person sees the leads they own and the open pool they may take ("Take
-- this lead"), never a lead someone else owns, and takes a lead only for themselves. Calls go out on the shared line in
-- the hub's browser phone (kit 0.1.4 requestHubCall): lead_call reads the number on the server.

create function app.lead_seen(p_owner uuid) returns boolean language sql stable set search_path = '' as $$
  select current_setting('app.staff_role', true) is distinct from 'sales' or p_owner is null or p_owner = nullif(current_setting('app.staff_id', true), '')::uuid $$;

select pg_temp.patch_fn('app.leads_list(jsonb)'::regprocedure, $o$and (nullif(p ->> 'kind', '') is null or x.kind = p ->> 'kind')$o$,
  $n$and (nullif(p ->> 'kind', '') is null or x.kind = p ->> 'kind') and app.lead_seen(x.owner_id)$n$);
select pg_temp.patch_fn('app.lead_detail(uuid)'::regprocedure, $o$from app.lead l where l.id = p_id $o$, $n$from app.lead l where l.id = p_id and app.lead_seen(l.owner_id) $n$);
select pg_temp.patch_fn('app.lead_assign(uuid,uuid,uuid)'::regprocedure,
  $o$  update app.lead set owner_id = p_owner, assigned_at$o$,
  $n$  if current_setting('app.staff_role', true) = 'sales' and (p_owner is distinct from p_by
     or not exists (select 1 from app.lead where id = p_lead and (owner_id is null or owner_id = p_by))) then
    raise exception 'Sales take an open lead for themselves; an Admin gives leads to others.' using errcode = '42501';
  end if;
  update app.lead set owner_id = p_owner, assigned_at$n$);
select pg_temp.patch_fn('app.lead_note(uuid,text,uuid)'::regprocedure,
  $o$  if coalesce(length(trim(p_note)), 0) = 0 then$o$,
  $n$  if not exists (select 1 from app.lead where id = p_lead and app.lead_seen(owner_id)) then raise exception 'That lead does not exist.' using errcode = '22023'; end if;
  if coalesce(length(trim(p_note)), 0) = 0 then$n$);
select pg_temp.patch_fn('app.lead_status(uuid,text,uuid)'::regprocedure,
  $o$last_contact_at = case when p_status = 'contacted' then now() else last_contact_at end where id = p_lead;$o$,
  $n$last_contact_at = case when p_status = 'contacted' then now() else last_contact_at end where id = p_lead and app.lead_seen(owner_id);$n$);

-- The hub reads leads for the person looking: a Sales actor gets their own and the open pool.
create function app.internal_leads_for(p_limit integer, p_before timestamptz, p_before_id uuid, p_only_owner uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'created_at', l.created_at, 'status', l.status, 'source', l.source, 'name', l.name, 'has_email', l.email is not null,
      'has_phone', l.phone is not null, 'assignee_staff_id', l.owner_id, 'last_contact_at', l.last_contact_at, 'next_step', l.next_step, 'value_cents', l.value_cents,
      'currency', case when l.value_cents is not null then 'CAD' end, 'customer_id', l.customer_id, 'url', '/staff/leads/' || l.id) order by l.created_at desc, l.id desc), '[]'::jsonb)
  from (select * from app.lead x where (p_before is null or (x.created_at, x.id) < (p_before, p_before_id))
          and (p_only_owner is null or x.owner_id is null or x.owner_id = p_only_owner)
        order by x.created_at desc, x.id desc limit p_limit) l $$;

-- A Call: the number of a lead the person owns (Admin and Support: any they see), read on the server.
create function app.lead_call(p_lead uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare l app.lead;
begin
  select * into l from app.lead where id = p_lead and app.lead_seen(owner_id);
  if l.id is null then raise exception 'That lead does not exist.' using errcode = '22023'; end if;
  if current_setting('app.staff_role', true) = 'sales' and l.owner_id is distinct from nullif(current_setting('app.staff_id', true), '')::uuid then
    raise exception 'Take the lead first, then call.' using errcode = '22023';
  end if;
  if l.phone is null then raise exception 'There is no phone number to call.' using errcode = '22023'; end if;
  return jsonb_build_object('phone', l.phone, 'name', l.name, 'about', jsonb_build_object('kind', 'lead', 'id', l.id));
end $$;
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$    when 'staff_read:lead' then return app.lead_detail((p ->> 'id')::uuid);$o$,
  $n$    when 'staff_read:lead' then return app.lead_detail((p ->> 'id')::uuid);
    when 'staff_read:lead_call' then return app.lead_call((p ->> 'id')::uuid);$n$);

revoke all on function app.lead_seen(uuid), app.internal_leads_for(integer, timestamptz, uuid, uuid), app.lead_call(uuid) from public, anon, authenticated;
grant execute on function app.internal_leads_for(integer, timestamptz, uuid, uuid), app.lead_call(uuid) to service_role;
update app.schema_marker set version = 22, applied_at = now();
