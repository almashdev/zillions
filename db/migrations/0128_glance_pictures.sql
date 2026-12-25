-- 0128 The widget shows the garment (REQ-044): app.glance_facts names the kind and the colour of the first thing in an order or a job, for our
-- own drawing of it. Never the customer's artwork. Order numbers, days and counts stay as they are (0123).
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

create function app.glance_garment(p_order uuid, p_item uuid) returns text language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select p.product_type || '.' || lower(coalesce(substring(i.specs ->> 'color_hex' from '^#([0-9A-Fa-f]{6})$'),
      (select substring(v ->> 'color_hex' from '^#([0-9A-Fa-f]{6})$') from jsonb_array_elements(p.variants) v where v ->> 'color' = i.color limit 1), 'f2f2f2'))
    from zil.order_items i join zil.products p on p.id = i.product_id where i.order_id = p_order or i.id = p_item order by i.quantity desc, i.id limit 1 $$;
revoke all on function app.glance_garment(uuid, uuid) from public, anon, authenticated;

select pg_temp.patch_fn('app.glance_facts(text)'::regprocedure, $o$'due', j.ship_due) order by$o$, $n$'due', j.ship_due, 'pic', app.glance_garment(null, j.order_item_id)) order by$n$);
select pg_temp.patch_fn('app.glance_facts(text)'::regprocedure, $o$to_jsonb(x) - 'rank' order by$o$, $n$to_jsonb(x) - 'rank' || jsonb_build_object('pic', app.glance_garment(x.id, null)) order by$n$);

update app.schema_marker set version = 128, applied_at = now();
