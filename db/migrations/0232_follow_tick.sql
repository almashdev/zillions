-- 0232_follow_tick: late follow-ups are told without the agents (platform REQ-150)
-- See docs/changes/0232_follow_tick.md.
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

-- the To do "follow-ups to leads are late" comes from the site's own minute tick too: only the round of the agents counted them, so
-- with the agents' server down nobody heard that leads wait. Nothing changes while that round runs. One To do, never two.
create function app._agent_follow_tick(p_now timestamptz default now()) returns boolean
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if extract(minute from p_now)::int % 10 <> 0 or (select swept_at from app.agent_setting) > p_now - interval '15 minutes' then return false; end if;
  if not pg_try_advisory_xact_lock(hashtext('app.agent_sweep')) then return false; end if;
  perform app._agent_follow_watch(p_now);
  return true;
end $$;
revoke all on function app._agent_follow_tick(timestamptz) from public, anon, authenticated;
select pg_temp.patch_fn('app.reply_watch(timestamptz)'::regprocedure, 'begin perform app._agent_handbacks_tick(p_now);',
  $n$begin perform app._agent_follow_tick(p_now); exception when others then raise warning 'late follow-ups: %', sqlerrm; end;
    begin perform app._agent_handbacks_tick(p_now);$n$);

update app.schema_marker set version = 232, applied_at = now();
