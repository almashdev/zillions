-- 0126 The Lock Screen card goes when the sign-in behind it is over (almash REQ-120). 0123 forgot the phone of an ended sign-in, so no new card
-- came, but one that ran stayed until the app was opened. Now the phone is nobody's: the next look takes the card away, and it gets no other.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

select pg_temp.patch_fn('app.glance_due(integer)'::regprocedure, $o$  delete from app.glance_phone g where opened_at < now() - interval '90 days'
    or (session is not null and not exists (select 1 from zil.customer_sessions s where s.token_hash = g.session and s.ended_at is null and s.expires_at > now()));$o$,
$n$  delete from app.glance_phone where opened_at < now() - interval '90 days';
  update app.glance_phone g set who = 'none:00000000-0000-0000-0000-000000000000', session = null, checked_at = null
   where session is not null and not exists (select 1 from zil.customer_sessions s where s.token_hash = g.session and s.ended_at is null and s.expires_at > now());$n$);

update app.schema_marker set version = 126, applied_at = now();
