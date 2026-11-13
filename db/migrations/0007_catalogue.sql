-- Catalogue: storefronts (tenants), products and print areas. From the existing site's migrations 001, 003, 004, 005, 007
-- (public.tenants, products, product_print_areas), moved into schema zil with text checks in place of enums.
create extension if not exists pg_trgm with schema public;

create table zil.tenants (
  id                uuid primary key default gen_random_uuid(),
  slug              text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,40}$'),
  custom_domain     text unique check (custom_domain = lower(custom_domain)),
  name              text not null,
  logo_url          text,
  brand_colors      jsonb not null default '{"primary":"#cc0000","secondary":"#0a0a0a"}',
  plan              text not null default 'free' check (plan in ('free', 'paid')),
  stripe_account_id text,
  platform_fee_pct  numeric(4,2) not null default 7.00 check (platform_fee_pct between 0 and 50),
  is_active         boolean not null default true,
  is_zillions       boolean not null default false,
  contact_email     text not null,
  contact_phone     text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create unique index tenants_one_root on zil.tenants (is_zillions) where is_zillions;
insert into zil.tenants (slug, name, plan, platform_fee_pct, is_zillions, contact_email) values ('zillions', 'Zillions', 'paid', 0, true, 'hello@zillions.ink');

create table zil.products (
  id                uuid primary key default gen_random_uuid(),
  slug              text unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,80}$'),
  sanmar_style      text unique,
  name              text not null,
  description       text not null default '',
  product_type      text not null check (product_type in ('t-shirt', 'hoodie', 'crewneck', 'hat-snapback', 'hat-fitted', 'hat-dad', 'tote-bag', 'long-sleeve', 'polo', 'jacket', 'promo')),
  brand             text not null default '',
  available_methods text[] not null default '{screen_print,embroidery,dtf,dtg}' check (available_methods <@ array['screen_print', 'embroidery', 'dtf', 'dtg']),
  variants          jsonb not null default '[]',
  base_price        numeric(8,2) not null check (base_price >= 0),
  is_active         boolean not null default true,
  synced_at         timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index products_name_trgm on zil.products using gin (name public.gin_trgm_ops);
create index products_type_idx on zil.products (product_type) where is_active;

create table zil.product_print_areas (
  id                uuid primary key default gen_random_uuid(),
  product_type      text not null,
  location          text not null check (location in ('front', 'back', 'left_chest', 'right_chest', 'left_sleeve', 'right_sleeve', 'hood', 'under_brim')),
  label             text not null,
  max_width_inches  numeric(5,2) not null,
  max_height_inches numeric(5,2) not null,
  canvas_x_pct      numeric(5,2) not null,
  canvas_y_pct      numeric(5,2) not null,
  canvas_width_pct  numeric(5,2) not null,
  canvas_height_pct numeric(5,2) not null,
  available_methods text[] not null,
  created_at        timestamptz not null default now(),
  unique (product_type, location)
);

do $$
declare t text;
begin
  foreach t in array array['tenants', 'products', 'product_print_areas'] loop
    execute format('alter table zil.%I enable row level security', t);
    execute format('revoke all on zil.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- Seed: print areas per product type (existing 003) and the starter catalogue (existing 004 and 005).


insert into zil.product_print_areas
  (product_type, location, label, max_width_inches, max_height_inches,
   canvas_x_pct, canvas_y_pct, canvas_width_pct, canvas_height_pct, available_methods)
values
  ('t-shirt', 'front',       'Front',       14, 16, 25, 25, 50, 50, '{screen_print,embroidery,dtf,dtg}'),
  ('t-shirt', 'back',        'Back',        14, 16, 25, 20, 50, 55, '{screen_print,embroidery,dtf,dtg}'),
  ('t-shirt', 'left_chest',  'Left Chest',   4,  4, 28, 30, 18, 18, '{screen_print,embroidery,dtf,dtg}'),
  ('t-shirt', 'right_chest', 'Right Chest',  4,  4, 54, 30, 18, 18, '{screen_print,embroidery,dtf,dtg}'),
  ('t-shirt', 'left_sleeve', 'Left Sleeve',  3,  8, 10, 35, 12, 25, '{screen_print,dtf,dtg}'),
  ('t-shirt', 'right_sleeve','Right Sleeve', 3,  8, 78, 35, 12, 25, '{screen_print,dtf,dtg}');


insert into zil.product_print_areas
  (product_type, location, label, max_width_inches, max_height_inches,
   canvas_x_pct, canvas_y_pct, canvas_width_pct, canvas_height_pct, available_methods)
values
  ('hoodie', 'front',       'Front',       14, 16, 25, 30, 50, 45, '{screen_print,embroidery,dtf,dtg}'),
  ('hoodie', 'back',        'Back',        14, 16, 25, 20, 50, 55, '{screen_print,embroidery,dtf,dtg}'),
  ('hoodie', 'left_chest',  'Left Chest',   4,  4, 28, 35, 18, 18, '{screen_print,embroidery,dtf,dtg}'),
  ('hoodie', 'right_chest', 'Right Chest',  4,  4, 54, 35, 18, 18, '{screen_print,embroidery,dtf,dtg}'),
  ('hoodie', 'hood',        'Hood',         6,  4, 32, 10, 36, 18, '{screen_print,dtf,dtg}'),
  ('hoodie', 'left_sleeve', 'Left Sleeve',  3, 10,  8, 35, 12, 30, '{screen_print,dtf,dtg}'),
  ('hoodie', 'right_sleeve','Right Sleeve', 3, 10, 80, 35, 12, 30, '{screen_print,dtf,dtg}');


insert into zil.product_print_areas
  (product_type, location, label, max_width_inches, max_height_inches,
   canvas_x_pct, canvas_y_pct, canvas_width_pct, canvas_height_pct, available_methods)
values
  ('crewneck', 'front',       'Front',       14, 16, 25, 28, 50, 48, '{screen_print,embroidery,dtf,dtg}'),
  ('crewneck', 'back',        'Back',        14, 16, 25, 20, 50, 55, '{screen_print,embroidery,dtf,dtg}'),
  ('crewneck', 'left_chest',  'Left Chest',   4,  4, 28, 33, 18, 18, '{screen_print,embroidery,dtf,dtg}'),
  ('crewneck', 'right_chest', 'Right Chest',  4,  4, 54, 33, 18, 18, '{screen_print,embroidery,dtf,dtg}'),
  ('crewneck', 'left_sleeve', 'Left Sleeve',  3,  8, 10, 35, 12, 25, '{screen_print,dtf,dtg}'),
  ('crewneck', 'right_sleeve','Right Sleeve', 3,  8, 78, 35, 12, 25, '{screen_print,dtf,dtg}');


insert into zil.product_print_areas
  (product_type, location, label, max_width_inches, max_height_inches,
   canvas_x_pct, canvas_y_pct, canvas_width_pct, canvas_height_pct, available_methods)
values
  ('hat-snapback', 'front',       'Front',       4, 3, 25, 25, 50, 45, '{screen_print,embroidery,dtf}'),
  ('hat-snapback', 'left_chest',  'Left Side',   3, 2, 10, 30, 20, 35, '{screen_print,embroidery,dtf}'),
  ('hat-snapback', 'right_chest', 'Right Side',  3, 2, 70, 30, 20, 35, '{screen_print,embroidery,dtf}'),
  ('hat-snapback', 'back',        'Back',        3, 2, 28, 25, 44, 40, '{screen_print,embroidery,dtf}'),
  ('hat-snapback', 'under_brim',  'Under Brim',  3, 2, 25, 60, 50, 30, '{screen_print,dtf}');


insert into zil.product_print_areas
  (product_type, location, label, max_width_inches, max_height_inches,
   canvas_x_pct, canvas_y_pct, canvas_width_pct, canvas_height_pct, available_methods)
values
  ('hat-fitted', 'front',       'Front',      4, 3, 25, 25, 50, 45, '{screen_print,embroidery,dtf}'),
  ('hat-fitted', 'left_chest',  'Left Side',  3, 2, 10, 30, 20, 35, '{screen_print,embroidery,dtf}'),
  ('hat-fitted', 'right_chest', 'Right Side', 3, 2, 70, 30, 20, 35, '{screen_print,embroidery,dtf}'),
  ('hat-fitted', 'back',        'Back',       3, 2, 28, 25, 44, 40, '{screen_print,embroidery,dtf}');


insert into zil.product_print_areas
  (product_type, location, label, max_width_inches, max_height_inches,
   canvas_x_pct, canvas_y_pct, canvas_width_pct, canvas_height_pct, available_methods)
values
  ('hat-dad', 'front',       'Front',      4, 3, 25, 25, 50, 45, '{screen_print,embroidery,dtf}'),
  ('hat-dad', 'left_chest',  'Left Side',  3, 2, 10, 30, 20, 35, '{screen_print,embroidery,dtf}'),
  ('hat-dad', 'right_chest', 'Right Side', 3, 2, 70, 30, 20, 35, '{screen_print,embroidery,dtf}'),
  ('hat-dad', 'back',        'Back',       3, 2, 28, 25, 44, 40, '{screen_print,embroidery,dtf}');


insert into zil.product_print_areas
  (product_type, location, label, max_width_inches, max_height_inches,
   canvas_x_pct, canvas_y_pct, canvas_width_pct, canvas_height_pct, available_methods)
values
  ('tote-bag', 'front', 'Front', 10, 12, 15, 15, 70, 70, '{screen_print,dtf,dtg}'),
  ('tote-bag', 'back',  'Back',  10, 12, 15, 15, 70, 70, '{screen_print,dtf,dtg}');


insert into zil.product_print_areas
  (product_type, location, label, max_width_inches, max_height_inches,
   canvas_x_pct, canvas_y_pct, canvas_width_pct, canvas_height_pct, available_methods)
values
  ('long-sleeve', 'front',       'Front',       14, 16, 25, 25, 50, 50, '{screen_print,embroidery,dtf,dtg}'),
  ('long-sleeve', 'back',        'Back',        14, 16, 25, 20, 50, 55, '{screen_print,embroidery,dtf,dtg}'),
  ('long-sleeve', 'left_chest',  'Left Chest',   4,  4, 28, 30, 18, 18, '{screen_print,embroidery,dtf,dtg}'),
  ('long-sleeve', 'left_sleeve', 'Left Sleeve',  3, 12,  8, 35, 12, 40, '{screen_print,dtf,dtg}'),
  ('long-sleeve', 'right_sleeve','Right Sleeve', 3, 12, 80, 35, 12, 40, '{screen_print,dtf,dtg}');


insert into zil.product_print_areas
  (product_type, location, label, max_width_inches, max_height_inches,
   canvas_x_pct, canvas_y_pct, canvas_width_pct, canvas_height_pct, available_methods)
values
  ('polo', 'left_chest',  'Left Chest',  4, 4, 28, 30, 18, 18, '{screen_print,embroidery,dtf}'),
  ('polo', 'back',        'Back',        10, 12, 25, 20, 50, 55, '{screen_print,embroidery,dtf}'),
  ('polo', 'right_chest', 'Right Chest',  4,  4, 54, 30, 18, 18, '{screen_print,embroidery,dtf}');


insert into zil.product_print_areas
  (product_type, location, label, max_width_inches, max_height_inches,
   canvas_x_pct, canvas_y_pct, canvas_width_pct, canvas_height_pct, available_methods)
values
  ('jacket', 'left_chest',  'Left Chest',  4,  4, 28, 30, 18, 18, '{screen_print,embroidery,dtf}'),
  ('jacket', 'back',        'Back',        14, 16, 25, 20, 50, 55, '{screen_print,embroidery,dtf}'),
  ('jacket', 'right_chest', 'Right Chest',  4,  4, 54, 30, 18, 18, '{screen_print,embroidery,dtf}'),
  ('jacket', 'left_sleeve', 'Left Sleeve',  3, 10,  8, 35, 12, 30, '{screen_print,dtf}'),
  ('jacket', 'right_sleeve','Right Sleeve', 3, 10, 80, 35, 12, 30, '{screen_print,dtf}');

insert into zil.products
  (sanmar_style, name, description, product_type, brand, available_methods, variants, base_price)
values

(
  'PC61',
  'Port & Company Essential T-Shirt',
  'The go-to tee for everyday wear. 100% cotton, pre-shrunk, classic fit. Available in 50+ colors.',
  't-shirt', 'Port & Company',
  '{screen_print,embroidery,dtf,dtg}',
  '[
    {"color":"White","color_hex":"#FFFFFF","sizes":["S","M","L","XL","2XL","3XL"],"images":[]},
    {"color":"Black","color_hex":"#000000","sizes":["S","M","L","XL","2XL","3XL"],"images":[]},
    {"color":"Navy","color_hex":"#1B2A4A","sizes":["S","M","L","XL","2XL","3XL"],"images":[]},
    {"color":"Red","color_hex":"#CC0000","sizes":["S","M","L","XL","2XL","3XL"],"images":[]},
    {"color":"Royal Blue","color_hex":"#2255AA","sizes":["S","M","L","XL","2XL","3XL"],"images":[]},
    {"color":"Ash","color_hex":"#C8C8C0","sizes":["S","M","L","XL","2XL","3XL"],"images":[]}
  ]',
  8.00
),
(
  'PC54',
  'Port & Company Core Cotton T-Shirt',
  'Soft, durable, and budget-friendly. 100% ring-spun cotton. Ideal for large runs.',
  't-shirt', 'Port & Company',
  '{screen_print,embroidery,dtf,dtg}',
  '[
    {"color":"White","color_hex":"#FFFFFF","sizes":["S","M","L","XL","2XL","3XL"],"images":[]},
    {"color":"Black","color_hex":"#000000","sizes":["S","M","L","XL","2XL","3XL"],"images":[]},
    {"color":"Athletic Heather","color_hex":"#8C8C8C","sizes":["S","M","L","XL","2XL","3XL"],"images":[]}
  ]',
  8.00
),

(
  'PC90H',
  'Port & Company Essential Fleece Pullover Hooded Sweatshirt',
  'Warm, comfortable, and versatile. 50/50 cotton/poly blend fleece. Classic pullover hoodie.',
  'hoodie', 'Port & Company',
  '{screen_print,embroidery,dtf,dtg}',
  '[
    {"color":"Jet Black","color_hex":"#0A0A0A","sizes":["S","M","L","XL","2XL","3XL"],"images":[]},
    {"color":"White","color_hex":"#FFFFFF","sizes":["S","M","L","XL","2XL","3XL"],"images":[]},
    {"color":"Athletic Heather","color_hex":"#8C8C8C","sizes":["S","M","L","XL","2XL","3XL"],"images":[]},
    {"color":"Navy","color_hex":"#1B2A4A","sizes":["S","M","L","XL","2XL","3XL"],"images":[]},
    {"color":"Dark Green","color_hex":"#1A4A2A","sizes":["S","M","L","XL","2XL","3XL"],"images":[]}
  ]',
  22.00
),
(
  'PC78H',
  'Port & Company Core Fleece Pullover Hooded Sweatshirt',
  'Classic hoodie at an unbeatable price. 50/50 cotton/poly. Double-needle stitching throughout.',
  'hoodie', 'Port & Company',
  '{screen_print,embroidery,dtf,dtg}',
  '[
    {"color":"Jet Black","color_hex":"#0A0A0A","sizes":["S","M","L","XL","2XL","3XL"],"images":[]},
    {"color":"White","color_hex":"#FFFFFF","sizes":["S","M","L","XL","2XL","3XL"],"images":[]},
    {"color":"Maroon","color_hex":"#6B0000","sizes":["S","M","L","XL","2XL","3XL"],"images":[]}
  ]',
  22.00
),

(
  'PC90',
  'Port & Company Essential Fleece Crewneck Sweatshirt',
  'A timeless crew with a soft fleece interior. 50/50 cotton/poly. Perfect for layering.',
  'crewneck', 'Port & Company',
  '{screen_print,embroidery,dtf,dtg}',
  '[
    {"color":"Jet Black","color_hex":"#0A0A0A","sizes":["S","M","L","XL","2XL","3XL"],"images":[]},
    {"color":"White","color_hex":"#FFFFFF","sizes":["S","M","L","XL","2XL","3XL"],"images":[]},
    {"color":"Athletic Heather","color_hex":"#8C8C8C","sizes":["S","M","L","XL","2XL","3XL"],"images":[]},
    {"color":"Cardinal","color_hex":"#8B1A1A","sizes":["S","M","L","XL","2XL","3XL"],"images":[]}
  ]',
  18.00
),

(
  'C112',
  'Port Authority Snapback Trucker Cap',
  'Structured, mid-profile cap with a flat bill. Snapback closure. One size fits most.',
  'hat-snapback', 'Port Authority',
  '{screen_print,embroidery,dtf}',
  '[
    {"color":"Black/Black","color_hex":"#0A0A0A","sizes":["One Size"],"images":[]},
    {"color":"White/White","color_hex":"#FFFFFF","sizes":["One Size"],"images":[]},
    {"color":"Black/White","color_hex":"#0A0A0A","sizes":["One Size"],"images":[]},
    {"color":"Navy/White","color_hex":"#1B2A4A","sizes":["One Size"],"images":[]},
    {"color":"Red/White","color_hex":"#CC0000","sizes":["One Size"],"images":[]}
  ]',
  12.00
),
(
  'C808',
  'Port Authority Flexfit Cap',
  'Low-profile structured cap with a comfortable stretch fit. Available in S/M and L/XL.',
  'hat-fitted', 'Port Authority',
  '{screen_print,embroidery,dtf}',
  '[
    {"color":"Black","color_hex":"#0A0A0A","sizes":["S/M","L/XL"],"images":[]},
    {"color":"Navy","color_hex":"#1B2A4A","sizes":["S/M","L/XL"],"images":[]},
    {"color":"White","color_hex":"#FFFFFF","sizes":["S/M","L/XL"],"images":[]}
  ]',
  14.00
),
(
  'C830',
  'Port Authority Garment Washed Cap',
  'Unstructured, low-profile dad hat with a curved bill and velcro strap. Washed for a broken-in look.',
  'hat-dad', 'Port Authority',
  '{screen_print,embroidery,dtf}',
  '[
    {"color":"Washed Black","color_hex":"#222222","sizes":["One Size"],"images":[]},
    {"color":"Washed Navy","color_hex":"#2B3D6B","sizes":["One Size"],"images":[]},
    {"color":"Washed White","color_hex":"#F0F0F0","sizes":["One Size"],"images":[]}
  ]',
  10.00
),

(
  'B100',
  'Port Authority Tote Bag',
  'Natural cotton canvas. 15" x 14" x 3". Reinforced handles and flat bottom. Great for branding.',
  'tote-bag', 'Port Authority',
  '{screen_print,dtf,dtg}',
  '[
    {"color":"Natural","color_hex":"#F5DEB3","sizes":["One Size"],"images":[]},
    {"color":"Black","color_hex":"#0A0A0A","sizes":["One Size"],"images":[]}
  ]',
  8.00
),

(
  'PC61LS',
  'Port & Company Essential Long Sleeve T-Shirt',
  'The everyday tee, in long sleeve. 100% cotton, same great fit as the PC61.',
  'long-sleeve', 'Port & Company',
  '{screen_print,embroidery,dtf,dtg}',
  '[
    {"color":"White","color_hex":"#FFFFFF","sizes":["S","M","L","XL","2XL","3XL"],"images":[]},
    {"color":"Black","color_hex":"#000000","sizes":["S","M","L","XL","2XL","3XL"],"images":[]},
    {"color":"Navy","color_hex":"#1B2A4A","sizes":["S","M","L","XL","2XL","3XL"],"images":[]}
  ]',
  14.00
);

insert into zil.products
  (sanmar_style, name, description, product_type, brand, available_methods, variants, base_price)
values

(
  'G500',
  'Gildan Heavy Cotton T-Shirt',
  '5.3-oz 100% cotton (Sport Grey is 90/10 cotton/poly). Pre-shrunk. Seamless double-needle collar. The volume workhorse of the industry, widest size and color range.',
  't-shirt', 'Gildan',
  '{screen_print,dtf,dtg}',
  '[
    {"color":"White","color_hex":"#FFFFFF","sizes":["S","M","L","XL","2XL","3XL","4XL","5XL"],"images":[]},
    {"color":"Black","color_hex":"#0A0A0A","sizes":["S","M","L","XL","2XL","3XL","4XL","5XL"],"images":[]},
    {"color":"Sport Grey","color_hex":"#A9A9A9","sizes":["S","M","L","XL","2XL","3XL"],"images":[]},
    {"color":"Forest Green","color_hex":"#2D5A27","sizes":["S","M","L","XL","2XL"],"images":[]},
    {"color":"Red","color_hex":"#C8102E","sizes":["S","M","L","XL","2XL","3XL"],"images":[]},
    {"color":"Royal","color_hex":"#1C4DAA","sizes":["S","M","L","XL","2XL","3XL"],"images":[]},
    {"color":"Maroon","color_hex":"#7B1C3C","sizes":["S","M","L","XL","2XL"],"images":[]}
  ]',
  7.00
),

(
  'DT6000',
  'District Very Important Tee',
  '4.3-oz 60/40 combed ring-spun cotton/polyester. Super-soft with a retail-fashion fit. Ideal for boutique brands and lifestyle merch.',
  't-shirt', 'District',
  '{screen_print,dtf,dtg}',
  '[
    {"color":"White","color_hex":"#FFFFFF","sizes":["XS","S","M","L","XL","2XL","3XL","4XL"],"images":[]},
    {"color":"Jet Black","color_hex":"#0D0D0D","sizes":["XS","S","M","L","XL","2XL","3XL","4XL"],"images":[]},
    {"color":"New Navy","color_hex":"#1B2A5C","sizes":["XS","S","M","L","XL","2XL","3XL"],"images":[]},
    {"color":"Deep Teal","color_hex":"#3D7C78","sizes":["XS","S","M","L","XL","2XL"],"images":[]},
    {"color":"Heathered Slate","color_hex":"#8C96A0","sizes":["XS","S","M","L","XL","2XL"],"images":[]}
  ]',
  11.00
),

(
  'G185',
  'Gildan Heavy Blend Hooded Sweatshirt',
  '8-oz 50/50 cotton/polyester. Double-lined hood with matching drawstring. Knit cuffs and waistband with spandex. Air jet yarn for softer feel.',
  'hoodie', 'Gildan',
  '{screen_print,dtf,embroidery}',
  '[
    {"color":"White","color_hex":"#FFFFFF","sizes":["S","M","L","XL","2XL","3XL","4XL","5XL"],"images":[]},
    {"color":"Black","color_hex":"#0A0A0A","sizes":["S","M","L","XL","2XL","3XL","4XL","5XL"],"images":[]},
    {"color":"Sport Grey","color_hex":"#A9A9A9","sizes":["S","M","L","XL","2XL","3XL"],"images":[]},
    {"color":"Carolina Blue","color_hex":"#7BAFD4","sizes":["S","M","L","XL","2XL","3XL"],"images":[]},
    {"color":"Forest Green","color_hex":"#2D5A27","sizes":["S","M","L","XL","2XL"],"images":[]},
    {"color":"Navy","color_hex":"#1F2B5E","sizes":["S","M","L","XL","2XL","3XL"],"images":[]}
  ]',
  20.00
),

(
  'BG100',
  'Port Authority Large Tote Bag',
  '600D polyester. 15" H x 16" W x 5" D. Reinforced handles, front slip pocket. Perfect for branded giveaways, retail, or daily use.',
  'tote-bag', 'Port Authority',
  '{screen_print,dtf,embroidery}',
  '[
    {"color":"Black","color_hex":"#0A0A0A","sizes":["One Size"],"images":[]},
    {"color":"Navy","color_hex":"#1F2B5E","sizes":["One Size"],"images":[]},
    {"color":"Red","color_hex":"#C8102E","sizes":["One Size"],"images":[]},
    {"color":"Royal","color_hex":"#1C4DAA","sizes":["One Size"],"images":[]}
  ]',
  9.50
);

update zil.products set slug = trim(both '-' from regexp_replace(lower(name || '-' || coalesce(sanmar_style, '')), '[^a-z0-9]+', '-', 'g')) where slug is null;
alter table zil.products alter column slug set not null;

-- The host map the site caches: every active storefront with what the layout needs.
create function app.tenant_map() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'slug', slug, 'custom_domain', custom_domain, 'name', name, 'plan', plan, 'logo_url', logo_url,
    'brand_colors', brand_colors, 'contact_email', contact_email, 'contact_phone', contact_phone, 'is_zillions', is_zillions, 'is_active', is_active)), '[]'::jsonb)
  from zil.tenants
$$;

create function app.product_json(p zil.products) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', p.id, 'slug', p.slug, 'sanmar_style', p.sanmar_style, 'name', p.name, 'description', p.description, 'product_type', p.product_type,
    'brand', p.brand, 'available_methods', to_jsonb(p.available_methods), 'variants', p.variants, 'base_price', p.base_price, 'is_active', p.is_active,
    'updated_at', p.updated_at)
$$;

-- One query for the catalogue page: filter by type and search, newest name order, with the total for paging.
create function app.products_list(p jsonb default '{}'::jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_type text := nullif(p ->> 'type', '');
  v_q    text := nullif(trim(p ->> 'q'), '');
  v_method text := nullif(p ->> 'method', '');
  v_limit int := least(greatest(coalesce((p ->> 'limit')::int, 24), 1), 200);
  v_offset int := greatest(coalesce((p ->> 'offset')::int, 0), 0);
  v_rows jsonb; v_total int;
begin
  select count(*) into v_total from zil.products x
   where x.is_active and (v_type is null or x.product_type = v_type) and (v_method is null or v_method = any (x.available_methods))
     and (v_q is null or x.name ilike '%' || replace(replace(v_q, '%', ''), '_', '') || '%' or x.brand ilike '%' || replace(replace(v_q, '%', ''), '_', '') || '%');
  select coalesce(jsonb_agg(app.product_json(x) order by x.name), '[]'::jsonb) into v_rows from (
    select * from zil.products x
     where x.is_active and (v_type is null or x.product_type = v_type) and (v_method is null or v_method = any (x.available_methods))
       and (v_q is null or x.name ilike '%' || replace(replace(v_q, '%', ''), '_', '') || '%' or x.brand ilike '%' || replace(replace(v_q, '%', ''), '_', '') || '%')
     order by x.name limit v_limit offset v_offset) x;
  return jsonb_build_object('rows', v_rows, 'total', v_total);
end $$;

-- A product by id or slug, with its print areas (one read for the product page).
create function app.product_get(p_ref text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('product', app.product_json(x),
    'print_areas', (select coalesce(jsonb_agg(to_jsonb(a) - 'created_at' order by a.label), '[]'::jsonb) from zil.product_print_areas a where a.product_type = x.product_type))
  from zil.products x
  where x.is_active and (x.slug = p_ref or (p_ref ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' and x.id = p_ref::uuid))
$$;

revoke all on function app.tenant_map(), app.product_json(zil.products), app.products_list(jsonb), app.product_get(text) from public, anon, authenticated;
grant execute on function app.tenant_map(), app.products_list(jsonb), app.product_get(text) to service_role;
update app.schema_marker set version = 7, applied_at = now();
