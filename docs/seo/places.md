# Places of the SEO pages (REQ-028)

The pages at `/in/<place>` and `<page>/in/<place>` read three files in `data/places`:

| File | Rows | Source |
|---|---|---|
| `countries.tsv` | 250 | countries-states-cities-database (ODbL 1.0, github.com/dr5hn/countries-states-cities-database), read Dec 5 2026 |
| `regions.tsv` | 5,327 states, provinces and territories | same |
| `cities.tsv.gz` | 172,234 cities with coordinates | same, built on GeoNames data (CC BY 4.0) |

Ontario's 444 municipalities come from `@almash/kit/places` (Ontario Open Government Licence) and replace the file's Ontario cities of the same name.

Neighbourhoods: `neighbourhoods.tsv.gz` (tab separated: country code, region code, parent city slug, name, latitude, longitude, 2021 census population or empty), 34,391 rows for Canada, the United States, the United Kingdom and Australia. Built by `scripts/build-neighbourhoods.mts` from the kit's GeoNames neighbourhood file (`packages/kit/data/world-places` in almashdev/almash), each attached to the nearest city within 50 km. Kit 0.4.8 adds OpenStreetMap neighbourhoods and census populations. Canadian neighbourhoods with a population (about 1,440) are in the indexed core; the rest stay noindex. Rerun the script when the kit file changes.

## Rules

- Shipping: `SELLS_TO` in `src/lib/seo/places.ts` lists the countries Zillions sells to (Canada and the United States, owner Dec 5). The checkout takes the countries in the `shipping.countries` setting, Canada today, and refuses the rest. A page follows the setting: a place the checkout takes shows the shipping price and the delivery days; a United States page says the checkout takes Canadian addresses only and asks for a quote request; every other place says shipping is coming soon.
- Indexing: the core scope is Canada, its provinces and territories, Ontario's municipalities, the United States, its 50 states and DC and about 120 of its largest cities, with every base page. Everything else is served at once with `noindex, follow` and no canonical, and is linked from nearby-place bands. Sitemaps: `/sitemap-places.xml` lists the core in files of 50,000 addresses.
- Nothing is stored per page. The addressable count is `addressable()` in `src/lib/seo/localized.ts`.
