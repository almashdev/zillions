-- ============================================================
-- ZILLIONS PLATFORM — Placeholder Products Seed
-- Replace with live SanMar API data when access is granted.
-- Base prices are Zillions customer-facing rates (2x supplier).
-- ============================================================

insert into products
  (sanmar_style, name, description, product_type, brand, available_methods, variants, base_price)
values

-- T-SHIRTS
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

-- HOODIES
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

-- CREWNECK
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

-- HATS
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

-- TOTE BAG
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

-- LONG SLEEVE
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
