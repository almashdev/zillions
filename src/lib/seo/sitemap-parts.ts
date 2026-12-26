// The sitemap files of the pages that are crossed (REQ-134): every page, each in one file, the strongest first. A file is worked out
// from its number; nothing is stored. The site's own pages and every base page are in /sitemaps/own.xml (src/server/sitemap.ts).
import { crossed, type PagePart } from "@almash/kit/src/seo/page-files.ts";
import { bases, usesOf } from "./localized";
import { placeIndex } from "./places";
import * as shops from "./shops";

const EPOCH = "2026-12-26";
/** The pages for one use case, in the order of the base pages; the i-th is found from the running count. */
let useCache: { count: number; url(i: number): string } | null = null;
function pagesByUse() {
  if (useCache) return useCache;
  const list = bases(); const from: number[] = []; let count = 0; for (const b of list) { from.push(count); count += usesOf(b).length; }
  const url = (i: number) => { let lo = 0, hi = list.length - 1; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (from[mid]! <= i) lo = mid; else hi = mid - 1; } return `${list[lo]}/for/${usesOf(list[lo]!)[i - from[lo]!]!.slug}`; };
  return (useCache = { count, url });
}
export function gridParts(): PagePart[] {
  const places = placeIndex().offered, base = bases(), use = pagesByUse(); const rows = { count: places.length };
  return [
    { name: "places", count: places.length, url: (i) => `/in/${places[i]!.slug}`, lastmod: EPOCH },
    { name: "uses", count: use.count, url: use.url, lastmod: EPOCH },
    crossed("near", rows, { count: base.length }, (r, c) => `${base[c]}/in/${places[r]!.slug}`, EPOCH),
    crossed("uses-near", rows, use, (r, c) => `${use.url(c)}/in/${places[r]!.slug}`, EPOCH)
  ];
}
/** The print shops' pages have an index of their own. */
export function shopParts(): PagePart[] {
  const places = placeIndex().offered, base = shops.bases();
  return [
    { name: "base", count: 1 + base.length, url: (i) => (i === 0 ? "/shops" : shops.pathOf(base[i - 1]!)), lastmod: EPOCH },
    crossed("near", { count: places.length }, { count: base.length }, (r, c) => shops.pathOf({ ...base[c]!, place: places[r]!.slug }), EPOCH)
  ];
}
