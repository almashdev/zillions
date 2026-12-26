-- 0190 the mail watch says one outage once (REQ-051). A try that failed moves the email to a later time, so mail that kept failing never counted as
-- waiting; and the problem was called over an hour after a failure, sent or not, so the next failure alerted again.
-- Test: 99_zzzzzzzzzzzzz_mail_comes_back.sql.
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

-- three tries without success, half an hour after it was written, is waiting too
select pg_temp.patch_fn('app.site_watch()'::regprocedure, $o$status = 'queued' and send_after < now() - interval '30 minutes'$o$,
  $n$status = 'queued' and (send_after < now() - interval '30 minutes' or attempts >= 3 and created_at < now() - interval '30 minutes')$n$);
-- mail works again once an email went out after the problem began, not because an hour went by
select pg_temp.patch_fn('app.site_watch()'::regprocedure, $o$elsif v_problem is null and s.problem is not null then$o$,
  $n$elsif v_problem is null and s.problem is not null and exists (select 1 from app.notification_outbox f where f.status = 'failed' and f.created_at > s.since - interval '1 day')
    and not exists (select 1 from app.notification_outbox x where x.sent_at > s.since) then
    return jsonb_build_object('problem', s.problem);
  elsif v_problem is null and s.problem is not null then$n$);

update app.schema_marker set version = 190, applied_at = now();
