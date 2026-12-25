-- 0130 Bundle prices and the extra for 2XL and larger (REQ-046). Each bundle stays well under what the calculator says for
-- the same items. Only a price nobody changed since 0006 moves. Before: starter-team 64900, full-team 124900, event-pack 99900,
-- merch-drop 159900, corporate-gift 84900, all-in 249900. Orders and quotes hold their own amounts and are not touched.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

update zil.settings s set updated_at = now(), value = s.value || (select coalesce(jsonb_object_agg(n.id, n.now_cents), '{}'::jsonb) from (values
    ('starter-team', 64900, 107500), ('full-team', 124900, 194900), ('event-pack', 99900, 167900), ('merch-drop', 159900, 227500),
    ('corporate-gift', 84900, 136900), ('all-in', 249900, 333900)) n(id, was_cents, now_cents) where s.value ->> n.id = n.was_cents::text)
 where s.key = 'bundles';

-- dollars a piece, beside the garment prices. Which sizes count: isBigSize (src/lib/sizes.ts)
update zil.settings set updated_at = now(), value = value || '{"BIG_SIZE_EXTRA": 3}'::jsonb where key = 'pricing' and not value ? 'BIG_SIZE_EXTRA';

-- the extra is inside setup_cents, so the sums of an order hold as they are; the line's specs say how much of it is for sizes
select pg_temp.patch_fn('app.order_invoice(zil.orders)'::regprocedure, $o$'setup_cents', i.setup_cents, 'total_cents'$o$, $n$'setup_cents', i.setup_cents, 'size_extra_cents', coalesce((i.specs ->> 'size_extra_cents')::bigint, 0), 'total_cents'$n$);
select pg_temp.patch_fn('app._agent_own(uuid,text,jsonb)'::regprocedure, $o$'business_days_by_speed', r -> 'SPEED_BUSINESS_DAYS',$o$, $n$'business_days_by_speed', r -> 'SPEED_BUSINESS_DAYS', 'extra_a_piece_for_2xl_and_larger', r -> 'BIG_SIZE_EXTRA', 'bundle_prices_cents', app.setting('bundles'),$n$);

update app.schema_marker set version = 130, applied_at = now();
