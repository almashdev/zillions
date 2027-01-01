-- 0203 (almash REQ-151, REQ-152): Bing hears of the new answer pages. Later changes of products and posts are queued by their own triggers.
select app.indexnow_enqueue(array['/answers', '/faq',
  '/answers/custom-t-shirts-toronto-small-order',
  '/answers/design-custom-merch-online-live-price',
  '/answers/embroidered-hats-logo-toronto',
  '/answers/dtf-printing-toronto',
  '/answers/custom-hoodies-team-mississauga',
  '/answers/custom-shirts-no-minimum-canada',
  '/answers/company-merch-supplier-toronto',
  '/answers/printed-tote-bags-bulk-canada',
  '/answers/screen-printing-and-dtg-toronto',
  '/answers/staff-uniforms-logo-gta']);

update app.schema_marker set version = 203, applied_at = now();
