-- 0057 the hub's admin bridge (kit internal/bridge.ts and sql/hub-bridge.sql.tmpl): approvals, the door catalogue and
-- door calls for the Almash hub, as the signed-in staff member through this business's own door and role rules.
-- Zillions feeds: social posts (decided in the hub), customer problem reports and held print shop payouts (listed; decided here).


create table app.hub_door_allow (
  call  text not null check (call in ('staff_read', 'staff_do', 'ops_read', 'ops_do', 'admin_read', 'admin_do')),
  name  text not null check (name ~ '^[a-z][a-z0-9_]{1,59}$'),
  area  text not null check (area ~ '^[a-z][a-z_]{1,30}$'),
  label text not null check (length(label) between 2 and 80),
  path  text check (path ~ '^/[a-z0-9/_-]*$'),
  primary key (call, name)
);
alter table app.hub_door_allow enable row level security;
revoke all on app.hub_door_allow from public, anon, authenticated;

-- one door call for the hub: on the list, as the staff member, second step passed at the hub (the actor token is only
-- issued to a session with it)
create function app._hub_door(p_staff uuid, p_call text, p_name text, p jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if not exists (select 1 from app.hub_door_allow a where a.call = p_call and a.name = p_name) then
    raise exception 'The hub cannot do that here. Open it in this business''s portal.' using errcode = '42883';
  end if;
  return coalesce(app.door(p_staff, 'aal2', p_call, p_name, (coalesce(p, '{}'::jsonb) - '_via') || jsonb_build_object('_via', 'hub')), 'null'::jsonb);
end $$;

create function app.hub_door(p_staff uuid, p_call text, p_name text, p jsonb, p_request text default null) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v jsonb; v_audit bigint;
begin
  v := app._hub_door(p_staff, p_call, p_name, p);
  if p_call like '%\_do' then
    insert into app.audit_log (actor, action, subject, detail)
    values (p_staff::text, 'hub_door', p_name, jsonb_build_object('via', 'hub', 'call', p_call, 'request_id', left(p_request, 80), 'target', left(p ->> 'id', 80)))
    returning id into v_audit;
  end if;
  return jsonb_build_object('result', v, 'audit_id', v_audit);
end $$;

create function app.hub_catalog() returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('call', a.call, 'name', a.name, 'area', a.area, 'label', a.label, 'path', a.path) order by a.area, a.label), '[]'::jsonb)
    from app.hub_door_allow a $$;

-- The audit row of a decision made from the hub, and its id for the hub's own audit row.
create function app._hub_decided(p_staff uuid, p_id text, p_approve boolean, p_reason text, p_request text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v bigint;
begin
  insert into app.audit_log (actor, action, subject, detail)
  values (p_staff::text, case when p_approve then 'hub_approve' else 'hub_decline' end, left(p_id, 90),
          jsonb_build_object('via', 'hub', 'request_id', left(p_request, 80), 'reason', left(p_reason, 500)))
  returning id into v;
  return jsonb_build_object('ok', true, 'audit_id', v::text);
end $$;

-- An approval that moves money: listed in the hub, decided in the portal.
create function app._hub_money() returns void language plpgsql set search_path = pg_catalog, pg_temp as $$
begin
  raise exception 'This moves money, so it is decided in this business''s portal.' using errcode = 'P0001';
end $$;

insert into app.hub_door_allow (call, name, area, label, path) values
  ('admin_read', 'audit', 'running', 'Audit', '/admin/audit'),
  ('admin_read', 'investment_agreement_fields', 'running', 'Investment agreement fields', '/staff'),
  ('admin_read', 'ops', 'running', 'Ops', '/admin/ops'),
  ('admin_read', 'rewards', 'running', 'Rewards', '/admin/rewards'),
  ('admin_read', 'seo', 'content', 'Seo', '/admin/seo'),
  ('admin_read', 'settings', 'running', 'Settings', '/admin/settings'),
  ('admin_read', 'staff_access', 'people', 'Staff access', '/admin/staff-access'),
  ('admin_read', 'terms', 'running', 'Terms', '/admin/terms'),
  ('staff_do', 'social_act', 'content', 'Social act', '/staff/social'),
  ('staff_read', 'accounting', 'money', 'Accounting', '/staff/accounting'),
  ('staff_read', 'channel_keys', 'running', 'Channel keys', '/staff'),
  ('staff_read', 'claim', 'work', 'Claim', '/staff/claims'),
  ('staff_read', 'claims', 'work', 'Claims', '/staff/claims'),
  ('staff_read', 'customers', 'customers', 'Customers', '/staff/customers'),
  ('staff_read', 'dashboard', 'running', 'Dashboard', '/staff'),
  ('staff_read', 'data_checks', 'running', 'Data checks', '/staff/data-checks'),
  ('staff_read', 'dispute_kit', 'money', 'Dispute kit', '/staff/disputes'),
  ('staff_read', 'disputes', 'money', 'Disputes', '/staff/disputes'),
  ('staff_read', 'evidence', 'money', 'Evidence', '/staff/evidence'),
  ('staff_read', 'finance_model', 'money', 'Finance model', '/staff'),
  ('staff_read', 'fulfilment', 'work', 'Fulfilment', '/staff/fulfilment'),
  ('staff_read', 'fulfilment_job', 'work', 'Fulfilment job', '/staff/fulfilment'),
  ('staff_read', 'investor', 'running', 'Investor', '/staff/investors'),
  ('staff_read', 'investors', 'running', 'Investors', '/staff/investors'),
  ('staff_read', 'lead', 'leads', 'Lead', '/staff/leads'),
  ('staff_read', 'lead_call', 'leads', 'Lead call', '/staff/leads'),
  ('staff_read', 'leads', 'leads', 'Leads', '/staff/leads'),
  ('staff_read', 'listings', 'running', 'Listings', '/staff/listings'),
  ('staff_read', 'money', 'money', 'Money', '/staff/money'),
  ('staff_read', 'order', 'work', 'Order', '/staff/orders'),
  ('staff_read', 'order_document', 'work', 'Order document', '/staff/orders'),
  ('staff_read', 'order_fulfilment', 'work', 'Order fulfilment', '/staff/orders'),
  ('staff_read', 'order_invoice', 'money', 'Order invoice', '/staff/orders'),
  ('staff_read', 'orders', 'work', 'Orders', '/staff/orders'),
  ('staff_read', 'partner', 'customers', 'Partner', '/staff/partners'),
  ('staff_read', 'partner_applications', 'customers', 'Partner applications', '/staff/partners'),
  ('staff_read', 'partners', 'customers', 'Partners', '/staff/partners'),
  ('staff_read', 'print_shop', 'work', 'Print shop', '/staff/print-shops'),
  ('staff_read', 'print_shops', 'work', 'Print shops', '/staff/print-shops'),
  ('staff_read', 'providers', 'running', 'Providers', '/staff'),
  ('staff_read', 'quote', 'work', 'Quote', '/staff/quotes'),
  ('staff_read', 'quotes', 'work', 'Quotes', '/staff/quotes'),
  ('staff_read', 'shop_payouts', 'money', 'Shop payouts', '/staff'),
  ('staff_read', 'shop_referrals', 'work', 'Shop referrals', '/staff'),
  ('staff_read', 'shop_statement', 'money', 'Shop statement', '/staff'),
  ('staff_read', 'shop_statements', 'money', 'Shop statements', '/staff'),
  ('staff_read', 'social', 'content', 'Social', '/staff/social'),
  ('staff_read', 'staff', 'people', 'Staff', '/staff'),
  ('staff_read', 'stores', 'work', 'Stores', '/staff/stores'),
  ('staff_read', 'texts', 'running', 'Texts', '/staff'),
  ('staff_read', 'visitors', 'visitors', 'Visitors', '/staff/visitors');

-- Everything waiting for an Admin decision, newest first, in the bridge shape (at most 200).
create function app.internal_approvals() returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce(jsonb_agg(x order by x ->> 'raised_at' desc), '[]'::jsonb) from (
    select jsonb_build_object('id', 'social_post:' || s.id, 'kind', 'social_post', 'title', initcap(s.channel) || ' post for ' || to_char(s.day, 'FMMon FMDD'),
             'detail', left(s.caption, 280), 'amount_cents', null, 'currency', null, 'money', false, 'decide', 'hub', 'role', 'admin', 'requested_by', 'Monthly plan',
             'url', '/staff/social', 'raised_at', s.created_at, 'due_at', (s.day::timestamp at time zone 'America/Toronto'))
      from zil.social_posts s where s.status = 'draft'
    union all
    select jsonb_build_object('id', 'claim:' || c.id, 'kind', 'claim', 'title', 'Problem report ' || c.number || ': ' || replace(c.kind, '_', ' '),
             'detail', left(c.note, 280), 'amount_cents', null, 'currency', null, 'money', false, 'decide', 'portal', 'role', 'admin', 'requested_by', 'Customer',
             'url', '/staff/claims/' || c.id, 'raised_at', c.created_at, 'due_at', null)
      from zil.order_claims c where c.status = 'open'
    union all
    select jsonb_build_object('id', 'payout:' || p.id, 'kind', 'payout', 'title', 'Held payout to ' || s.name, 'detail', p.hold_reason,
             'amount_cents', p.amount_cents, 'currency', 'CAD', 'money', true, 'decide', 'portal', 'role', 'admin', 'requested_by', s.name,
             'url', '/staff/payouts', 'raised_at', p.created_at, 'due_at', null)
      from app.payout p join zil.print_shops s on s.id = p.party_id where p.status = 'held'
    limit 200) q(x) $$;

create function app.internal_approval_decide(p_staff uuid, p_id text, p_approve boolean, p_reason text, p_request text default null) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_kind text := split_part(p_id, ':', 1); v_ref uuid;
begin
  if not p_approve and length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'Say why it is declined.' using errcode = 'P0001'; end if;
  begin v_ref := split_part(p_id, ':', 2)::uuid; exception when others then raise exception 'That item was not found.' using errcode = 'P0001'; end;
  case v_kind
    when 'social_post' then
      perform app._hub_door(p_staff, 'staff_do', 'social_act', jsonb_build_object('id', v_ref, 'what', case when p_approve then 'approve' else 'reject' end, 'note', p_reason));
    when 'claim' then raise exception 'A problem report needs its choices made in Zillions: reprint, refund or decline.' using errcode = 'P0001';
    when 'payout' then perform app._hub_money();
    else raise exception 'That item was not found.' using errcode = 'P0001';
  end case;
  return app._hub_decided(p_staff, p_id, p_approve, p_reason, p_request);
end $$;

do $$
declare f text;
begin
  foreach f in array array['app._hub_door(uuid, text, text, jsonb)', 'app._hub_decided(uuid, text, boolean, text, text)', 'app._hub_money()'] loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
  foreach f in array array['app.hub_door(uuid, text, text, jsonb, text)', 'app.hub_catalog()', 'app.internal_approvals()', 'app.internal_approval_decide(uuid, text, boolean, text, text)'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

update app.schema_marker set version = 57, applied_at = now();
