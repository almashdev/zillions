// Builds data/places/neighbourhoods.tsv.gz (REQ-028) from the kit's world places file (GeoNames neighbourhoods,
// node_modules/@almash/kit/data/world-places in almashdev/almash). Each neighbourhood is attached to the nearest city of this site's
// place tables within 50 km, because its page address is <neighbourhood>-<city slug>. Usage:
//   node --experimental-strip-types --no-warnings scripts/build-neighbourhoods.mts <kit neighbourhoods.tsv.gz>
import { readFileSync, writeFileSync } from "node:fs";
import { gunzipSync, gzipSync } from "node:zlib";
import { placeIndex } from "../src/lib/seo/places.ts";

const km = (a: number, b: number, c: number, d: number) => { const r = Math.PI / 180, x = (d - b) * r * Math.cos(((a + c) / 2) * r), y = (c - a) * r; return 6371 * Math.hypot(x, y); };
const idx = placeIndex(); const seen = new Set<string>(); const out: string[] = [];
const rows = gunzipSync(readFileSync(process.argv[2]!)).toString("utf8").split("\n").filter(Boolean).map((l) => l.split("\t")).sort((a, b) => Number(b[7] || 0) - Number(a[7] || 0)); // populated rows first, so a duplicate name keeps the one with a census population
for (const [, cc, , , name, lat, lng, pop] of rows) {
  const la = Number(lat), lo = Number(lng); if (!name || !Number.isFinite(la) || !Number.isFinite(lo)) continue;
  const near = idx.nearby({ id: -1, slug: "", name: "", kind: "city", cc: cc!, country: "", regionCode: "", regionName: "", lat: la, lng: lo, parent: null }, 40).filter((p) => p.kind === "city" && p.cc === cc && km(la, lo, p.lat!, p.lng!) <= 50)[0];
  if (!near) continue;
  const key = `${name}|${near.slug}`; if (seen.has(key)) continue; seen.add(key);
  out.push([cc, near.regionCode, near.slug, name.replace(/[\t\n]/g, " "), la.toFixed(4), lo.toFixed(4), pop && Number(pop) > 0 ? String(Number(pop)) : ""].join("\t"));
}
writeFileSync("data/places/neighbourhoods.tsv.gz", gzipSync(out.join("\n") + "\n", { level: 9 }));
console.log(`${out.length} neighbourhoods of ${rows.length}`);
