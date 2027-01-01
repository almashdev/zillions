-- 0222_alerts_clear: every alert opens the page it is about and reads clearly (platform REQ-156). See docs/changes/2027-01-01-0222_alerts_clear.md.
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

-- one sign-in email a day for each account: each sign-in, on the same phone too, sent one. A sign-in needs a link or code
-- mailed to the same address, so that mailbox still sees every sign-in
select pg_temp.patch_fn('app.signin_verify(text, text)'::regprocedure, $o$'signin:' || p_session_hash$o$, $n$'signin:' || v_customer || ':' || (now() at time zone 'America/Toronto')::date$n$);
select pg_temp.patch_fn('app.almash_signin(text, text)'::regprocedure, $o$'signin:' || p_session_hash$o$, $n$'signin:' || v_customer || ':' || (now() at time zone 'America/Toronto')::date$n$);

-- every date and time a person reads: "January 2, 2:05 pm", never "Jan 02 14:05"
select pg_temp.patch_fn('app.signin_verify(text,text)'::regprocedure, $o$'FMMonth FMDD, YYYY at HH24:MI'$o$, $n$'FMMonth FMDD, YYYY at FMHH12:MI am'$n$);
select pg_temp.patch_fn('app.site_watch()'::regprocedure, $o$'FMMonth FMDD, HH24:MI'$o$, $n$'FMMonth FMDD, FMHH12:MI am'$n$);
select pg_temp.patch_fn('app.ops_watch(boolean)'::regprocedure, $o$'FMMonth FMDD, HH24:MI'$o$, $n$'FMMonth FMDD, FMHH12:MI am'$n$);
select pg_temp.patch_fn('app.heal_signals(timestamp with time zone)'::regprocedure, $o$'Mon DD HH24:MI'$o$, $n$'FMMonth FMDD, FMHH12:MI am'$n$);
select pg_temp.patch_fn('app.heal_escalate(uuid,text,timestamp with time zone)'::regprocedure, $o$'Mon DD HH24:MI'$o$, $n$'FMMonth FMDD, FMHH12:MI am'$n$);
select pg_temp.patch_fn('app.almash_signin(text,text)'::regprocedure, $o$'FMMonth FMDD, YYYY at HH24:MI'$o$, $n$'FMMonth FMDD, YYYY at FMHH12:MI am'$n$);
select pg_temp.patch_fn('app.jobs_watch(jsonb,timestamp with time zone)'::regprocedure, $o$'FMMon FMDD HH24:MI'$o$, $n$'FMMon FMDD, FMHH12:MI am'$n$);

update app.schema_marker set version = 222, applied_at = now();
