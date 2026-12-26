-- 0165 (almash REQ-112): only the visitor who started an unfinished form can change, close or delete that lead.
-- See docs/changes/2026-12-26-0165_lead_guard.md. Test: db/tests/99_unfinished_forms.sql
-- locks-ok: the few unfinished leads are updated once, by key, in milliseconds.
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

-- ------------------------------------------------------------------------------------------------ a stranger cannot touch another person's lead
-- Anyone can type the address of somebody else in a form. Only the browser that made a lead may change, close or delete it (kit 0.92.1,
-- sql/leads.sql.tmpl); another one's contact is a note. A deleted lead takes its rows along, so it does not come back. At most ten new rows
-- a day from one address and 300 a day in all.
alter table app.lead_capture add column made boolean not null default false, add column retired boolean not null default false;
update app.lead_capture c set made = true from app.lead l where l.id = c.lead_id and l.source = 'unfinished_form' and c.created_at <= l.created_at and not exists (select 1 from app.lead_capture x where x.lead_id = c.lead_id and (x.created_at, x.id) < (c.created_at, c.id));
alter table app.lead_capture drop constraint lead_capture_lead_id_fkey, add constraint lead_capture_lead_id_fkey foreign key (lead_id) references app.lead (id) on delete cascade;
create or replace function app.lead_typed(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare
  v_browser uuid := (p ->> 'browser')::uuid; v_account uuid := nullif(p ->> 'account_id', '')::uuid; v jsonb := '{}'; c app.lead_capture; o app.lead_capture; v_other boolean := false; v_over boolean := false; v_saved boolean := false;
  v_name text := nullif(p ->> 'name', ''); v_email text := lower(nullif(p ->> 'email', '')); v_phone text := nullif(p ->> 'phone', '');
begin
  if app.lead_opt('capture_on') is distinct from 1 then return jsonb_build_object('ok', false); end if;
  if v_account is not null then v := coalesce(app.lead_account(v_account), '{}'); end if;
  if v_email !~ '^[ -~]+$' then v_email := null; end if;   -- an address no mail server of ours can use
  v_name := coalesce(v_name, v ->> 'name'); v_email := coalesce(v_email, v ->> 'email'); v_phone := coalesce(v_phone, v ->> 'phone');
  if v_email is null and v_phone is null then
    -- a form with no contact fields: the number or address this browser left before
    select x.name, x.email, x.phone into v_name, v_email, v_phone from app.lead_capture x where x.browser = v_browser and x.typed_at > now() - interval '90 days' order by x.typed_at desc limit 1;
    if v_email is null and v_phone is null then return jsonb_build_object('ok', false); end if;
  end if;
  -- another email, or another phone with no email that matches: another person, whose contact never mixes with the one before.
  -- The first one's row stands with its lead. A lead that is over is not opened again either: a new row starts.
  select * into o from app.lead_capture where browser = v_browser and form = p ->> 'form' and sent_at is null for update;
  if o.id is not null then
    v_other := case when v_email is not null and o.email is not null then v_email <> o.email else coalesce(v_phone <> o.phone, false) end;
    v_over := exists (select 1 from app.lead l where l.id = o.lead_id and l.status in ('won', 'lost', 'spam', 'merged'));
    if o.lead_id is not null and (v_other or v_over) then
      update app.lead_capture set sent_at = now(), retired = true where id = o.id;
      o := null; v_other := false;
    end if;
  end if;
  -- a new row: at most ten a day from one address and 300 a day in all, so nobody fills the list of leads
  if o.id is null and not ((nullif(p ->> 'visitor', '') is null or app.rate_check('lead_new:' || (p ->> 'visitor'), 10, '1 day')) and app.rate_check('lead_new', 300, '1 day')) then
    return jsonb_build_object('ok', false);
  end if;
  insert into app.lead_capture as t (browser, form, about, name, email, phone, visitor, account_id, finish)
  values (v_browser, p ->> 'form', left(p ->> 'about', 200), left(v_name, 80), v_email, v_phone, p ->> 'visitor', v_account, coalesce((p ->> 'finish')::boolean, true))
  on conflict (browser, form) where sent_at is null do update set about = coalesce(excluded.about, t.about),
    name = case when v_other then excluded.name else coalesce(excluded.name, t.name) end, email = case when v_other then excluded.email else coalesce(excluded.email, t.email) end,
    phone = case when v_other then excluded.phone else coalesce(excluded.phone, t.phone) end, account_id = case when v_other then excluded.account_id else coalesce(excluded.account_id, t.account_id) end,
    asked_at = case when v_other then null else t.asked_at end, created_at = case when v_other then now() else t.created_at end,
    visitor = excluded.visitor, typed_at = now()
  returning * into c;
  -- already a lead: a corrected or added contact goes on it only when this browser alone made it and nobody has used the old one.
  -- Else it is a note: anyone can type the number or address of somebody else.
  if c.lead_id is not null then
    if c.made and not exists (select 1 from app.lead_capture x where x.lead_id = c.lead_id and x.browser <> v_browser) then
      update app.lead ld set name = coalesce(c.name, ld.name), email = coalesce(c.email, ld.email), phone = coalesce(c.phone, ld.phone) where ld.id = c.lead_id and ld.source = 'unfinished_form' and ld.status = 'new' and ld.last_contact_at is null;
      v_saved := found;
    end if;
    if not v_saved and (c.email, c.phone) is distinct from (o.email, o.phone) then perform app.lead_say(c.lead_id, null, 'Typed in a form since, and not checked: ' || concat_ws(', ', c.name, c.email, c.phone) || '.'); end if;
  end if;
  return jsonb_build_object('ok', true);
end $$;
create or replace function app.lead_forget(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_browser uuid := (p ->> 'browser')::uuid; v_leads uuid[]; v_lead uuid;
begin
  with gone as (delete from app.lead_capture where browser = v_browser and (sent_at is null or retired) returning lead_id, made) select array_agg(distinct lead_id) into v_leads from gone where made;
  for v_lead in delete from app.lead x where x.id = any(v_leads) and x.source = 'unfinished_form' and x.status = 'new' and x.last_contact_at is null
                 and not exists (select 1 from app.lead_capture y where y.lead_id = x.id and not y.retired and (y.sent_at is null or y.made or y.browser = v_browser)) returning x.id loop
    perform app.lead_todo(v_lead, null);
  end loop;
  return jsonb_build_object('ok', true);
end $$;
select pg_temp.patch_fn('app.lead_form_done(jsonb)'::regprocedure, 'if c.lead_id is not null', 'if c.made');
select pg_temp.patch_fn('app.lead_typed_of(uuid)'::regprocedure, 'sent_at is not null and', 'sent_at is not null and not retired and');
select pg_temp.patch_fn('app.lead_follow(timestamptz)'::regprocedure, 'order by typed_at limit 200 loop', 'order by typed_at limit 200 for update skip locked loop');
select pg_temp.patch_fn('app.lead_follow(timestamptz)'::regprocedure, 'set lead_id = (v ->> ''id'')::uuid where id = c.id;', 'set lead_id = (v ->> ''id'')::uuid, made = coalesce((v ->> ''new'')::boolean, false) where id = c.id;');
-- a sent form that takes over an unfinished lead with the same address keeps what the lead said before as a note
select pg_temp.patch_fn('app.lead_create(jsonb)'::regprocedure, 'perform app.lead_todo(v_lead.id, null);', $q$perform app.lead_todo(v_lead.id, null);
      if v_lead.name is distinct from v_name or v_lead.phone is distinct from v_phone then perform app.lead_say(v_lead.id, null, 'Before this form was sent, the lead said: ' || concat_ws(', ', v_lead.name, v_lead.phone) || '.'); end if;$q$);

update app.schema_marker set version = 165, applied_at = now();
