-- 0177 Team sizes can be collected for a product whose sizes carry a slash (platform REQ-135). A cap is sold as S/M and L/XL: "Collect team
-- sizes" in the cart answered "This product has no sizes to collect." for every one of them.
-- docs/changes/2026-12-26-0177_cap_sizes.md. Test: db/tests/98_size_lists.sql.
create or replace function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;
select pg_temp.patch_fn('app.size_list_make(jsonb)'::regprocedure, $old$'^[A-Za-z0-9 ]{1,12}$'$old$, $new$'^[A-Za-z0-9 /]{1,12}$'$new$);
update app.schema_marker set version = 177, applied_at = now();
