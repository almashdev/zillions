-- 0223 "12,50" is twelve and a half in the database too (platform REQ-120). Every amount staff type was read by taking its commas out, so a
-- decimal comma (a French keyboard, or a phone set to such a region) turned 12,50 into 1,250. One function now reads a typed amount.
-- Test: db/tests/36_amount_comma.sql.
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

-- "$1,250.50" is 1250.50 and "12,50" is 12.50, as src/lib/typed-money.ts reads them. Words stay words: each caller still refuses what is no amount.
create function app.amount_text(p text) returns text language sql immutable set search_path = pg_catalog, pg_temp as $$
  select case when t ~ '^-?[0-9.,]*,[0-9]{1,2}$' then regexp_replace(regexp_replace(t, ',[0-9]+$', ''), '[.,]', '', 'g') || '.' || substring(t from '[0-9]+$') else replace(t, ',', '') end
  from (select regexp_replace(coalesce(p, ''), '[$[:space:]]', '', 'g')) x(t)
$$;
revoke all on function app.amount_text(text) from public, anon, authenticated, service_role;

select pg_temp.patch_fn('app.order_payment(jsonb,uuid)'::regprocedure, $o$replace(btrim(coalesce(p ->> 'amount', '')), ',', '')$o$, $n$app.amount_text(p ->> 'amount')$n$);
select pg_temp.patch_fn('app.order_payment(jsonb,uuid)'::regprocedure, $o$replace(btrim(p ->> 'amount'), ',', '')$o$, $n$app.amount_text(p ->> 'amount')$n$);
select pg_temp.patch_fn('app.order_charge(jsonb,uuid)'::regprocedure, $o$replace(btrim(coalesce(p ->> 'amount', '')), ',', '')$o$, $n$app.amount_text(p ->> 'amount')$n$);
select pg_temp.patch_fn('app.order_charge(jsonb,uuid)'::regprocedure, $o$replace(btrim(p ->> 'amount'), ',', '')$o$, $n$app.amount_text(p ->> 'amount')$n$);
select pg_temp.patch_fn('app.order_payment_fix(jsonb,uuid)'::regprocedure, $o$replace(replace(btrim(coalesce(p ->> 'amount', '')), ',', ''), '$', '')$o$, $n$app.amount_text(p ->> 'amount')$n$);
select pg_temp.patch_fn('app.shop_plan_price(jsonb,uuid)'::regprocedure, $o$replace(replace(btrim(coalesce(p ->> 'price', '')), '$', ''), ',', '')$o$, $n$app.amount_text(p ->> 'price')$n$);
select pg_temp.patch_fn('app.promo_save(jsonb,uuid)'::regprocedure, $o$replace(btrim(coalesce(p ->> 'min_order', '')), ',', '')$o$, $n$app.amount_text(p ->> 'min_order')$n$);

update app.schema_marker set version = 223, applied_at = now();
