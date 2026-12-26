import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { dynamicMeta } from "@/lib/pages";
import type { SeoPage } from "./families";
import { ALIASES, resolveFull } from "./localized";
import { retiredTo } from "./places";

/** Shared by the route trees: an unknown or invalid combination answers 404. */
export const resolveFor = (family: string, parts: string[]): SeoPage | null => resolveFull(`/${family}/${parts.join("/")}`);
/** The address a page moved to, or null: a method's other name goes to the method (REQ-134), a comparison asked for the other way round to
 *  its one address, a place that is not served to its nearest served one (REQ-084). All at once, so one redirect is enough. */
export const retiredPath = (family: string, parts: string[]): string | null => {
  const at = (xs: string[]) => resolveFor(family, xs)?.path ?? null;
  const own = parts.map((s, i) => (parts[i - 1] === "in" || parts[i - 1] === "for" ? s : ALIASES.get(s)?.slug ?? s));
  const last = own[own.length - 1]!; const placed = family === "in" ? own.length === 1 : own.length >= 3 && own[own.length - 2] === "in";
  const to = placed ? retiredTo(last) : null; const moved = to ? [...own.slice(0, -1), to] : own;
  const [a, b, more] = family === "compare" ? moved[0]!.split("-vs-") : []; const flipped = a && b && !more ? [`${b}-vs-${a}`, ...moved.slice(1)] : null;
  const found = at(moved) ?? (flipped && at(flipped)); return found === `/${family}/${parts.join("/")}` ? null : found;
};
export const pageFor = (family: string, parts: string[]): SeoPage => { const r = resolveFor(family, parts); if (r) return r; const to = retiredPath(family, parts); if (to) permanentRedirect(to); return notFound(); };
export const metaFor = async (family: string, parts: string[]): Promise<Metadata> => {
  const r = resolveFor(family, parts);
  return r ? dynamicMeta({ path: r.path, title: r.title, rawTitle: r.rawTitle, description: r.description }) : { title: "Page not found", robots: { index: false, follow: false } };
};
