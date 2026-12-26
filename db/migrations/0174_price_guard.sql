-- 0174 A typed discount is checked before the customer sees it (REQ-112).
-- Fault: Sales could type 5000 for 50 on a quote, or take almost a whole order off, and the customer got it at once.
--   More than discount_max_pct (setting "quote") off a quote or an order needs an Admin. Codes, rewards and prizes are not counted.
-- Test: db/tests/99_zzzzzzzzzzz_price_guard.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

update zil.settings set value = value || '{"discount_max_pct": 30}'::jsonb,
  label = 'Quotes: days a quote stays open, when the reminder goes, the number prefix, and the largest discount in percent that Sales and Support give alone' where key = 'quote';

-- p_off: every typed discount so far, this one included; p_of: the price before them
create function app.discount_check(p_off bigint, p_of bigint, p_staff uuid) returns void language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare v_pct integer := coalesce((app.setting('quote') ->> 'discount_max_pct')::integer, 30);
begin
  if p_off * 100 > p_of * v_pct and not exists (select 1 from app.staff where id = p_staff and active and (owner or role = 'admin')) then
    raise exception 'A discount of % on % is more than % percent, so an Admin gives it. Check the amount or ask one.', app.money(p_off), app.money(p_of), v_pct using errcode = '22023';
  end if;
end $$;
revoke execute on function app.discount_check(bigint, bigint, uuid) from public, anon, authenticated, service_role;

select pg_temp.patch_fn('app.quote_save(jsonb, uuid)'::regprocedure, $o$v_tenant uuid;$o$,
  $n$v_tenant uuid; v_low bigint;$n$);
select pg_temp.patch_fn('app.quote_save(jsonb, uuid)'::regprocedure, $o$  if v_days not between 1 and 90 then$o$,
  $n$  -- a discount an Admin gave before stays when the quote does not get cheaper
  -- a lower price on the same line of a quote that is out is a discount too; a line taken off or fewer pieces is less work
  select coalesce(sum(greatest(o.unit - (n ->> 'unit_cents')::bigint, 0) * (n ->> 'quantity')::bigint + greatest(o.setup - (n ->> 'setup_cents')::bigint, 0)), 0) into v_low
    from jsonb_array_elements(v_lines) n join lateral (select (y ->> 'unit_cents')::bigint as unit, coalesce(y ->> 'setup_cents', '0')::bigint as setup from zil.quotes x, jsonb_array_elements(x.lines) y
      where x.id::text = p ->> 'id' and x.status <> 'draft' and lower(y ->> 'description') = lower(n ->> 'description') and y ->> 'print_method' = n ->> 'print_method'
        and not exists (select 1 from jsonb_array_elements(v_lines) k where lower(k ->> 'description') = lower(y ->> 'description') and k ->> 'print_method' = y ->> 'print_method' and k -> 'unit_cents' = y -> 'unit_cents' and k -> 'setup_cents' = y -> 'setup_cents')
      order by 1 desc, 2 desc limit 1) o on true
    where not exists (select 1 from zil.quotes x, jsonb_array_elements(x.lines) y where x.id::text = p ->> 'id' and lower(y ->> 'description') = lower(n ->> 'description') and y ->> 'print_method' = n ->> 'print_method' and n -> 'unit_cents' = y -> 'unit_cents' and n -> 'setup_cents' = y -> 'setup_cents');
  if v_low > 0 or v_disc > 0 and not exists (select 1 from zil.quotes x where x.id::text = p ->> 'id' and v_disc <= x.discount_cents and v_sub >= x.subtotal_cents) then perform app.discount_check(v_low + v_disc, v_low + v_sub, p_staff); end if;
  if v_days not between 1 and 90 then$n$);

-- the discount of the quote and the amounts taken off before count too
select pg_temp.patch_fn('app.order_charge(jsonb, uuid)'::regprocedure, $o$To give everything back, cancel the order.' using errcode = '22023'; end if;$o$,
  $n$To give everything back, cancel the order.' using errcode = '22023'; end if;
  if v_do = 'less' or v_do = 'remove' and c.amount_cents > 0 and exists (select 1 from zil.order_charges x where x.order_id = o.id and x.removed_at is null and x.amount_cents < 0 and x.created_at >= c.created_at) then
    perform app.discount_check(coalesce(v_cents, 0) + coalesce((select -sum(x.amount_cents) from zil.order_charges x where x.order_id = o.id and x.removed_at is null and x.amount_cents < 0), 0)::bigint
      + coalesce((select x.discount_cents from zil.quotes x where x.order_id = o.id and x.status = 'approved' limit 1), 0), v_sub, p_staff);
  end if;$n$);

update app.schema_marker set version = 174, applied_at = now();
