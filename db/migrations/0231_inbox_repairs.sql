-- 0231_inbox_repairs: what two reviewers found in the inbox (kit 0.123.1, platform REQ-150): Take it, Give back and No answer needed reach the lead
-- and the chat itself, so nobody is reminded of what is done, and only who may answer a conversation may say so.
-- See docs/changes/2027-01-02-0231_inbox_repairs.md.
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

-- ---- a chat waits no longer, and a later question waits again (kit)
create or replace function app._inbox_chat_do(p_staff uuid, p_chat text, p_do text, p_body text) returns void language plpgsql set search_path = app, pg_temp as $$
declare v_asked timestamptz;
begin
  if p_do in ('done', 'undone') then
    select max(m.at) into v_asked from app.chat_message m where m.conversation_id = p_chat::uuid and m.sender = 'visitor' and not app.message_is_closing(m.body)
      and m.at > coalesce((select max(x.at) from app.chat_message x where x.conversation_id = m.conversation_id and x.sender = 'staff'), '-infinity');
    if p_do = 'done' and v_asked <= p_body::timestamptz and exists (select 1 from app.chat_conversation where id = p_chat::uuid and status in ('waiting', 'human')) then perform app.chat_staff_do(p_staff, 'close', jsonb_build_object('id', p_chat)); end if;
    if p_do = 'undone' and v_asked is not null and exists (select 1 from app.chat_conversation where id = p_chat::uuid and status = 'closed' and closed_reason = 'staff') then perform app.chat_staff_do(p_staff, 'reopen', jsonb_build_object('id', p_chat)); end if;
    return;
  end if;
  if p_do = 'take' then update app.chat_conversation set assigned_to = p_staff where id = p_chat::uuid and status = 'human' and assigned_to is distinct from p_staff; end if;
  if p_do in ('take', 'release') and not exists (select 1 from app.chat_conversation where id = p_chat::uuid and (p_do = 'take' and status = 'waiting' or p_do = 'release' and status = 'human' and assigned_to = p_staff)) then return; end if;
  if exists (select 1 from app.chat_conversation where id = p_chat::uuid and status = 'closed') then perform app.chat_staff_do(p_staff, 'reopen', jsonb_build_object('id', p_chat)); end if;
  perform app.chat_staff_do(p_staff, p_do, jsonb_build_object('id', p_chat, 'body', p_body));
end $$;

create or replace function app._inbox_event_of(p_channel text, p_ref text, p_conv text) returns boolean language sql immutable set search_path = pg_catalog as $$ select p_ref = case when p_channel = 'email' then p_conv else split_part(p_conv, ':', 2) end $$;

do $do$ begin
  if to_regprocedure('app.chat_visitor_message(text, text)') is not null then
    perform pg_temp.patch_fn('app.chat_visitor_message(text, text)'::regprocedure, $old$set status = 'ai', closed_at = null, closed_reason = null where id = c.id returning * into c;$old$,
      $new$set status = case when w.again then 'waiting' else 'ai' end, human_requested_at = case when w.again then now() else human_requested_at end, closed_at = null, closed_reason = null
      from (select c.closed_reason = 'staff' and not app.message_is_closing(v_body) and exists (select 1 from app.inbox_state s where s.conv = 'chat:' || c.id and s.done_at is not null) as again) w where id = c.id returning app.chat_conversation.* into c;$new$);
  end if;
end $do$;

-- ---- who may say so (kit)
create or replace function app._inbox_may(p_staff uuid, p_do text, p_key text, p_rows app.inbox_at[]) returns boolean language sql stable set search_path = app, pg_temp as $$
  select app._inbox_ways(p_staff, p_key, p_rows) <> '[]' or coalesce((select bool_and(a.channel <> 'chat' and a.email is null) and bool_or(app._inbox_can(p_staff, 'email', case when app._inbox_is_person(a.key) then a.key end, a.lead))
    from unnest(p_rows) a where a.key = p_key), false) $$;

create or replace function app.inbox_do(p_staff uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_do text := p ->> 'do'; v_key text; v_person text; v_lead text; v_convs text[]; v_to text := p ->> 'to'; v_was text; v_chat text; v_conv text; v_seen timestamptz; v_rows app.inbox_at[];
begin
  if p_staff is null or app._inbox_agent(p_staff) then raise exception 'The inbox is for people.' using errcode = '42501'; end if;
  select array_agg(a), min(a.key) into v_rows, v_key from app._inbox_thread(coalesce(p ->> 'conv', p ->> 'c')) a;
  v_person := case when app._inbox_is_person(v_key) then v_key end;
  select array_agg(distinct a.conv), max(a.lead) into v_convs, v_lead from unnest(v_rows) a where (p ->> 'conv' is null or a.conv = p ->> 'conv') and app._inbox_sees(p_staff, v_person, a.sees)
    and (not a.aside or a.sees is not null or v_person is not null or app._inbox_sees_aside(p_staff));
  if v_convs is null then raise exception 'That conversation was not found.' using errcode = 'P0001'; end if;
  if v_do in ('link', 'unlink') then
    if not app._inbox_can(p_staff, 'link', v_person, v_lead) then raise exception 'You can read this conversation, not change it.' using errcode = '42501'; end if;
  elsif not app._inbox_may(p_staff, v_do, v_key, v_rows) then raise exception 'You can read this conversation, not answer it.' using errcode = '42501';
  end if;
  insert into app.inbox_state (conv) select unnest(v_convs) on conflict do nothing;
  case v_do
    when 'link' then
      if v_person is not null then raise exception 'This conversation already belongs to somebody. Take it off them first.' using errcode = 'P0001'; end if;
      if v_to like 'lead:%' then
        if v_lead is not null or not exists (select 1 from app._inbox_thread(v_to) a where a.conv = v_to and app._inbox_sees(p_staff, null, substr(v_to, 6))) then raise exception 'Choose a customer or a lead from the list.' using errcode = 'P0001'; end if;
      elsif v_to is null or not app._inbox_is_person(v_to) or app._inbox_card(v_to) is null or not app._inbox_sees(p_staff, v_to, null) then raise exception 'Choose a customer or a lead from the list.' using errcode = 'P0001';
      end if;
      -- the others of the thread follow the one they belong to
      v_convs := array[coalesce(p ->> 'conv', v_key)];
      update app.inbox_state set link_to = v_to, linked_by = p_staff, linked_at = now(), apart = false where conv = any (v_convs);
    when 'unlink' then
      -- without conv: "Not them" on a suggestion
      if p ->> 'conv' is null and v_person is not null or p ->> 'conv' = v_person then raise exception 'Choose the conversation that is not theirs.' using errcode = 'P0001'; end if;
      v_convs := array[coalesce(p ->> 'conv', v_key)];
      select coalesce(s.link_to, nullif(v_key, s.conv)) into v_was from app.inbox_state s where s.conv = v_convs[1];
      -- what a person linked can be suggested again. What was joined by itself stays apart
      update app.inbox_state set apart = link_to is null, link_to = null, linked_by = null, linked_at = null where conv = v_convs[1];
    when 'take' then
      update app.inbox_state set assigned_to = p_staff where conv = any (v_convs);
      for v_chat in select substr(c, 6) from unnest(v_convs) c where c like 'chat:%' loop perform app._inbox_chat_do(p_staff, v_chat, 'take', null); end loop;
      for v_conv in select c from unnest(v_convs) c where c like 'lead:%' loop perform app._inbox_lead_do(p_staff, substr(v_conv, 6), v_do); end loop;
    when 'release' then
      update app.inbox_state set assigned_to = null where conv = any (v_convs);
      for v_chat in select substr(c, 6) from unnest(v_convs) c where c like 'chat:%' loop perform app._inbox_chat_do(p_staff, v_chat, 'release', null); end loop;
      for v_conv in select c from unnest(v_convs) c where c like 'lead:%' loop perform app._inbox_lead_do(p_staff, substr(v_conv, 6), v_do); end loop;
    when 'done' then
      -- a message that came in while they read still waits
      v_seen := least(coalesce((p ->> 'at')::timestamptz, now()), now());
      update app.inbox_state set done_at = v_seen where conv = any (v_convs);
      for v_conv in select a.conv from unnest(v_rows) a where a.conv = any (v_convs) group by a.conv having coalesce(max(a.in_at), '-infinity') <= v_seen loop
        -- the reminder of the email, and that of a chat or a text, which is under the id alone
        perform app.reply_out(jsonb_build_object('channel', e.channel, 'ref', e.ref, 'by', 'person', 'at', v_seen)) from app.reply_event e where e.replied_at is null and app._inbox_event_of(e.channel, e.ref, v_conv);
        if v_conv like 'lead:%' then perform app._inbox_lead_do(p_staff, substr(v_conv, 6), v_do); elsif v_conv like 'chat:%' then perform app._inbox_chat_do(p_staff, substr(v_conv, 6), v_do, v_seen::text); end if;
      end loop;
    when 'undone' then
      for v_conv, v_seen in select s.conv, s.done_at from app.inbox_state s where s.conv = any (v_convs) and s.done_at is not null loop
        update app.reply_event e set replied_at = null, replied_by = null, alerted = false where e.replied_at = v_seen and e.replied_by = 'person' and app._inbox_event_of(e.channel, e.ref, v_conv);
        if v_conv like 'lead:%' then perform app._inbox_lead_do(p_staff, substr(v_conv, 6), v_do); elsif v_conv like 'chat:%' then perform app._inbox_chat_do(p_staff, substr(v_conv, 6), v_do, null); end if;
      end loop;
      update app.inbox_state set done_at = null where conv = any (v_convs);
    when 'reply' then
      if not exists (select 1 from jsonb_array_elements(app._inbox_ways(p_staff, v_key, v_rows)) w where w ->> 'channel' = p ->> 'channel' and w ->> 'id' = p ->> 'id') or p ->> 'channel' = 'email' then raise exception 'This conversation cannot be answered that way.' using errcode = 'P0001'; end if;
      if length(btrim(coalesce(p ->> 'body', ''))) not between 1 and 2000 then raise exception 'Write a message of up to 2,000 characters.' using errcode = 'P0001'; end if;
      if p ->> 'channel' = 'chat' then perform app._inbox_chat_do(p_staff, p ->> 'id', 'reply', btrim(p ->> 'body')); else perform app._inbox_text(p_staff, p ->> 'id', btrim(p ->> 'body')); end if;
      perform app._inbox_after(p_staff, v_convs[1]);
    else raise exception 'Choose what to do.' using errcode = '22023';
  end case;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'inbox.' || v_do, coalesce(p ->> 'conv', v_key), jsonb_strip_nulls(jsonb_build_object('to', v_to, 'was', v_was, 'convs', to_jsonb(v_convs), 'channel', p ->> 'channel')));
  perform app.live_bump(array['messages', 'todos']);
  perform app._inbox_wait_of(array[v_key, v_convs[1], v_to]);
  return jsonb_build_object('ok', true, 'c', (select max(a.key) from app._inbox_thread(v_convs[1]) a where a.conv = v_convs[1]));
end $$;

-- ---- the screens show the buttons by these
select pg_temp.patch_fn('app.inbox_read(uuid, jsonb)'::regprocedure, $o$    'mine', coalesce(t.assigned_to = p_staff, false),$o$,
  $n$    'can_take', app._inbox_may(p_staff, 'take', v_key, v_all), 'can_done', app._inbox_may(p_staff, 'done', v_key, v_all), 'mine', coalesce(t.assigned_to = p_staff, false),$n$);

-- ---- a lead is told. lead_assign owns the rules of Take. "No answer needed" makes a new lead contacted, so every list, alert and agent that
-- looks for new leads leaves it alone; no_answer_at says it was this, so it can be taken back
alter table app.lead add column no_answer_at timestamptz;
create function app._inbox_lead_do(p_staff uuid, p_lead text, p_do text) returns void language plpgsql set search_path = app, pg_temp as $$
declare l app.lead;
begin
  select * into l from app.lead where id = p_lead::uuid for update;
  if l.id is null or l.status in ('won', 'lost', 'spam', 'merged') then return; end if;
  if p_do = 'take' and l.owner_id is distinct from p_staff then perform app.lead_assign(l.id, p_staff, p_staff);
  elsif p_do = 'release' and l.owner_id = p_staff then
    update app.lead set owner_id = null, assigned_at = null, updated_at = now() where id = l.id;
    update app.todo set done_at = now() where source = 'lead:' || l.id and assignee_staff_id = p_staff and done_at is null;
    perform app.activity_add('assigned', 'lead', l.id::text, 'A lead was given back', '/staff/leads/' || l.id, p_staff);
  elsif p_do = 'done' and l.status = 'new' and l.last_contact_at is null and l.kind in ('quote', 'contact') then
    -- the trigger lead_todo_over closes its To do at the same moment
    update app.lead set status = 'contacted', no_answer_at = now(), updated_at = now() where id = l.id;
    update app.alert set read_at = now() where code = 'lead_unassigned' and url = '/staff/leads/' || l.id and read_at is null;
    perform app.lead_say(l.id, p_staff, 'No answer needed.');
  elsif p_do = 'undone' and l.status = 'contacted' and l.last_contact_at is null and l.no_answer_at is not null then
    update app.lead set status = 'new', no_answer_at = null, updated_at = now() where id = l.id;
    update app.todo set done_at = null where source = 'lead:' || l.id and done_at = l.no_answer_at;
    perform app.lead_say(l.id, p_staff, 'Waits for an answer again.');
  end if;
  perform app.live_bump(array['leads', 'alerts']);
end $$;

-- reached through inbox_do and inbox_read only
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'app'::regnamespace and p.proname in ('_inbox_lead_do', '_inbox_may', '_inbox_event_of') loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;

update app.schema_marker set version = 231, applied_at = now();
