-- ============================================================
-- ZILLIONS PLATFORM — Print Area Definitions Seed
-- Canvas coordinates are expressed as percentages of the
-- product image canvas (0–100). Adjust per real product photos.
-- ============================================================

-- ─── T-SHIRT ───────────────────────────────────────────────

insert into product_print_areas
  (product_type, location, label, max_width_inches, max_height_inches,
   canvas_x_pct, canvas_y_pct, canvas_width_pct, canvas_height_pct, available_methods)
values
  ('t-shirt', 'front',       'Front',       14, 16, 25, 25, 50, 50, '{screen_print,embroidery,dtf,dtg}'),
  ('t-shirt', 'back',        'Back',        14, 16, 25, 20, 50, 55, '{screen_print,embroidery,dtf,dtg}'),
  ('t-shirt', 'left_chest',  'Left Chest',   4,  4, 28, 30, 18, 18, '{screen_print,embroidery,dtf,dtg}'),
  ('t-shirt', 'right_chest', 'Right Chest',  4,  4, 54, 30, 18, 18, '{screen_print,embroidery,dtf,dtg}'),
  ('t-shirt', 'left_sleeve', 'Left Sleeve',  3,  8, 10, 35, 12, 25, '{screen_print,dtf,dtg}'),
  ('t-shirt', 'right_sleeve','Right Sleeve', 3,  8, 78, 35, 12, 25, '{screen_print,dtf,dtg}');

-- ─── HOODIE ────────────────────────────────────────────────

insert into product_print_areas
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

-- ─── CREWNECK ──────────────────────────────────────────────

insert into product_print_areas
  (product_type, location, label, max_width_inches, max_height_inches,
   canvas_x_pct, canvas_y_pct, canvas_width_pct, canvas_height_pct, available_methods)
values
  ('crewneck', 'front',       'Front',       14, 16, 25, 28, 50, 48, '{screen_print,embroidery,dtf,dtg}'),
  ('crewneck', 'back',        'Back',        14, 16, 25, 20, 50, 55, '{screen_print,embroidery,dtf,dtg}'),
  ('crewneck', 'left_chest',  'Left Chest',   4,  4, 28, 33, 18, 18, '{screen_print,embroidery,dtf,dtg}'),
  ('crewneck', 'right_chest', 'Right Chest',  4,  4, 54, 33, 18, 18, '{screen_print,embroidery,dtf,dtg}'),
  ('crewneck', 'left_sleeve', 'Left Sleeve',  3,  8, 10, 35, 12, 25, '{screen_print,dtf,dtg}'),
  ('crewneck', 'right_sleeve','Right Sleeve', 3,  8, 78, 35, 12, 25, '{screen_print,dtf,dtg}');

-- ─── HAT (SNAPBACK) ────────────────────────────────────────

insert into product_print_areas
  (product_type, location, label, max_width_inches, max_height_inches,
   canvas_x_pct, canvas_y_pct, canvas_width_pct, canvas_height_pct, available_methods)
values
  ('hat-snapback', 'front',       'Front',       4, 3, 25, 25, 50, 45, '{screen_print,embroidery,dtf}'),
  ('hat-snapback', 'left_chest',  'Left Side',   3, 2, 10, 30, 20, 35, '{screen_print,embroidery,dtf}'),
  ('hat-snapback', 'right_chest', 'Right Side',  3, 2, 70, 30, 20, 35, '{screen_print,embroidery,dtf}'),
  ('hat-snapback', 'back',        'Back',        3, 2, 28, 25, 44, 40, '{screen_print,embroidery,dtf}'),
  ('hat-snapback', 'under_brim',  'Under Brim',  3, 2, 25, 60, 50, 30, '{screen_print,dtf}');

-- ─── HAT (FITTED) ──────────────────────────────────────────

insert into product_print_areas
  (product_type, location, label, max_width_inches, max_height_inches,
   canvas_x_pct, canvas_y_pct, canvas_width_pct, canvas_height_pct, available_methods)
values
  ('hat-fitted', 'front',       'Front',      4, 3, 25, 25, 50, 45, '{screen_print,embroidery,dtf}'),
  ('hat-fitted', 'left_chest',  'Left Side',  3, 2, 10, 30, 20, 35, '{screen_print,embroidery,dtf}'),
  ('hat-fitted', 'right_chest', 'Right Side', 3, 2, 70, 30, 20, 35, '{screen_print,embroidery,dtf}'),
  ('hat-fitted', 'back',        'Back',       3, 2, 28, 25, 44, 40, '{screen_print,embroidery,dtf}');

-- ─── HAT (DAD HAT) ─────────────────────────────────────────

insert into product_print_areas
  (product_type, location, label, max_width_inches, max_height_inches,
   canvas_x_pct, canvas_y_pct, canvas_width_pct, canvas_height_pct, available_methods)
values
  ('hat-dad', 'front',       'Front',      4, 3, 25, 25, 50, 45, '{screen_print,embroidery,dtf}'),
  ('hat-dad', 'left_chest',  'Left Side',  3, 2, 10, 30, 20, 35, '{screen_print,embroidery,dtf}'),
  ('hat-dad', 'right_chest', 'Right Side', 3, 2, 70, 30, 20, 35, '{screen_print,embroidery,dtf}'),
  ('hat-dad', 'back',        'Back',       3, 2, 28, 25, 44, 40, '{screen_print,embroidery,dtf}');

-- ─── TOTE BAG ──────────────────────────────────────────────

insert into product_print_areas
  (product_type, location, label, max_width_inches, max_height_inches,
   canvas_x_pct, canvas_y_pct, canvas_width_pct, canvas_height_pct, available_methods)
values
  ('tote-bag', 'front', 'Front', 10, 12, 15, 15, 70, 70, '{screen_print,dtf,dtg}'),
  ('tote-bag', 'back',  'Back',  10, 12, 15, 15, 70, 70, '{screen_print,dtf,dtg}');

-- ─── LONG SLEEVE ───────────────────────────────────────────

insert into product_print_areas
  (product_type, location, label, max_width_inches, max_height_inches,
   canvas_x_pct, canvas_y_pct, canvas_width_pct, canvas_height_pct, available_methods)
values
  ('long-sleeve', 'front',       'Front',       14, 16, 25, 25, 50, 50, '{screen_print,embroidery,dtf,dtg}'),
  ('long-sleeve', 'back',        'Back',        14, 16, 25, 20, 50, 55, '{screen_print,embroidery,dtf,dtg}'),
  ('long-sleeve', 'left_chest',  'Left Chest',   4,  4, 28, 30, 18, 18, '{screen_print,embroidery,dtf,dtg}'),
  ('long-sleeve', 'left_sleeve', 'Left Sleeve',  3, 12,  8, 35, 12, 40, '{screen_print,dtf,dtg}'),
  ('long-sleeve', 'right_sleeve','Right Sleeve', 3, 12, 80, 35, 12, 40, '{screen_print,dtf,dtg}');

-- ─── POLO ──────────────────────────────────────────────────

insert into product_print_areas
  (product_type, location, label, max_width_inches, max_height_inches,
   canvas_x_pct, canvas_y_pct, canvas_width_pct, canvas_height_pct, available_methods)
values
  ('polo', 'left_chest',  'Left Chest',  4, 4, 28, 30, 18, 18, '{screen_print,embroidery,dtf}'),
  ('polo', 'back',        'Back',        10, 12, 25, 20, 50, 55, '{screen_print,embroidery,dtf}'),
  ('polo', 'right_chest', 'Right Chest',  4,  4, 54, 30, 18, 18, '{screen_print,embroidery,dtf}');

-- ─── JACKET ────────────────────────────────────────────────

insert into product_print_areas
  (product_type, location, label, max_width_inches, max_height_inches,
   canvas_x_pct, canvas_y_pct, canvas_width_pct, canvas_height_pct, available_methods)
values
  ('jacket', 'left_chest',  'Left Chest',  4,  4, 28, 30, 18, 18, '{screen_print,embroidery,dtf}'),
  ('jacket', 'back',        'Back',        14, 16, 25, 20, 50, 55, '{screen_print,embroidery,dtf}'),
  ('jacket', 'right_chest', 'Right Chest',  4,  4, 54, 30, 18, 18, '{screen_print,embroidery,dtf}'),
  ('jacket', 'left_sleeve', 'Left Sleeve',  3, 10,  8, 35, 12, 30, '{screen_print,dtf}'),
  ('jacket', 'right_sleeve','Right Sleeve', 3, 10, 80, 35, 12, 30, '{screen_print,dtf}');
