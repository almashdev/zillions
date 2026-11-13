-- Settings and tax rules. New for Zillions (the existing site kept prices as constants in code).
-- Everything an Admin may change lives here: prices, fees, limits, wording. The site reads them through app.settings_public().
create schema if not exists zil;
revoke all on schema zil from public;

create table zil.settings (
  key        text primary key check (key ~ '^[a-z][a-z0-9_]{1,40}$'),
  value      jsonb not null,
  label      text not null,
  public     boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid references app.staff (id) on delete set null
);
create index settings_updated_by on zil.settings (updated_by);
alter table zil.settings enable row level security;
revoke all on zil.settings from public, anon, authenticated;

-- Sales tax by ship-to province (basis points). collect_pst stays off until the business registers in that province.
create table zil.tax_rules (
  province    text primary key check (province ~ '^[A-Z]{2}$'),
  name        text not null,
  gst_bps     integer not null default 0 check (gst_bps between 0 and 3000),
  hst_bps     integer not null default 0 check (hst_bps between 0 and 3000),
  pst_bps     integer not null default 0 check (pst_bps between 0 and 3000),
  collect_pst boolean not null default false,
  ships       boolean not null default true
);
alter table zil.tax_rules enable row level security;
revoke all on zil.tax_rules from public, anon, authenticated;
insert into zil.tax_rules (province, name, gst_bps, hst_bps, pst_bps) values
  ('AB', 'Alberta', 500, 0, 0), ('BC', 'British Columbia', 500, 0, 700), ('MB', 'Manitoba', 500, 0, 700),
  ('NB', 'New Brunswick', 0, 1500, 0), ('NL', 'Newfoundland and Labrador', 0, 1500, 0), ('NS', 'Nova Scotia', 0, 1400, 0),
  ('NT', 'Northwest Territories', 500, 0, 0), ('NU', 'Nunavut', 500, 0, 0), ('ON', 'Ontario', 0, 1300, 0),
  ('PE', 'Prince Edward Island', 0, 1500, 0), ('QC', 'Quebec', 500, 0, 998), ('SK', 'Saskatchewan', 500, 0, 600),
  ('YT', 'Yukon', 500, 0, 0);

insert into zil.settings (key, value, label, public) values
  ('site', '{"name": "Zillions", "origin": "https://zillions.ink", "support_email": "hello@zillions.ink", "city": "Toronto", "region": "ON", "country": "CA"}', 'Site name, address and support email', true),
  ('shipping', '{"free_threshold_cents": 50000, "flat_cents": 2500, "countries": ["CA"]}', 'Shipping price and free shipping threshold', true),
  ('currency', '{"usd_markup_pct": 2.5, "fallback_rate": 0.73, "rate": null, "rate_at": null}', 'US dollar display rate and markup', true),
  ('lead', '{"unassigned_minutes": 10, "waiting_hours": 24}', 'When an unassigned lead raises an alert', false),
  ('email', '{"from_name": "Zillions", "from_address": "orders@zillions.ink", "reply_to": "hello@zillions.ink", "staff_address": "team@zillions.ink", "daily_cap": 500, "footer_address": "Zillions, Toronto, Ontario, Canada"}', 'Email sender, staff inbox and daily cap', false),
  ('order', '{"number_prefix": "Z", "max_line_quantity": 10000, "min_line_quantity": 1}', 'Order numbering and limits', false),
  ('careers', '{"feed_url": "https://almash.ca/api/careers/roles?business=zillions", "apply_url": "https://almash.ca/careers/apply", "all_roles_url": "https://almash.ca/careers"}', 'Careers feed from the Almash hub', false),
  ('game', '{"enabled": true, "after_pages": 3, "code_valid_days": 7, "max_discount_cents": 7500, "prizes": [{"key": "pct5", "percent_bps": 500, "weight": 70}, {"key": "pct10", "percent_bps": 1000, "weight": 25}, {"key": "pct15", "percent_bps": 1500, "weight": 4}, {"key": "amt50", "amount_cents": 5000, "min_subtotal_cents": 50000, "weight": 1}]}', 'Discount game: prizes, odds and limits', false),
  ('bundles', '{"starter-team": 64900, "full-team": 124900, "event-pack": 99900, "merch-drop": 159900, "corporate-gift": 84900, "all-in": 249900}', 'Bundle prices in cents', true);
insert into zil.settings (key, value, label, public) values ('pricing', $json${"DTF_COLOR_MULTIPLIERS":[{"minColors":1,"maxColors":1,"multiplier":1},{"minColors":2,"maxColors":3,"multiplier":1.15},{"minColors":4,"maxColors":6,"multiplier":1.3},{"minColors":7,"maxColors":null,"multiplier":1.5}],"DTF_RATES_BY_SIZE":[{"minQty":1,"maxQty":23,"bySize":{"small":10,"medium":14,"large":18,"xl":24}},{"minQty":24,"maxQty":49,"bySize":{"small":8,"medium":11,"large":15,"xl":20}},{"minQty":50,"maxQty":99,"bySize":{"small":7,"medium":9,"large":12,"xl":16}},{"minQty":100,"maxQty":249,"bySize":{"small":6,"medium":7,"large":10,"xl":14}},{"minQty":250,"maxQty":499,"bySize":{"small":5,"medium":6,"large":8,"xl":12}},{"minQty":500,"maxQty":null,"bySize":{"small":4,"medium":5,"large":7,"xl":10}}],"DTG_RATES_BY_SIZE":{"light":[{"minQty":1,"maxQty":10,"bySize":{"small":24,"medium":40,"large":48,"xl":65.2}},{"minQty":11,"maxQty":23,"bySize":{"small":20,"medium":32,"large":38,"xl":54.8}},{"minQty":24,"maxQty":47,"bySize":{"small":16,"medium":24,"large":30,"xl":46.8}},{"minQty":48,"maxQty":144,"bySize":{"small":14,"medium":20,"large":26,"xl":42.8}},{"minQty":145,"maxQty":null,"bySize":{"small":14,"medium":20,"large":26,"xl":42.8}}],"colored":[{"minQty":1,"maxQty":10,"bySize":{"small":38,"medium":62,"large":70,"xl":88}},{"minQty":11,"maxQty":23,"bySize":{"small":30,"medium":50,"large":60,"xl":76.8}},{"minQty":24,"maxQty":47,"bySize":{"small":28,"medium":46,"large":50,"xl":67.2}},{"minQty":48,"maxQty":144,"bySize":{"small":26,"medium":38,"large":42,"xl":59.2}},{"minQty":145,"maxQty":null,"bySize":{"small":26,"medium":38,"large":42,"xl":59.2}}]},"EMBROIDERY_DIGITIZING_BASE":180,"EMBROIDERY_DIGITIZING_PER_1K_ABOVE_8K":14,"EMBROIDERY_RATES":[{"minQty":1,"maxQty":98,"byStitches":{"5000":18,"6000":20,"7000":22,"8000":24,"9000":26,"10000":28}},{"minQty":99,"maxQty":499,"byStitches":{"5000":16,"6000":18,"7000":20,"8000":22,"9000":24,"10000":26}},{"minQty":500,"maxQty":null,"byStitches":{"5000":14,"6000":16,"7000":18,"8000":20,"9000":22,"10000":24}}],"EMBROIDERY_RATE_PER_1K_ABOVE_10K":2.8,"EMBROIDERY_THREAD_COLOR_SURCHARGE":[{"minColors":1,"maxColors":3,"surchargePerPiecePerLocation":0},{"minColors":4,"maxColors":5,"surchargePerPiecePerLocation":2},{"minColors":6,"maxColors":7,"surchargePerPiecePerLocation":3.5},{"minColors":8,"maxColors":null,"surchargePerPiecePerLocation":5}],"FLAT_SHIPPING_RATE":25,"FREE_SHIPPING_THRESHOLD":500,"GARMENT_BASE_PRICES":{"t-shirt":8,"hoodie":22,"crewneck":18,"hat-snapback":12,"hat-fitted":14,"hat-dad":10,"tote-bag":8,"long-sleeve":14,"polo":20,"jacket":45,"promo":10},"QTY_TIER_BOUNDARIES":[24,50,100,250,500],"RUSH_MINIMUM_SURCHARGE":50,"SCREEN_PRINT_RATES":[{"minQty":1,"maxQty":23,"byColors":{"1":7.8,"2":9.8,"3":11.8,"4":13.8,"5":15.8,"6":17.8}},{"minQty":24,"maxQty":49,"byColors":{"1":7,"2":8,"3":9,"4":10,"5":11,"6":12}},{"minQty":50,"maxQty":99,"byColors":{"1":6,"2":7,"3":8,"4":9,"5":10,"6":11}},{"minQty":100,"maxQty":249,"byColors":{"1":5,"2":6,"3":7,"4":8,"5":9,"6":10}},{"minQty":250,"maxQty":499,"byColors":{"1":4,"2":5,"3":6,"4":7,"5":8,"6":9}},{"minQty":500,"maxQty":null,"byColors":{"1":3,"2":3.6,"3":4.2,"4":4.8,"5":5.4,"6":6}}],"SCREEN_PRINT_SETUP_PER_COLOR":100,"SPEED_BUSINESS_DAYS":{"economy":[15,20],"standard":[12,15],"rush":[7,12]},"SPEED_MULTIPLIERS":{"economy":0.95,"standard":1,"rush":1.2}}$json$, 'Decoration price tables, garment base prices, speed tiers', true);

create function app.setting(p_key text) returns jsonb
language sql stable security definer set search_path = '' as $$ select value from zil.settings where key = p_key $$;

-- What the public site may read: public settings and the tax table.
create function app.settings_public() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'settings', (select jsonb_object_agg(key, value) from zil.settings where public),
    'tax', (select jsonb_agg(jsonb_build_object('province', province, 'name', name, 'rate_bps', gst_bps + hst_bps + case when collect_pst then pst_bps else 0 end, 'ships', ships) order by province) from zil.tax_rules))
$$;

create function app.setting_set(p_key text, p_value jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if jsonb_typeof(p_value) is distinct from 'object' then raise exception 'A setting is a group of values.' using errcode = '22023'; end if;
  update zil.settings set value = p_value, updated_at = now(), updated_by = p_staff where key = p_key;
  if not found then raise exception 'That setting does not exist.' using errcode = '22023'; end if;
  return jsonb_build_object('ok', true);
end $$;

revoke all on function app.setting(text), app.settings_public(), app.setting_set(text, jsonb, uuid) from public, anon, authenticated;
grant execute on function app.setting(text), app.settings_public(), app.setting_set(text, jsonb, uuid) to service_role;
update app.schema_marker set version = 6, applied_at = now();
