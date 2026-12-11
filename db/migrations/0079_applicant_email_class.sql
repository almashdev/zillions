-- 0079 REQ-094: the application confirmation to a person who applied in the app (template applicant_application_received) is a
-- transactional message to someone who is not a customer, a shop or staff: it joins the locked legal topic, like terms notices.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

select pg_temp.patch_fn('app.notify_class(text)'::regprocedure,
  $o$if t in ('account_terms_updated', 'notify_digest') then$o$,
  $o$if t in ('account_terms_updated', 'notify_digest', 'applicant_application_received') then$o$);
update app.schema_marker set version = 79, applied_at = now();
