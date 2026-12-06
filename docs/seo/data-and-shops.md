# SEO data cards and the print shops' pages (REQ-082, kit place-data)

Customer SEO pages (brand, decoration, placement, use case, place hubs) carry a data board built in `src/lib/seo/data-blocks.ts` and rendered by `FamilyPage`: price breaks (price engine), decoration facts and fabric fit (decoration guide), production and shipping times (settings), use-case plan, and kit place cards (people, age, income, languages, climate, nearby). A card with no data is left out. Kit place datasets are keyed by the kit slug; `kitRef()` converts a Zillions place to it.

The shops' tree is separate: `/shops`, `/shops/<method>/<angle>[/in/<place>]` (6 methods x 6 angles), own sitemaps (`/sitemap-shops.xml`, `/shops-sitemaps/<file>`), own shell. Copy comes from `src/lib/shop-network.ts`, the same list the signup page shows. No customer page links to it (`tests/unit/seo-shops.test.ts` fails if one does); `robots.txt` allows `/shops` explicitly because `/shop` (the supplier portal) is disallowed.

- Base pages are indexable. A place page is indexable only in a core place we ship to that has a census dataset in the kit; none until the ingest has run, so the core sitemap is empty until then.
- Not built, no data source yet: orders per month by method and area (W1, W2, W3), shop requirements and insurance (W5), nearby print businesses (W6), wholesale blanks (W7), seasonal peaks (W8), capacity calculator (W11).
