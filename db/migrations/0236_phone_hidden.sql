-- 0236 The phone number of a customer is hidden from who does not need it, and calls go through the shared line (REQ-157).
--   * Admin and Support see numbers. Sales, Production and Finance read "(416) ... 12": enough to know that it is the right one
--   * "Show the number" gives it for one record and writes down who asked. Sales: only of a lead they took, as with the call button
--   * the call button is on a customer and an order too. The number never reaches the browser for a call
--   * the database hides it on its way out, so the site, the app and the search answer the same
-- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzz_phone_hidden.sql
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

create function app._phone_sees(p_staff uuid) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select exists (select 1 from app.staff s where s.id = p_staff and (s.owner or s.role in ('admin', 'support'))) $$;
-- (416) ••• ••12. Anything that is no whole number goes too: what somebody typed may still be one
create function app.phone_hidden(p text) returns text language sql immutable set search_path = pg_catalog, pg_temp as $$
  select case when p is null or btrim(p) = '' then p when d ~ '^1?[2-9][0-9]{9}$' then '(' || left(right(d, 10), 3) || ') ••• ••' || right(d, 2) else '••• ••' || right(d, 2) end
    from (select regexp_replace(p, '\D', '', 'g') as d) x $$;
-- every phone in an answer, wherever it stands in it. A quotation mark inside a text is written \", so words never match
create function app._phones_out(p_staff uuid, v jsonb) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare t text := v::text; m text;
begin
  if v is null or app._phone_sees(p_staff) then return v; end if;
  for m in select distinct x[1] from regexp_matches(t, '(?<=")(?:customer_)?phone": "([^"\\]+)"', 'g') x loop
    t := replace(replace(t, '"phone": "' || m || '"', '"phone": "' || app.phone_hidden(m) || '"'), '"customer_phone": "' || m || '"', '"customer_phone": "' || app.phone_hidden(m) || '"');
  end loop;
  return t::jsonb;
end $$;

-- who may reach whom: the number, the name and what it is about. Sales take a lead first, then call; nobody calls while a colleague answers it
create function app._phone_of(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_role text := current_setting('app.staff_role', true); l app.lead; c zil.customers; v_kind text := case when p ? 'customer' then 'customer' when p ? 'order' then 'order' else 'lead' end;
  v_id uuid := coalesce(p ->> 'customer', p ->> 'order', p ->> 'id')::uuid;
begin
  if v_kind = 'lead' then
    select * into l from app.lead where id = v_id and app.lead_seen(owner_id);
    if l.id is null then raise exception 'That lead does not exist.' using errcode = '22023'; end if;
    if v_role = 'sales' and l.owner_id is distinct from p_staff then raise exception 'Take the lead first, then call.' using errcode = '22023'; end if;
    c.phone := l.phone; c.name := l.name;
  else
    select x.* into c from zil.customers x where x.deleted_at is null and x.id = case when v_kind = 'customer' then v_id else (select o.customer_id from zil.orders o where o.id = v_id) end;
    if c.id is null then raise exception 'That customer does not exist.' using errcode = '22023'; end if;
    if v_kind = 'customer' and v_role not in ('admin', 'sales', 'support') then raise exception 'Production and Finance call about an order. Open the order.' using errcode = '42501'; end if;
  end if;
  if nullif(btrim(c.phone), '') is null then raise exception 'There is no phone number to call.' using errcode = '22023'; end if;
  return jsonb_build_object('phone', c.phone, 'name', c.name, 'about', jsonb_build_object('kind', v_kind, 'id', v_id));
end $$;
-- the server asks this for the call and hands the number to the shared line, never to the browser. Each press is written down: who called a
-- lead keeps it (0235 _lead_idle), also when they did not save how the call went
create function app.call_to(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v jsonb := app._phone_of(p, p_staff);
begin
  if v #>> '{about,kind}' = 'lead' then perform app._lead_answering((v #>> '{about,id}')::uuid, p_staff); end if;
  insert into app.audit_log (actor, action, subject) values (p_staff::text, 'phone.called', (v #>> '{about,kind}') || ':' || (v #>> '{about,id}'));
  return v;
end $$;
drop function app.lead_call(uuid);
create function app.phone_show(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v jsonb := app._phone_of(p, p_staff); d text := right(regexp_replace(v ->> 'phone', '\D', '', 'g'), 10);
begin
  if not app.rate_check('phone_show:' || p_staff, 30, '1 hour') then raise exception 'You opened a lot of numbers this hour. Call from the page instead, or wait a little.' using errcode = '22023'; end if;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'phone.shown', (v #>> '{about,kind}') || ':' || (v #>> '{about,id}'), jsonb_build_object('ends', right(d, 2)));
  return jsonb_build_object('ok', true, 'message', case when length(d) = 10 then '(' || left(d, 3) || ') ' || substr(d, 4, 3) || '-' || right(d, 4) else v ->> 'phone' end);
end $$;

-- a hidden number that comes back with a form is no number: the one we have is used
select pg_temp.patch_fn('app.quote_save(jsonb, uuid)'::regprocedure, $o$lower(trim(p ->> 'email')), nullif(trim(p ->> 'phone'), ''), 'Quote started by staff.'$o$,
  $n$lower(trim(p ->> 'email')), coalesce(case when p ->> 'phone' not like '%•%' then nullif(trim(p ->> 'phone'), '') end, (select c.phone from zil.customers c where c.email = lower(trim(p ->> 'email')) and c.deleted_at is null)), 'Quote started by staff.'$n$);

do $$
declare x text;
begin
  foreach x in array array['app.customer_page((p ->> ''id'')::uuid)', 'app.order_detail((p ->> ''id'')::uuid)', 'app.leads_list(p)', 'app.inbox_read(p_staff, p)', 'app.lead_detail((p ->> ''id'')::uuid)', 'app.quotes_list(p)',
      'app.quote_detail((p ->> ''id'')::uuid)', 'app.customers_list(p)', 'app.claim_detail((p ->> ''id'')::uuid)', 'app.fulfilment_job((p ->> ''id'')::uuid)', 'app.invoices_desk(p_staff, p)'] loop
    perform pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, 'return ' || x || ';', 'return app._phones_out(p_staff, ' || x || ');');
  end loop;
end $$;
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$return app.lead_call((p ->> 'id')::uuid);$o$, $n$return app.call_to(p, p_staff);
    when 'staff_read:phone_of' then return app._phone_of(p, p_staff);
    when 'staff_do:phone_show' then return app.phone_show(p, p_staff);$n$);
-- the pack for the card provider. The server makes it with the number in it, by the same press on "Show the number" that is written down
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$else app.dispute_kit(p ->> 'id') end;$o$, $n$else app._phones_out(p_staff, app.dispute_kit(p ->> 'id')) end;$n$);
select pg_temp.patch_fn('app.dispute_kit(text)'::regprocedure, $o$jsonb_build_object('number', o.number, 'placed_at'$o$, $n$jsonb_build_object('id', o.id, 'number', o.number, 'placed_at'$n$);
-- where a name is missing the number stands in its place: in the inbox, and in the titles of To dos, which everybody in Sales reads
select pg_temp.patch_fn('app._inbox_row(record)'::regprocedure, $o$t.name, t.email, t.phone)$o$,
  $n$t.name, t.email, case when app._phone_sees(nullif(current_setting('app.staff_id', true), '')::uuid) then t.phone else app.phone_hidden(t.phone) end)$n$);
select pg_temp.patch_fn('app.lead_follow(timestamptz)'::regprocedure, $o$coalesce(l.name, l.phone, l.email, 'no name')$o$, $n$coalesce(l.name, app.phone_hidden(l.phone), l.email, 'no name')$n$);
select pg_temp.patch_fn('app.lead_owner_todo()'::regprocedure, $o$coalesce(l.name, l.email, l.phone, 'no name')$o$, $n$coalesce(l.name, l.email, app.phone_hidden(l.phone), 'no name')$n$);
update app.todo t set title = replace(t.title, l.phone, app.phone_hidden(l.phone)) from app.lead l where t.source = 'lead:' || l.id and length(l.phone) > 6 and position(l.phone in t.title) > 0;
-- the chat desk reads by its own way
select pg_temp.patch_fn('app.chat_inbox(uuid, jsonb)'::regprocedure, $o$'phone', c.phone,$o$, $n$'phone', case when app._phone_sees(p_by) then c.phone else app.phone_hidden(c.phone) end,$n$);
select pg_temp.patch_fn('app.chat_thread(uuid, jsonb)'::regprocedure, $o$'phone', c.phone,$o$, $n$'phone', case when app._phone_sees(p_by) then c.phone else app.phone_hidden(c.phone) end,$n$);

do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'app'::regnamespace and p.proname in ('_phone_sees', 'phone_hidden', '_phones_out', '_phone_of', 'call_to', 'phone_show') loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;
update app.schema_marker set version = 236, applied_at = now();
