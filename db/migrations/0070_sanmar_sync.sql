-- 0070 SanMar Canada sync (REQ-029): the daily Bulk Data feed fills the catalogue, the cost and the stock.
-- The site reads the feed (src/integrations/sanmar) and calls these functions; every rule is here.
-- Prices: a product made by the feed costs the SanMar regular price plus the markup below (rounded up to 5 cents).
-- A hand-priced product (price_source manual, every product before this migration) is never repriced by the feed.
-- A feed price that moves a product more than max_move_pct is held for a person; the feed's cost never reaches a customer.

alter table zil.products add column price_source text not null default 'manual' check (price_source in ('manual', 'sanmar'));

insert into zil.settings (key, value, label, public) values
  ('sanmar', '{"markup_pct": 60, "max_move_pct": 35, "min_styles": 50, "last_try_at": null, "last_ok_at": null, "last_error": null, "last_result": null,
    "po_mode": "off", "po_carrier": "PURO", "po_contact": {"name": "", "phone": "", "email": ""}}',
   'SanMar Canada: markup over cost (percent), largest price move accepted without a person (percent), fewest styles a feed must hold, last run; purchase orders by API (po_mode off, check or live), carrier, and the order contact registered with SanMar', false);

insert into zil.blank_providers (code, name, order_email, website, feed, api_kind, lead_days, notes)
values ('sanmar-canada', 'SanMar Canada', 'edi@sanmarcanada.com', 'https://www.sanmarcanada.com', 'api', 'sanmar', 3,
        'Fed by the daily Bulk Data service and ordered through the Purchase Order service (REQ-029).')
on conflict (code) do nothing;

create function app.sanmar_provider() returns uuid
language sql stable security definer set search_path = pg_catalog, pg_temp as $$ select id from zil.blank_providers where code = 'sanmar-canada' $$;

-- Once a day: due when the last good run is over 20 hours old and the last try over an hour old. Marks the try.
create function app.sanmar_begin() returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare s jsonb := app.setting('sanmar'); v_due boolean;
begin
  v_due := (nullif(s ->> 'last_ok_at', '') is null or (s ->> 'last_ok_at')::timestamptz < now() - interval '20 hours')
       and (nullif(s ->> 'last_try_at', '') is null or (s ->> 'last_try_at')::timestamptz < now() - interval '1 hour');
  if v_due then
    update zil.settings set value = jsonb_set(value, '{last_try_at}', to_jsonb(now()), true), updated_at = now() where key = 'sanmar';
  end if;
  return jsonb_build_object('due', v_due, 'min_styles', coalesce((s ->> 'min_styles')::integer, 50));
end $$;

-- Stock and cost per colour and size. cost_cents is what SanMar charges this account (the sale price while a sale runs).
create function app.sanmar_skus(p_rows jsonb) returns jsonb
language sql security definer set search_path = pg_catalog, pg_temp as $$ select app.skus_import(app.sanmar_provider(), p_rows, false) $$;

-- One row per style: style, name, description, brand, product_type, variants (color, color_hex, sizes, images), cost_cents.
create function app.sanmar_products(p_rows jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  s jsonb := app.setting('sanmar');
  m numeric := coalesce((s ->> 'markup_pct')::numeric, 60);
  mv numeric := coalesce((s ->> 'max_move_pct')::numeric, 35);
  r jsonb; o zil.products; v_cost bigint; v_price numeric; v_slug text; v_type text; v_methods text[];
  v_new integer := 0; v_upd integer := 0; v_manual integer := 0; v_skip integer := 0; v_held jsonb := '[]'::jsonb;
begin
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 5000 then raise exception 'Send up to 5,000 styles at a time.' using errcode = '22023'; end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    v_cost := case when coalesce(r ->> 'cost_cents', '') ~ '^[0-9]{1,9}$' then (r ->> 'cost_cents')::bigint end;
    v_type := r ->> 'product_type';
    if coalesce(btrim(r ->> 'style'), '') = '' or coalesce(btrim(r ->> 'name'), '') = '' or v_cost is null or v_cost = 0
       or v_type not in ('t-shirt', 'hoodie', 'crewneck', 'hat-snapback', 'hat-fitted', 'hat-dad', 'tote-bag', 'long-sleeve', 'polo', 'jacket', 'promo')
       or jsonb_typeof(r -> 'variants') <> 'array' or jsonb_array_length(r -> 'variants') = 0 then
      v_skip := v_skip + 1; continue;
    end if;
    v_price := ceil(v_cost * (1 + m / 100) / 5) * 5 / 100.0;
    v_methods := case when v_type like 'hat-%' or v_type in ('polo', 'jacket') then '{screen_print,embroidery,dtf}'::text[]
                      when v_type = 'tote-bag' then '{screen_print,dtf,dtg}'::text[]
                      when v_type = 'promo' then '{screen_print,dtf}'::text[]
                      else '{screen_print,embroidery,dtf,dtg}'::text[] end;
    select * into o from zil.products where lower(sanmar_style) = lower(btrim(r ->> 'style'));
    if not found then
      v_slug := left(trim(both '-' from regexp_replace(lower((r ->> 'name') || '-' || (r ->> 'style')), '[^a-z0-9]+', '-', 'g')), 80);
      insert into zil.products (slug, sanmar_style, name, description, product_type, brand, available_methods, variants, base_price, price_source, is_active, synced_at)
      values (v_slug, btrim(r ->> 'style'), left(btrim(r ->> 'name'), 200), left(coalesce(r ->> 'description', ''), 2000), v_type, left(coalesce(r ->> 'brand', ''), 80),
              v_methods, r -> 'variants', v_price, 'sanmar', true, now())
      on conflict (slug) do nothing;
      if found then v_new := v_new + 1; else v_skip := v_skip + 1; end if;
    elsif o.price_source = 'manual' then
      update zil.products set synced_at = now() where id = o.id;
      v_manual := v_manual + 1;
    else
      if o.base_price > 0 and abs(v_price - o.base_price) / o.base_price > mv / 100 then
        v_held := v_held || jsonb_build_array(jsonb_build_object('style', o.sanmar_style, 'was', o.base_price, 'feed', v_price));
        v_price := o.base_price;
      end if;
      update zil.products set name = left(btrim(r ->> 'name'), 200), description = left(coalesce(r ->> 'description', ''), 2000), brand = left(coalesce(r ->> 'brand', ''), 80),
             product_type = v_type, available_methods = v_methods, variants = r -> 'variants', base_price = v_price, is_active = true, synced_at = now(), updated_at = now()
       where id = o.id;
      v_upd := v_upd + 1;
    end if;
  end loop;
  return jsonb_build_object('ok', true, 'created', v_new, 'updated', v_upd, 'manual', v_manual, 'skipped', v_skip, 'held', v_held);
end $$;

-- End of a run. ok: the styles seen turn the rest of the provider's stock and feed-made products off, the run is recorded.
-- Not ok: the last good data stays, the error is recorded and Admin gets an alert (once a day per error).
create function app.sanmar_finish(p jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  v_ok boolean := coalesce((p ->> 'ok')::boolean, false); v_seen text[]; v_off integer := 0; v_off_p integer := 0; v_held jsonb := coalesce(p -> 'held', '[]'::jsonb);
  v_min integer := coalesce((app.setting('sanmar') ->> 'min_styles')::integer, 50);
begin
  if v_ok then
    select coalesce(array_agg(lower(x)), '{}') into v_seen from jsonb_array_elements_text(coalesce(p -> 'styles', '[]'::jsonb)) x;
    if cardinality(v_seen) < v_min then
      v_ok := false; p := p || jsonb_build_object('error', 'The feed held only ' || cardinality(v_seen) || ' styles; nothing was turned off.');
    else
      update zil.blank_skus set active = false, updated_at = now() where provider_id = app.sanmar_provider() and active and not (lower(style) = any (v_seen));
      get diagnostics v_off = row_count;
      update zil.products set is_active = false, updated_at = now() where price_source = 'sanmar' and is_active and not (lower(sanmar_style) = any (v_seen));
      get diagnostics v_off_p = row_count;
    end if;
  end if;
  update zil.settings set updated_at = now(), value = value
      || jsonb_build_object('last_error', case when v_ok then null else left(coalesce(p ->> 'error', 'The feed failed.'), 300) end,
                            'last_ok_at', case when v_ok then to_jsonb(now()) else value -> 'last_ok_at' end,
                            'last_result', jsonb_build_object('at', now(), 'ok', v_ok, 'styles', coalesce(cardinality(v_seen), 0), 'skus_off', v_off, 'products_off', v_off_p, 'held', jsonb_array_length(v_held)))
    where key = 'sanmar';
  if not v_ok then
    insert into app.alert (staff_id, code, tier, title, body, url, grp)
    select st.id, 'sanmar_failed', 'urgent', 'The SanMar Canada feed failed', left(coalesce(p ->> 'error', 'The feed failed.'), 300) || ' The last good catalogue stays on the site.', '/staff/alerts', 'catalogue'
      from app.staff st where st.active and st.role = 'admin'
       and not exists (select 1 from app.alert a where a.staff_id = st.id and a.code = 'sanmar_failed' and a.created_at > now() - interval '1 day');
  elsif jsonb_array_length(v_held) > 0 then
    insert into app.alert (staff_id, code, tier, title, body, url, grp)
    select st.id, 'sanmar_price_held', 'normal', jsonb_array_length(v_held) || ' SanMar price moves need a person',
           'The feed moved these prices by more than the limit, so the site kept the old price. Check the cost, then change the price by hand or raise the limit in the sanmar setting.', '/staff/alerts', 'catalogue'
      from app.staff st where st.active and st.role = 'admin';
  end if;
  perform app.live_bump(array['alerts']);
  return jsonb_build_object('ok', v_ok, 'skus_off', v_off, 'products_off', v_off_p);
end $$;

-- ---------------------------------------------------------------- purchase orders by API (Purchase Order 1.0.0)
-- po_mode off: the provider email goes as before. check: each sent order is checked with SanMar's check-only mode (orderType
-- Sample), nothing is ordered, a refusal becomes a problem a person sees. live: the order is placed and its number is kept.
alter table zil.blank_purchase_orders add column api_checked_at timestamptz, add column api_tried_at timestamptz, add column api_tries integer not null default 0;

create function app.sanmar_po_api(p_provider uuid) returns boolean
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select exists (select 1 from zil.blank_providers where id = p_provider and api_kind = 'sanmar') and coalesce(app.setting('sanmar') ->> 'po_mode', 'off') in ('check', 'live') $$;

-- With the API on, the provider's purchase order email is not sent (the API carries the order).
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $f$
declare v_def text := pg_get_functiondef(p_sig);
begin
  if position(p_old in v_def) = 0 then raise exception 'patch_fn: text not found in %', p_sig; end if;
  execute replace(v_def, p_old, p_new);
end $f$;
select pg_temp.patch_fn('app.po_send(uuid, text, uuid)'::regprocedure,
  $o$perform app.email_enqueue('provider_purchase_order', pr.order_email,$o$,
  $n$perform app.email_enqueue('provider_purchase_order', case when app.sanmar_po_api(pr.id) then null else pr.order_email end,$n$);

-- The next sent order to hand to SanMar (null when off, nothing waits, or the order contact is not set). Marks the try.
create function app.sanmar_po_next() returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare s jsonb := app.setting('sanmar'); v_mode text := coalesce(s ->> 'po_mode', 'off'); po zil.blank_purchase_orders; v_lines jsonb; c jsonb := coalesce(s -> 'po_contact', '{}'::jsonb);
begin
  if v_mode not in ('check', 'live') or coalesce(c ->> 'name', '') = '' or coalesce(c ->> 'email', '') = '' or coalesce(c ->> 'phone', '') = '' then return null; end if;
  select * into po from zil.blank_purchase_orders p
   where p.provider_id = app.sanmar_provider() and p.status = 'sent' and p.provider_ref is null and (v_mode = 'live' or p.api_checked_at is null)
     and (p.api_tried_at is null or p.api_tried_at < now() - interval '15 minutes')
   order by p.created_at limit 1 for update skip locked;
  if not found then return null; end if;
  update zil.blank_purchase_orders set api_tried_at = now(), api_tries = api_tries + 1 where id = po.id;
  select jsonb_agg(jsonb_build_object('part_id', x ->> 'provider_sku', 'qty', (x ->> 'qty')::integer)) into v_lines from jsonb_array_elements(po.lines) x;
  return jsonb_build_object('po_id', po.id, 'number', po.number, 'mode', v_mode, 'tries', po.api_tries + 1, 'ship_to', po.ship_to, 'lines', v_lines,
    'contact', c, 'carrier', coalesce(nullif(s ->> 'po_carrier', ''), 'PURO'), 'now', now());
end $$;

-- What SanMar answered. ok + check: the order passes SanMar's check. ok + live: the order is placed (transaction id kept).
-- Not ok: the order becomes a problem with SanMar's words. retry: a network failure, tried again later (after 5 tries, a problem).
create function app.sanmar_po_result(p_po uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare po zil.blank_purchase_orders; v_note text := left(coalesce(nullif(btrim(p ->> 'message'), ''), 'SanMar refused the order.'), 500);
begin
  select * into po from zil.blank_purchase_orders where id = p_po and provider_id = app.sanmar_provider() and status = 'sent' for update;
  if not found then return jsonb_build_object('ok', false, 'skipped', true); end if;
  if coalesce((p ->> 'ok')::boolean, false) then
    if p ->> 'mode' = 'live' then
      update zil.blank_purchase_orders set status = 'confirmed', confirmed_at = now(), provider_ref = left(coalesce(nullif(p ->> 'transaction_id', ''), 'api'), 80), updated_at = now() where id = po.id;
      update app.todo set done_at = now() where source = 'po_confirm:' || po.id and done_at is null;
      perform app.job_event(po.job_id, 'po_confirmed', 'provider', 'Purchase order ' || po.number || ' placed with SanMar Canada by API, order ' || coalesce(p ->> 'transaction_id', ''));
    else
      update zil.blank_purchase_orders set api_checked_at = now(), updated_at = now() where id = po.id;
      perform app.job_event(po.job_id, 'po_checked', 'system', 'Purchase order ' || po.number || ' passed the SanMar Canada check (nothing ordered yet)');
    end if;
  elsif coalesce((p ->> 'retry')::boolean, false) and po.api_tries < 5 then
    return jsonb_build_object('ok', false, 'retry', true);
  else
    update zil.blank_purchase_orders set status = 'problem', problem_note = v_note, updated_at = now() where id = po.id;
    perform app.job_flag(po.job_id, 'provider_problem', 'Purchase order ' || po.number || ' (SanMar Canada API): ' || v_note, 'system');
  end if;
  perform app.live_bump(array['fulfilment']);
  return jsonb_build_object('ok', coalesce((p ->> 'ok')::boolean, false));
end $$;

do $$
declare f text;
begin
  foreach f in array array['app.sanmar_provider()', 'app.sanmar_begin()', 'app.sanmar_skus(jsonb)', 'app.sanmar_products(jsonb)', 'app.sanmar_finish(jsonb)', 'app.sanmar_po_api(uuid)', 'app.sanmar_po_next()', 'app.sanmar_po_result(uuid, jsonb)'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

update app.schema_marker set version = 70, applied_at = now();
