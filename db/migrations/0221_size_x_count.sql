-- 0221 A print job says "M x 2", not "M 2" (platform REQ-149). Found in the page audit: a shop can read "sizes M 2" as a size. The order page already writes "L x 2".
-- Test: db/tests/14_fulfilment.sql.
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


select pg_temp.patch_fn('app.job_item_text(zil.order_items)'::regprocedure, $o$size || ' ' || qty$o$, $n$size || ' x ' || qty$n$);

update app.schema_marker set version = 221, applied_at = now();
