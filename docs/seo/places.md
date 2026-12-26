# Places of the SEO pages (REQ-028)

The pages at `/in/<place>` and `<page>/in/<place>` read three files in `data/places`:

| File | Rows | Source |
|---|---|---|
| `countries.tsv` | 250 | countries-states-cities-database (ODbL 1.0, github.com/dr5hn/countries-states-cities-database), read Dec 5 2026 |
| `regions.tsv` | 5,327 states, provinces and territories | same |
| `cities.tsv.gz` | 172,234 cities with coordinates | same, built on GeoNames data (CC BY 4.0) |

Ontario's 444 municipalities come from `@almash/kit/places` (Ontario Open Government Licence) and replace the file's Ontario cities of the same name.

Neighbourhoods: `neighbourhoods.tsv.gz` (tab separated: country code, region code, parent city slug, name, latitude, longitude, 2021 census population or empty), 34,391 rows for Canada, the United States, the United Kingdom and Australia. Built by `scripts/build-neighbourhoods.mts` from the kit's GeoNames neighbourhood file (`packages/kit/data/world-places` in almashdev/almash), each attached to the nearest city within 50 km. Kit 0.4.8 adds OpenStreetMap neighbourhoods and census populations. Canadian neighbourhoods with a population (about 1,440) and the largest of the United States are served; the rest move to their town. Rerun the script when the kit file changes.

## Rules

- Shipping: `SELLS_TO` in `src/lib/seo/places.ts` lists the countries Zillions sells to (Canada and the United States, owner Dec 5). The checkout takes the countries in the `shipping.countries` setting, Canada today, and refuses the rest. A page follows the setting: a place the checkout takes shows the shipping price and the delivery days; a United States page says the checkout takes Canadian addresses only and asks for a quote request; every other place says shipping is coming soon.
- Every page is offered to search (REQ-049): it says index, names itself as canonical and is in one sitemap file. `/sitemap.xml` is the index: `own.xml` (fixed, product, price, base and Ontario place pages), then `places`, `uses`, `near` and `uses-near`, the strongest places first. The print shops' pages have `/sitemap-shops.xml`. Files are worked out from their number in `src/lib/seo/sitemap-parts.ts`; at most two are made at once.
- Not a page: a method's other name (`/decoration/silkscreen-printing`), a comparison the other way round, a place that is not served and a town listed twice. Each moves for good, in one step, to the page that says the same (`retiredPath` in `src/lib/seo/routes.ts`).
- Titles (`src/lib/seo/titles.ts`) say every choice and the place, and no two are the same. They are 20 to 60 characters where that fits (about 9 in 10); a longer one keeps the whole place name.
- Nothing is stored per page. The count is `addressable()` in `src/lib/seo/localized.ts`: about 778 million.
