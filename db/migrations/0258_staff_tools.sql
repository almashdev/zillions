-- 0258 The shared staff tools say what the person wrote, and who to answer first (platform REQ-046, REQ-141).
-- 1. The hub's feeds of leads and orders carry the person's own words; a lead also carries its heat (app.lead_heat, 0094).
-- 2. The list of open leads is ordered by heat before it is cut, so an old hot lead stays in it.
-- 3. The To do of a waiting chat says the person's last three messages (kit sql/reply-words-all.sql.tmpl).
-- 4. Work that an agent hands back opens the record it is about.
-- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz_staff_tools.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $patch$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $patch$;

-- 1. what they wrote, in one line of at most 500 characters; a lead with no message says what it asked for
create function app.one_line(p_text text) returns text language sql immutable set search_path = pg_catalog, pg_temp as $$
  select nullif(left(btrim(regexp_replace(coalesce(p_text, ''), '\s+', ' ', 'g')), 500), '') $$;
create function app.lead_words(l app.lead) returns text language sql stable set search_path = pg_catalog, pg_temp as $$
  select coalesce(app.one_line(l.message), app.one_line(concat_ws(': ', case when l.source = 'unfinished_form' then 'Started a ' || app.lead_form_name(l.detail ->> 'form') || ' and did not send it' end,
    nullif(concat_ws(', ', nullif(concat_ws(' ', l.detail ->> 'quantity', replace(l.detail ->> 'product_type', '_', ' ')), ''), case l.detail ->> 'method' when 'dtf' then 'DTF' when 'dtg' then 'DTG' else replace(l.detail ->> 'method', '_', ' ') end,
      'needed by ' || nullif(l.detail ->> 'needed_by', ''), l.detail ->> 'business_name', l.detail ->> 'location', l.detail ->> 'organisation'), '')))) $$;
select pg_temp.patch_fn(f, $o$'url', '/staff/leads/' || l.id)$o$, $n$'url', '/staff/leads/' || l.id, 'message', app.lead_words(l::app.lead), 'heat', (app.lead_heat(l::app.lead) ->> 'score')::integer)$n$)
  from unnest(array['app.internal_leads(integer,timestamptz,uuid)', 'app.internal_leads_for(integer,timestamptz,uuid,uuid)']::regprocedure[]) f;
-- the notes of an order made from a quote are our own words, so it has no message
select pg_temp.patch_fn('app.internal_orders(integer,timestamptz,uuid,uuid)'::regprocedure, $o$'url', '/staff/orders/' || o.id)$o$, $n$'url', '/staff/orders/' || o.id, 'message', case when not exists (select 1 from zil.quotes y where y.order_id = o.id) then app.one_line(o.notes) end)$n$);

-- 2. the order the list is cut in is the order it is shown in
select pg_temp.patch_fn('app.leads_list(jsonb)'::regprocedure, $o$order by x.created_at desc limit$o$,
  $n$order by case when p ->> 'status' = 'open' then (app.lead_heat(x) ->> 'score')::integer end desc nulls last, x.created_at desc limit$n$);

-- 3. the waiting chat. Each message is cut by itself, so long older ones never push the newest out.
create or replace function app.reply_todo_words() returns integer
language plpgsql security definer set search_path = app, pg_temp as $$
declare n integer;
begin
  with w as (
    select t.id, '/staff/chat?c=' || c.ref as url, 'They wrote: ' || nullif(m.body, '') as detail
      from app.todo t
      cross join lateral (select case when split_part(t.source, ':', 3) ~ '^[0-9a-f]{8}-[0-9a-f-]{27}$' then split_part(t.source, ':', 3)::uuid end as ref) c
      left join lateral (select string_agg(case when length(y.body) > 120 then left(y.body, 117) || '...' else y.body end, ' / ' order by y.id) as body
                           from (select x.id, x.at, max(x.at) over () as last, btrim(regexp_replace(x.body, '\s+', ' ', 'g')) as body from app.chat_message x
                                  where x.conversation_id = c.ref and x.sender = 'visitor' order by x.id desc limit 3) y
                          where y.body <> '' and y.at > y.last - interval '1 day') m on true
     where t.done_at is null and t.source like 'reply_unanswered:chat:%' and c.ref is not null
       -- a To do that others were joined into keeps its own words
       and coalesce(jsonb_array_length(nullif(to_jsonb(t) -> 'merged', 'null')), 0) = 0)
  update app.todo t set url = w.url, detail = coalesce(w.detail, t.detail) from w
   where t.id = w.id and (t.url is distinct from w.url or (w.detail is not null and t.detail is distinct from w.detail));
  get diagnostics n = row_count;
  return n;
end $$;

-- 4. the page of the record an agent's work is about; work about nothing with a page has none
create function app._agent_record_url(p_ref text) returns text language sql immutable set search_path = pg_catalog, pg_temp as $$
  select case when split_part(r, ':', 2) ~ '^[0-9a-f]{8}-[0-9a-f-]{27}$' then case split_part(r, ':', 1) when 'chat' then '/staff/chat?c=' when 'lead' then '/staff/leads/' when 'order' then '/staff/orders/' when 'job' then '/staff/fulfilment/'
    when 'shop' then '/staff/print-shops/' when 'review' then '/staff/reviews?on=' end || split_part(r, ':', 2) end from split_part(p_ref, '@', 1) r $$;
select pg_temp.patch_fn('app._agent_handback(app.agent_item)'::regprocedure, $o$insert into app.todo (detail, title, priority, source) values ($o$, $n$insert into app.todo (url, detail, title, priority, source) values (app._agent_record_url(p_item.source_ref), $n$);
-- the ones that are open from before
update app.todo set url = app._agent_record_url(regexp_replace(source, '^agent_handback:[a-z_]+:', '')) where done_at is null and url is null and source like 'agent_handback:%';

revoke all on function app.one_line(text), app.lead_words(app.lead), app._agent_record_url(text) from public, anon, authenticated, service_role;
update app.schema_marker set version = 258, applied_at = now();
