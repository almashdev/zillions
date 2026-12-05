# Places of the SEO pages (REQ-028)

The pages at `/in/<place>` and `<page>/in/<place>` read three files in `data/places`:

| File | Rows | Source |
|---|---|---|
| `countries.tsv` | 250 | countries-states-cities-database (ODbL 1.0, github.com/dr5hn/countries-states-cities-database), read Dec 5 2026 |
| `regions.tsv` | 5,327 states, provinces and territories | same |
| `cities.tsv.gz` | 172,234 cities with coordinates | same, built on GeoNames data (CC BY 4.0) |

Ontario's 444 municipalities come from `@almash/kit/places` (Ontario Open Government Licence) and replace the file's Ontario cities of the same name.

Neighbourhoods: not loaded yet. `neighbourhoods.tsv.gz` (tab separated: country code, region code, parent city slug, name, latitude, longitude) is read when present. Build it where OpenStreetMap and GeoNames can be reached (a workflow or the Almash server), as CarmaCars does in `web/scripts/places`.

## Rules

- Shipping: `SHIPS_TO` in `src/lib/seo/places.ts` lists the countries Zillions ships to (Canada). Every other place says shipping is coming soon. Add a country there when it is true.
- Indexing: the core scope is Canada, its provinces and territories and Ontario's municipalities, with every base page. Everything else is served at once with `noindex, follow` and no canonical, and is linked from nearby-place bands. Sitemaps: `/sitemap-places.xml` lists the core in files of 50,000 addresses.
- Nothing is stored per page. The addressable count is `addressable()` in `src/lib/seo/localized.ts`.
