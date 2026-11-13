-- The door's allow-list for R1, and the grants: the site's database role (a member of service_role) may execute
-- functions in schema app and nothing else. Tables stay closed to every role but the owner.
create or replace function app.door(p_staff uuid, p_aal text, p_call text, p_name text, p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = app, public as $$
declare
  v_role  text;
  v_owner boolean;
  v_write boolean := p_call like '%\_do';
  v_tier  text := split_part(p_call, '_', 1);
begin
  select role, owner into v_role, v_owner from app.staff where id = p_staff and active;
  if v_role is null then raise exception 'You do not have access.' using errcode = '42501'; end if;
  if p_aal is distinct from 'aal2' then raise exception 'Confirm your second step to continue.' using errcode = '42501'; end if;
  if v_tier = 'admin' and not (v_owner or v_role = 'admin') then raise exception 'This is for administrators.' using errcode = '42501'; end if;
  if v_tier = 'ops' and v_role not in ('admin', 'production') and not v_owner then raise exception 'This is for production staff.' using errcode = '42501'; end if;
  perform set_config('app.staff_id', p_staff::text, true);
  perform set_config('app.staff_role', v_role, true);
  if v_write then insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, p_call, p_name, jsonb_build_object('keys', (select coalesce(jsonb_agg(k), '[]') from jsonb_object_keys(p) k))); end if;

  case p_call || ':' || p_name
    when 'staff_read:whoami' then return jsonb_build_object('id', p_staff, 'role', v_role, 'owner', v_owner);
    when 'staff_read:dashboard' then return app.staff_dashboard(p_staff);
    when 'staff_read:orders' then return app.orders_list(p);
    when 'staff_read:order' then return app.order_detail((p ->> 'id')::uuid);
    when 'staff_read:leads' then return app.leads_list(p);
    when 'staff_read:lead' then return app.lead_detail((p ->> 'id')::uuid);
    when 'staff_read:visitors' then return app.visitors_live();
    when 'staff_read:staff' then return app.staff_list();
    when 'staff_do:order_note' then return app.order_note((p ->> 'id')::uuid, p ->> 'note', p_staff);
    when 'staff_do:lead_assign' then return app.lead_assign((p ->> 'id')::uuid, nullif(p ->> 'owner', '')::uuid, p_staff);
    when 'staff_do:lead_note' then return app.lead_note((p ->> 'id')::uuid, p ->> 'note', p_staff);
    when 'staff_do:lead_status' then return app.lead_status((p ->> 'id')::uuid, p ->> 'status', p_staff);
    when 'staff_do:alert_read' then return app.alert_read((p ->> 'id')::uuid, p_staff);
    when 'ops_do:order_status' then return app.order_status_set((p ->> 'id')::uuid, p ->> 'status', p_staff, p ->> 'note', p ->> 'tracking');
    when 'admin_read:settings' then return app.settings_all();
    when 'admin_read:audit' then return app.audit_recent(nullif(p ->> 'actor', ''));
    when 'admin_do:setting_set' then return app.setting_set(p ->> 'key', p -> 'value', p_staff);
    else raise exception 'That action is not available.' using errcode = '42883';
  end case;
end $$;

-- Every function in app: closed to browsers, open to the server role. db/tests/02_security.sql pins this.
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app' and p.prokind = 'f' loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;
alter default privileges in schema app revoke execute on functions from public;

-- Indexes for the foreign keys of the kit's telephony and signal tables (every join key has one; db/tests/02_security.sql).
create index phone_thread_tagged_brand on app.phone_thread (tagged_brand);
create index phone_call_thread on app.phone_call (thread_id);
create index phone_call_answered_by on app.phone_call (answered_by);
create index phone_call_matched_brand on app.phone_call (matched_brand);
create index phone_message_sent_by on app.phone_message (sent_by);
create index phone_note_thread on app.phone_note (thread_id);
create index phone_note_brand on app.phone_note (brand_id);
create index phone_note_author on app.phone_note (author);
create index phone_note_from_call on app.phone_note (from_call);
create index contact_consent_brand on app.contact_consent (brand_id);
create index visitor_signal_brand on app.visitor_signal (brand_id);

update app.schema_marker set version = 13, applied_at = now();
