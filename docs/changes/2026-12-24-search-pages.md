# Search and content pages (Dec 24 2026)

- New pages: `/tools`, `/tools/price-calculator`, `/tools/method-picker`, `/tools/size-guide`, `/tools/artwork-checklist`. They are in the menu, footer, sitemap, search and the phone app (as a page: the calculators themselves run on the website).
- `src/lib/price-options.ts` prices the calculator with the checkout's own engine. `src/features/seo/Art.tsx` holds the garment drawings.
- Delivery days on every page are the checkout's window, from the order to the door. No page adds shipping days on top.
- `src/lib/ship-countries.ts` follows the `shipping.countries` setting: a page quotes a shipping price only for a country the checkout takes.
- `tests/unit/site-content.test.ts` fails on a picture from another site, on copy that names the print shops behind an order, and on a footer group longer than six links. Its `REBUILT` list leaves out the home and bundles pages until their rebuild lands: empty it then.
