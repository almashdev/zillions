-- 0228_chat_of_a_customer: a chat a signed-in customer writes in is theirs by itself in the staff inbox (platform REQ-150).
-- See docs/changes/0228-chat-of-a-customer.md.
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

-- who was signed in, from their session. What somebody types in a chat never gets here
alter table app.chat_conversation add column customer_id uuid references zil.customers (id) on delete set null;
create index chat_conversation_customer on app.chat_conversation (customer_id) where customer_id is not null;

-- the website calls this with the customer of the session. A chat that is somebody's stays theirs
create function app.chat_mine(p_token text, p_customer uuid) returns void language sql security definer set search_path = app, pg_temp as $$
  update app.chat_conversation c set customer_id = p_customer where c.token = p_token and c.customer_id is null and exists (select 1 from zil.customers k where k.id = p_customer and k.deleted_at is null) $$;
revoke all on function app.chat_mine(text, uuid) from public, anon, authenticated;
grant execute on function app.chat_mine(text, uuid) to service_role;

-- who it is, and then the address of their account: what was typed in the chat gets no email about their orders. Not when staff said whose it is
select pg_temp.patch_fn('app._inbox_chats(text[])'::regprocedure, $o$from app.chat_conversation c
$o$, $n$from app.chat_conversation c
    left join lateral (select 'customer:' || x.id as person, lower(x.email) as email from zil.customers x where x.id = c.customer_id and x.deleted_at is null
      and not exists (select 1 from app.inbox_state s where s.conv = 'chat:' || c.id and (s.apart or s.link_to is not null))) k on true
$n$);
select pg_temp.patch_fn('app._inbox_chats(text[])'::regprocedure, $o$nullif(lower(btrim(c.email)), ''), nullif(btrim(c.phone), ''), null::text,$o$,
  $n$coalesce(k.email, nullif(lower(btrim(c.email)), '')), nullif(btrim(c.phone), ''), k.person,$n$);
select pg_temp.patch_fn('app._inbox_chats_near(text[])'::regprocedure, $o$where 'lead:' || c.lead_ref = any (p_convs)$o$,
  $n$where 'lead:' || c.lead_ref = any (p_convs) union all select 'chat:' || c.id from app.chat_conversation c where c.customer_id = any ((select app._inbox_ids(p_convs, 'customer'))::uuid[])$n$);
-- a removed account takes these chats away too, whatever address was typed in them
select pg_temp.patch_fn('app.customer_remove(jsonb, uuid)'::regprocedure, $o$from app.chat_conversation x where lower(x.email) = c.email$o$, $n$from app.chat_conversation x where x.customer_id = c.id or lower(x.email) = c.email$n$);

update app.schema_marker set version = 228, applied_at = now();
