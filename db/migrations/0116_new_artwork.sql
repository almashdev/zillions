-- 0116 When a customer sends new artwork for a line that was designed on the site, the line remembers it, so the order page no
-- longer shows the picture of the old design. The files stay as they are: staff and the print shop see which one is new.

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

select pg_temp.patch_fn('app.order_artwork_add(text,uuid,text,text)'::regprocedure, 'update zil.order_items set design_key = p_key where id = i.id;',
  $n$update zil.order_items set design_key = p_key, specs = case when jsonb_array_length(coalesce(specs -> 'sides', '[]'::jsonb)) > 0 then specs || '{"new_artwork": true}'::jsonb else specs end where id = i.id;$n$);

update app.schema_marker set version = 116, applied_at = now();
