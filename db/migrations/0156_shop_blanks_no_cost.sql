-- 0156 (almash REQ-112): a print shop no longer gets what we pay a supplier for the blanks of its job. `lines - 'cost_cents'` takes
-- nothing out of a list, so each line still carried its cost. The page never showed it, the answer of the app did.
-- Test: db/tests/14_fulfilment.sql
create or replace function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;
select pg_temp.patch_fn('app.shop_job_json(zil.fulfilment_jobs, boolean)'::regprocedure, $o$p.lines - 'cost_cents')$o$,
  $n$(select coalesce(jsonb_agg(l - 'cost_cents'), '[]'::jsonb) from jsonb_array_elements(p.lines) l))$n$);

update app.schema_marker set version = 156, applied_at = now();
