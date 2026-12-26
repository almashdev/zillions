// The titles of the crossed pages (REQ-134): every page is offered to search, so each one has a title of its own, 20 to 60
// characters where that fits. A title says every choice of its page (brand, garment, method, use case); a long one says them shorter, and none
// is left out.
import { brandBySlug } from "./brands";
import { locationBySlug } from "./methods";
import { placeCalled, type Place } from "./places";
import type { UseCase } from "./usecases";

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** Title case for an address title: "sports teams" to "Sports Teams"; small words stay small. */
export const titled = (s: string) => s.split(" ").map((w, i) => (i > 0 && /^(and|of|for|the|in)$/.test(w) ? w : cap(w))).join(" ");

/** What each choice is called: in full, then short. */
const GARMENT: Record<string, [string, string]> = {
  "t-shirts": ["T-Shirts", "Tees"], hoodies: ["Hoodies", "Hoodies"], crewnecks: ["Crewneck Sweatshirts", "Crews"], "long-sleeve-shirts": ["Long Sleeve Shirts", "Long Sleeves"], polos: ["Polo Shirts", "Polos"],
  jackets: ["Jackets", "Jackets"], "snapback-hats": ["Snapback Hats", "Snapbacks"], "fitted-hats": ["Fitted Hats", "Fitted Hats"], "dad-hats": ["Dad Hats", "Dad Hats"], "tote-bags": ["Tote Bags", "Totes"]
};
const METHOD: Record<string, [string, string]> = {
  "screen-printing": ["Screen Printing", "Screen Print"], dtg: ["DTG Printing", "DTG"], embroidery: ["Embroidery", "Embroidery"], vinyl: ["Vinyl", "Vinyl"], "heat-press": ["Heat Press", "Heat Press"],
  dtf: ["DTF Printing", "DTF"], sublimation: ["Sublimation", "Sublimation"], patches: ["Patches", "Patches"]
};
const USE: Record<string, string> = {
  "team-uniforms": "Teams", "corporate-merch": "Companies", events: "Events", "school-spirit": "Schools", graduation: "Grads", fundraisers: "Fundraisers", "bachelor-parties": "Bachelors", weddings: "Weddings",
  "family-reunions": "Reunions", restaurants: "Restaurants", startups: "Startups", nonprofits: "Charities", "trade-shows": "Expos", "charity-runs": "Runs", "summer-camps": "Camps", "bands-and-music": "Bands",
  "real-estate-teams": "Realtors", "hockey-teams": "Hockey", "church-and-community-groups": "Churches", "construction-and-trades": "Trades", "gyms-and-studios": "Gyms", "birthday-parties": "Birthdays",
  "employee-onboarding": "New Staff", "alumni-and-clubs": "Alumni"
};
const BRAND: Record<string, string> = { "Abercrombie and Fitch": "Abercrombie", "Continental Clothing": "Continental", "The Children's Place": "Children's Place", "Alternative Apparel": "Alternative", "Los Angeles Apparel": "LA Apparel",
  "Augusta Sportswear": "Augusta", "B and C Collection": "B and C", "Next Level Apparel": "Next Level", "Threadfast Apparel": "Threadfast", "Volunteer Knitwear": "Volunteer", "Atlantis Headwear": "Atlantis" };
export const shortMethod = (slug: string): string => METHOD[slug]![1];

/** What a page is about, said shorter and shorter. `segs`: the address without its use case and place. */
export function coresOf(segs: readonly string[], use: UseCase | null): string[] {
  const [root, a = "", b = "", c = ""] = segs;
  const of = (s: string): [string, string] => GARMENT[s] ?? METHOD[s] ?? [titled(locationBySlug(s)?.name ?? s), titled(locationBySlug(s)?.name ?? s)];
  let out: string[] = [];
  if (root === "brands") {
    const name = brandBySlug(a)!.name, short = BRAND[name] ?? name;
    if (!b) out = [`Custom ${name} Apparel`, `${short} Apparel`];
    else if (!c) out = [`Custom ${name} ${of(b)[0]}`, `${name} ${of(b)[1]}`, `${short} ${of(b)[1]}`];
    else out = [`Custom ${name} ${of(b)[0]} with ${of(c)[0]}`, `${name} ${of(b)[1]} with ${of(c)[1]}`, `${name} ${of(b)[1]}, ${of(c)[1]}`, `${short} ${of(b)[1]}, ${of(c)[1]}`];
  } else if (root === "decoration") out = b ? [`${of(a)[0]} on ${of(b)[0]}`, `${of(a)[1]} on ${of(b)[1]}`] : [`${of(a)[0]} on Apparel`, `${of(a)[1]} on Apparel`];
  else if (root === "placement") out = b ? [`${of(a)[0]} Print on ${of(b)[0]}`, `${of(a)[0]} on ${of(b)[1]}`] : [`${of(a)[0]} Print Placement`, `${of(a)[0]} Print`];
  else if (root === "compare") { const [x, y] = a.split("-vs-") as [string, string]; out = [`${of(x)[0]} vs ${of(y)[0]}`, `${of(x)[1]} vs ${of(y)[1]}`]; }
  else if (root === "for" && use) return b ? [`Custom ${of(b)[0]} for ${titled(use.audience)}`, `${of(b)[0]} for ${USE[use.slug]}`, `${of(b)[1]} for ${USE[use.slug]}`] : [`Custom Merch for ${titled(use.audience)}`, `Merch for ${USE[use.slug]}`];
  return use ? [...out.map((x) => `${x} for ${titled(use.audience)}`), ...out.map((x) => `${x} for ${USE[use.slug]}`)] : out;
}
const fits = (t: string) => t.length >= 20 && t.length <= 60;
/** The title: 20 to 60 characters where every choice and the place fit. Where they do not, the shortest words with the whole place name:
 *  a title of its own counts for more than its length, and search shows the start of it. */
export function titleOf(cores: readonly string[], p: Place | null): string {
  const names = p ? placeCalled(p).map((n) => ` in ${n}`) : [""];
  for (const c of cores) for (const n of names) if (fits(c + n)) return c + n;
  const last = cores[cores.length - 1]! + names[names.length - 1]!; return last.length < 20 ? `${last} by Zillions` : last;
}
