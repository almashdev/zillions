-- 0089: cookie jar game (almash REQ-111 = CarmaCars REQ-1250, kit 0.45.0 games/play). A sixth game: guess how many cookies
-- are in the jar. The prize is still drawn by the database; the jar is for show. Backward compatible: the old image
-- never draws or shows 'jar' because it reads the kinds list only when the database sends one it knows.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

alter table zil.game_plays drop constraint game_plays_kind_check;
alter table zil.game_plays add constraint game_plays_kind_check check (kind in ('wheel', 'scratch', 'cups', 'coin', 'dice', 'jar'));
update zil.settings set value = value || '{"kinds": ["wheel", "scratch", "cups", "coin", "dice", "jar"]}'::jsonb, updated_at = now() where key = 'game';
select pg_temp.patch_fn('app.game_start(jsonb)'::regprocedure, $o$where k in ('wheel', 'scratch', 'cups', 'coin', 'dice')), array['wheel', 'scratch', 'cups', 'coin', 'dice']);$o$,
  $n$where k in ('wheel', 'scratch', 'cups', 'coin', 'dice', 'jar')), array['wheel', 'scratch', 'cups', 'coin', 'dice', 'jar']);$n$);

update app.schema_marker set version = 89, applied_at = now();
