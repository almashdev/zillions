# Every page is offered to search (REQ-048, almash REQ-112, Dec 26 2026)

- **Every page is in.** About 778 million: each brand, method, garment, placement, comparison and use case, alone and in every served place. Before, 692,298 were offered; the rest said noindex. The place pages of `/custom` and `/shipping` wait for no carrier rate any more.
- **Titles of their own.** A title says every choice of its page and the place. Before, about 61,000 use-case pages repeated the title of another page.
- **One address for one thing.** Other names of a method (`/decoration/silkscreen-printing`) move for good to the method. So do 27 towns that were listed twice. A county or township that shares its name with a town says what it is.
- **Sitemaps.** `/sitemap.xml` is one index: own pages first, then the strongest places. `/sitemap-places.xml` moves to it. A file is worked out from its number; at most two are made at once.
- The products of the catalogue are read to the end, not only the first 200.
- Kit 0.95.0. No migration. `app.seo_earned` (0156) stays in the database and nothing on the site reads it.
- Test: `tests/unit/seo-localized.test.ts`, `tests/unit/seo-shops.test.ts`, `scripts/smoke.mjs`.
- Rollback: put the previous site version back.
