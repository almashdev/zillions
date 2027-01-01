-- 0225 A typed amount is read in the database as on the site and in the app (platform REQ-120): amountText of the kit. Three digits after a
-- comma are thousands, except after a leading zero: "0,005" is 0.005, no longer 5. Any other single comma is the point.
-- Test: db/tests/36_amount_comma.sql.
create or replace function app.amount_text(p text) returns text language sql immutable set search_path = pg_catalog, pg_temp as $$
  select case
    when position(',' in t) = 0 then t
    when t !~ ',[^.]*$' then replace(t, ',', '')
    when position('.' in t) > 0 then translate(t, ',.', '.')
    when t ~ '^-?[1-9][0-9]{0,2}(,[0-9]{3})+$' or t ~ ',.*,' then replace(t, ',', '')
    else replace(t, ',', '.') end
  from (select regexp_replace(translate(coalesce(p, ''), chr(1643) || chr(160) || chr(8239), '.'), '[$[:space:]]', '', 'g')) x(t)   -- also the two no-break spaces of 1 250,50
$$;
revoke all on function app.amount_text(text) from public, anon, authenticated, service_role;

update app.schema_marker set version = 225, applied_at = now();
