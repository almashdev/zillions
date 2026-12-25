-- 0136 An Admin chooses what the widget shows (almash REQ-120): app.glance_facts says the staff member's role, so the site can offer
-- an Admin one board per function. The queues were already those of the role alone (0094).
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

select pg_temp.patch_fn('app.glance_facts(text)'::regprocedure, $o$'kind', 'staff', 'queues'$o$, $n$'kind', 'staff', 'role', v_role, 'queues'$n$);

update app.schema_marker set version = 136, applied_at = now();
