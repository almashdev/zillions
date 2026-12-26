// The places of the SEO pages (REQ-028): every country, every state or province and every city the data tables know,
// plus Ontario's 444 municipalities. Read once from data/places (source notes in docs/seo/places.md), held in memory,
// and found by slug. A page for a place is rendered when asked for; nothing is stored per page.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { places as ontario } from "@almash/kit/places";
import { municipality } from "@/lib/seo-pages";
import { shipsToCountry } from "@/lib/ship-countries";
import { onePerTown, placeNames } from "@almash/kit/src/seo/place-titles.ts";
import type { WorldPlace } from "@almash/kit/world-places";

export type PlaceKind = "country" | "region" | "city" | "neighbourhood";
export interface Place {
  id: number; pop?: number | null; slug: string; name: string; kind: PlaceKind; cc: string; country: string;
  regionCode: string; regionName: string; lat: number | null; lng: number | null; parent: string | null;
}

/** The largest US cities, indexed next to the 50 states and DC (name|state code). */
const US_MAJOR = "New York City|NY,Los Angeles|CA,Chicago|IL,Houston|TX,Phoenix|AZ,Philadelphia|PA,San Antonio|TX,San Diego|CA,Dallas|TX,Jacksonville|FL,Austin|TX,Fort Worth|TX,San Jose|CA,Columbus|OH,Charlotte|NC,Indianapolis|IN,San Francisco|CA,Seattle|WA,Denver|CO,Washington D.C.|DC,Nashville|TN,Oklahoma City|OK,El Paso|TX,Boston|MA,Portland|OR,Las Vegas|NV,Detroit|MI,Memphis|TN,Louisville|KY,Baltimore|MD,Milwaukee|WI,Albuquerque|NM,Tucson|AZ,Fresno|CA,Sacramento|CA,Mesa|AZ,Kansas City|MO,Atlanta|GA,Omaha|NE,Colorado Springs|CO,Raleigh|NC,Miami|FL,Virginia Beach|VA,Oakland|CA,Minneapolis|MN,Tulsa|OK,Tampa|FL,Arlington|TX,New Orleans|LA,Wichita|KS,Cleveland|OH,Bakersfield|CA,Aurora|CO,Anaheim|CA,Honolulu|HI,Santa Ana|CA,Riverside|CA,Corpus Christi|TX,Henderson|NV,Stockton|CA,Saint Paul|MN,Cincinnati|OH,St. Louis|MO,Pittsburgh|PA,Greensboro|NC,Lincoln|NE,Anchorage|AK,Plano|TX,Orlando|FL,Irvine|CA,Newark|NJ,Durham|NC,Chula Vista|CA,Toledo|OH,Fort Wayne|IN,St. Petersburg|FL,Laredo|TX,Jersey City|NJ,Chandler|AZ,Madison|WI,Lubbock|TX,Scottsdale|AZ,Reno|NV,Buffalo|NY,Gilbert|AZ,Glendale|AZ,Winston-Salem|NC,Chesapeake|VA,Norfolk|VA,Fremont|CA,Garland|TX,Irving|TX,Hialeah|FL,Richmond|VA,Boise|ID,Spokane|WA,Baton Rouge|LA,Tacoma|WA,San Bernardino|CA,Rochester|NY,Salt Lake City|UT,Birmingham|AL,Providence|RI,Charleston|SC,Hartford|CT,Burlington|VT,Des Moines|IA,Little Rock|AR,Jackson|MS,Charleston|WV,Wilmington|DE,Manchester|NH,Portland|ME,Fargo|ND,Sioux Falls|SD,Billings|MT,Cheyenne|WY".split(",");

const slugify = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/['’.]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
const norm = (s: string) => slugify(s).replace(/^(city-of|town-of)-/, "");
const dir = () => join(process.cwd(), "data", "places");
const tidy = (s: string) => s.replace(/[\u2013\u2014]/g, "-");
const rows = (file: string) => readFileSync(join(dir(), file), "utf8").split("\n").filter(Boolean).map((l) => tidy(l).split("\t"));

export interface PlaceIndex {
  all: Place[]; bySlug: Map<string, Place>; countries: Place[]; regions: Place[]; core: Place[]; served: Set<string>;
  /** a town listed twice: the second entry and the one it moves to */
  twins: Map<string, string>;
  /** every served place, the strongest first: the core, then towns, then neighbourhoods by population, then the other countries */
  offered: Place[]; called: Map<string, string[]>;
  nearby(p: Place, n?: number): Place[]; children(p: Place, n?: number): Place[];
  /** the nearest towns and neighbourhoods that have no page of their own: their names stay on the page (REQ-030, folded in) */
  around(p: Place, n?: number): Array<{ name: string; km: number }>;
}
let cache: PlaceIndex | null = null;

export function placeIndex(): PlaceIndex {
  if (cache) return cache;
  const all: Place[] = []; const bySlug = new Map<string, Place>();
  const add = (p: Omit<Place, "id" | "slug"> & { slug: string }): Place => {
    let slug = p.slug, i = 2;
    while (bySlug.has(slug)) slug = `${p.slug}-${i++}`;
    const place: Place = { ...p, slug, id: all.length }; all.push(place); bySlug.set(slug, place); return place;
  };
  const countryName = new Map(rows("countries.tsv").map(([cc, n]) => [cc!, n!]));
  const countries = [...countryName].map(([cc, name]) => add({ slug: slugify(name), name, kind: "country", cc, country: name, regionCode: "", regionName: "", lat: null, lng: null, parent: null }));
  const regionRows = rows("regions.tsv");
  const regionCount = new Map<string, number>(); for (const [cc, , name] of regionRows) regionCount.set(`${slugify(name!)}-${cc!.toLowerCase()}`, (regionCount.get(`${slugify(name!)}-${cc!.toLowerCase()}`) ?? 0) + 1);
  const regionPlace = regionRows.map(([cc, code, name, , lat, lng]) => { const base = `${slugify(name!)}-${cc!.toLowerCase()}`; return add({ slug: regionCount.get(base)! > 1 ? `${slugify(name!)}-${slugify(code || "x")}-${cc!.toLowerCase()}` : base, name: name!, kind: "region", cc: cc!, country: countryName.get(cc!)!, regionCode: code!, regionName: name!, lat: lat ? Number(lat) : null, lng: lng ? Number(lng) : null, parent: slugify(countryName.get(cc!)!) }); });
  const on = regionPlace.find((r) => r.cc === "CA" && r.regionCode === "ON")!;
  // Ontario first, from the province's own list of 444 municipalities, so its slugs are stable
  const ontarioNames = new Map<string, true>();
  const cityRows = tidy(gunzipSync(readFileSync(join(dir(), "cities.tsv.gz"))).toString("utf8")).split("\n").filter(Boolean).map((l) => l.split("\t"));
  const coords = new Map<string, [number, number]>();
  for (const [ri, name, lat, lng] of cityRows) { const r = regionRows[Number(ri)]!; if (r[0] === "CA" && r[1] === "ON") coords.set(norm(name!), [Number(lat), Number(lng)]); }
  for (const m of ontario.all()) {
    const c = coords.get(norm(m.name)); ontarioNames.set(norm(m.name), true);
    add({ slug: `${m.slug}-on-ca`, name: municipality(m.slug, m.name), kind: "city", cc: "CA", country: "Canada", regionCode: "ON", regionName: on.name, lat: c?.[0] ?? null, lng: c?.[1] ?? null, parent: on.slug });
  }
  for (const [ri, name, lat, lng] of cityRows) {
    const r = regionRows[Number(ri)]!; const rp = regionPlace[Number(ri)]!;
    if (r[0] === "CA" && r[1] === "ON" && ontarioNames.has(norm(name!))) continue;
    add({ slug: `${slugify(name!)}-${slugify(r[1] || r[0]!)}-${r[0]!.toLowerCase()}`, name: name!, kind: "city", cc: r[0]!, country: countryName.get(r[0]!)!, regionCode: r[1]!, regionName: rp.name, lat: Number(lat), lng: Number(lng), parent: rp.slug });
  }
  // neighbourhoods: an optional file (cc, region code, parent city slug, name, lat, lng) built from OpenStreetMap and GeoNames by a
  // workflow that can reach them (docs/seo/places.md). Absent today, so every place is a country, a region or a city.
  try {
    const nb = tidy(gunzipSync(readFileSync(join(dir(), "neighbourhoods.tsv.gz"))).toString("utf8")).split("\n").filter(Boolean).map((l) => l.split("\t"));
    for (const [cc, code, parent, name, lat, lng, pop] of nb) { const par = bySlug.get(parent!); add({ slug: `${slugify(name!)}-${parent || `${slugify(code!)}-${cc!.toLowerCase()}`}`, name: name!, kind: "neighbourhood", cc: cc!, country: countryName.get(cc!)!, regionCode: code!, regionName: par?.regionName ?? "", lat: Number(lat), lng: Number(lng), parent: par ? par.slug : null, pop: pop ? Number(pop) : null }); }
  } catch (e) { if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e; }
  // a grid of half-degree cells finds the nearest places without scanning every city
  const grid = new Map<string, Place[]>(); const cell = (lat: number, lng: number) => `${Math.floor(lat * 2)},${Math.floor(lng * 2)}`;
  for (const p of all) if ((p.kind === "city" || p.kind === "neighbourhood") && p.lat !== null && p.lng !== null) { const k = cell(p.lat, p.lng); (grid.get(k) ?? grid.set(k, []).get(k)!).push(p); }
  const byParent = new Map<string, Place[]>(); for (const p of all) if (p.parent) (byParent.get(p.parent) ?? byParent.set(p.parent, []).get(p.parent)!).push(p);
  const idx: PlaceIndex = {
    all, bySlug, countries, regions: regionPlace, served: new Set<string>(), twins: new Map(), offered: [], called: new Map(),
    // the core: Canada, its provinces and territories, Ontario's municipalities, the United States, its states and its largest cities, and Canadian neighbourhoods that have a 2021 census population
    core: [bySlug.get("canada")!, bySlug.get("united-states")!, ...regionPlace.filter((r) => r.cc === "CA" || r.cc === "US"), ...all.filter((p) => p.kind === "city" && p.cc === "CA" && p.regionCode === "ON" && p.slug.endsWith("-on-ca") && ontario.bySlug(p.slug.slice(0, -6))), ...US_MAJOR.map((c) => { const [n, st] = c.split("|"); return all.find((p) => p.kind === "city" && p.cc === "US" && p.regionCode === st && p.name === n); }).filter((p): p is Place => !!p)],
    nearby(p, n = 8) {
      if (p.lat === null || p.lng === null) return [];
      const [cy, cx] = [Math.floor(p.lat * 2), Math.floor(p.lng * 2)]; const found: Array<[number, Place]> = [];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) for (const q of grid.get(`${cy + dy},${cx + dx}`) ?? []) if (q !== p) found.push([(q.lat! - p.lat) ** 2 + ((q.lng! - p.lng) * Math.cos(p.lat * Math.PI / 180)) ** 2, q]);
      // a city and a neighbourhood can carry one name: each name is listed once, and never the place itself
      const names = new Set([p.name]);
      return found.filter(([, q]) => idx.served.has(q.slug)).sort((a, b) => a[0] - b[0] || a[1].id - b[1].id).filter(([, q]) => !names.has(q.name) && !!names.add(q.name)).slice(0, n).map(([, q]) => q);
    },
    around(p, n = 12) {
      if (p.lat === null || p.lng === null) return [];
      const [cy, cx] = [Math.floor(p.lat * 2), Math.floor(p.lng * 2)]; const found: Array<{ name: string; km: number }> = []; const r = Math.PI / 180;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) for (const q of grid.get(`${cy + dy},${cx + dx}`) ?? []) if (q !== p && !idx.served.has(q.slug) && q.lat !== null && q.lng !== null) { const h = Math.sin(((q.lat - p.lat) * r) / 2) ** 2 + Math.cos(p.lat * r) * Math.cos(q.lat * r) * Math.sin(((q.lng - p.lng) * r) / 2) ** 2; found.push({ name: q.name, km: 12742 * Math.asin(Math.min(1, Math.sqrt(h))) }); }
      return found.sort((a, b) => a.km - b.km || (a.name < b.name ? -1 : 1)).slice(0, n);
    },
    children(p, n = 12) { return (byParent.get(p.slug) ?? []).filter((q) => idx.served.has(q.slug)).slice(0, n); }
  };
  // REQ-084 (owner Dec 6 08:14: "I think 1 billion pages is too little. Let's keep it at 5 billion pages"): the served places are the indexed core
  // (Canada, the States, their provinces and states, Ontario's municipalities, the largest US cities), every country, every Canadian city and the
  // Canadian neighbourhoods that have a census population. Any other place (a town elsewhere, a foreign region) answers with a permanent redirect to
  // its nearest served parent, so no live address ends in an error.
  for (const p of [...idx.core, ...idx.countries]) idx.served.add(p.slug);
  for (const p of all) if (p.cc === "CA" && (p.kind === "city" || (p.kind === "neighbourhood" && p.pop != null))) idx.served.add(p.slug);
  // the States ship too: their most populated neighbourhoods fill the set up to 4,700 places
  for (const p of all.filter((q) => q.cc === "US" && q.kind === "neighbourhood" && q.pop != null).sort((a, b) => (b.pop ?? 0) - (a.pop ?? 0) || a.id - b.id)) { if (idx.served.size >= 4700) break; idx.served.add(p.slug); }
  // REQ-134: every served place is offered to search, so a town listed twice is one page and each place has a name of its own
  const known = (p: Place): WorldPlace => ({ slug: p.slug, name: p.name, country: p.cc, admin1: p.regionCode, feature: p.kind, lat: p.lat, lng: p.lng, population: p.pop ?? null } as WorldPlace);
  const served = all.filter((p) => idx.served.has(p.slug)); const { places: once, twins } = onePerTown(served.map(known));
  for (const slug of twins.keys()) idx.served.delete(slug);
  idx.core = idx.core.filter((p) => idx.served.has(p.slug)); idx.twins = twins; idx.called = placeNames(once);
  for (const p of served) { const names = idx.called.get(p.slug); if (p.cc === "US" && p.regionCode && names && names[0] === `${p.name}, ${p.regionName}`) names.splice(1, 0, `${p.name}, ${p.regionCode}`); }
  // a neighbourhood whose name another place of the province has too goes by its town: "Fairfield, Victoria"
  const sharing = new Map<string, Place[]>(); for (const p of served) if (idx.served.has(p.slug) && (p.kind === "city" || p.kind === "neighbourhood")) { const k = `${p.cc}:${p.regionCode}:${p.name}`; (sharing.get(k) ?? sharing.set(k, []).get(k)!).push(p); }
  for (const same of sharing.values()) if (same.length > 1) for (const p of same) { const town = p.kind === "neighbourhood" && p.parent ? bySlug.get(p.parent) : undefined; if (town) idx.called.set(p.slug, [`${p.name}, ${town.name}`]); }
  const inCore = new Set(idx.core); const rest = served.filter((p) => idx.served.has(p.slug) && !inCore.has(p)); const rank = { region: 0, city: 1, neighbourhood: 2, country: 3 };
  idx.offered = [...idx.core, ...rest.sort((a, b) => rank[a.kind] - rank[b.kind] || (b.pop ?? 0) - (a.pop ?? 0) || a.id - b.id)];
  return (cache = idx);
}
export const placeBySlug = (s: string) => { const p = placeIndex().bySlug.get(s) ?? null; return p && placeIndex().served.has(p.slug) ? p : null; };
/** What a title may call a served place, the fullest first; no two places share a name. */
export const placeCalled = (p: Place): string[] => placeIndex().called.get(p.slug) ?? [p.name];
/** The slug of the nearest served parent of a place that is no longer served, or null when the slug is unknown or still served. */
export function retiredTo(slug: string): string | null {
  const idx = placeIndex(); let p = idx.bySlug.get(slug) ?? null; if (!p || idx.served.has(p.slug)) return null;
  const twin = idx.twins.get(slug); if (twin) return twin;
  while (p && !idx.served.has(p.slug)) p = p.parent ? idx.bySlug.get(p.parent) ?? null : null;
  if (p) return p.slug;
  const o = idx.bySlug.get(slug)!; return idx.countries.find((c) => c.cc === o.cc)?.slug ?? null;
}
/** The label of a place in running text: "Toronto, Ontario", "Ontario, Canada", "Canada"; a name used twice in a province says its town. */
export const placeLabel = (p: Place) => { const called = placeCalled(p); return called.length === 1 && p.kind === "neighbourhood" ? `${called[0]}, ${p.regionName || p.country}` : plainLabel(p); };
const plainLabel = (p: Place) => (p.kind === "country" ? p.name : p.kind === "region" ? `${p.name}, ${p.country}` : `${p.name}, ${p.regionName || p.country}`);
/** The checkout takes this address today (the shipping.countries setting). */
export const shipsTo = (p: Place) => shipsToCountry(p.cc);
/** The countries Zillions sells to (owner, Dec 5): a place elsewhere says that shipping is coming soon. Where the checkout does not take the address yet, the page says so and asks for a quote request. */
export const SELLS_TO = new Set(["CA", "US"]);
export const closedNote = (p: Place) => (SELLS_TO.has(p.cc) ? `Our online checkout takes Canadian addresses only today. For an order to ${p.name}, send a quote request and a person replies.` : `We do not ship to ${p.country} yet. Shipping there is coming soon.`);
