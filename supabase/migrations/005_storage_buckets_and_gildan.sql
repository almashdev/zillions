-- ============================================================
-- ZILLIONS PLATFORM — Storage Buckets & Additional Products
-- ============================================================

-- ─── Storage Buckets ───────────────────────────────────────
-- Creates private buckets for design files and canvas renders.
-- Service role bypasses RLS so no explicit policy needed for
-- server-side access. Signed URLs are used for customer reads.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  (
    'design-uploads',
    'design-uploads',
    false,
    52428800,  -- 50 MB
    array[
      'image/png',
      'image/jpeg',
      'image/gif',
      'image/svg+xml',
      'application/pdf',
      'application/postscript',
      'image/vnd.adobe.photoshop'
    ]
  ),
  (
    'canvas-renders',
    'canvas-renders',
    false,
    10485760,  -- 10 MB
    array['image/png']
  )
on conflict (id) do nothing;

-- ─── Additional Products (Gildan & District) ───────────────

insert into products
  (sanmar_style, name, description, product_type, brand, available_methods, variants, base_price)
values

(
  'G500',
  'Gildan Heavy Cotton T-Shirt',
  '5.3-oz 100% cotton (Sport Grey is 90/10 cotton/poly). Pre-shrunk. Seamless double-needle collar. The volume workhorse of the industry — widest size and color range.',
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
