import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { dynamicMeta } from "@/lib/pages";
import { earned } from "@/server/earned";
import { resolveFull, type Resolved } from "./localized";
import { retiredTo } from "./places";

/** Shared by the route trees: unknown or invalid combinations answer 404; a page outside the core scope is served noindex, follow, unless people found it in search (REQ-112). */
export const resolveFor = (family: string, parts: string[]): Resolved | null => resolveFull(`/${family}/${parts.join("/")}`);
/** A place that is no longer served (REQ-084) sends the same page to its nearest served parent with a permanent redirect; nothing else changes. */
export const retiredPath = (family: string, parts: string[]): string | null => {
  // a comparison asked for the other way round has one address: straight to it, with the place already moved if it was
  if (family === "compare") {
    const [a, b, more] = (parts[0] ?? "").split("-vs-"); const flip = a && b && !more ? [`${b}-vs-${a}`, ...parts.slice(1)] : null;
    if (flip && !resolveFor(family, parts)) { const moved = resolveFor(family, flip); const place = moved ? null : placeMoved(family, flip); if (moved || place) return moved ? moved.page.path : place; }
  }
  return placeMoved(family, parts);
};
const placeMoved = (family: string, parts: string[]): string | null => {
  const last = parts[parts.length - 1]; if (!last) return null;
  const hasIn = family === "in" ? parts.length === 1 : parts.length >= 3 && parts[parts.length - 2] === "in"; if (!hasIn) return null;
  const to = retiredTo(last); return to ? `/${family}/${[...parts.slice(0, -1), to].join("/")}` : null;
};
export const pageFor = (family: string, parts: string[]): Resolved => { const r = resolveFor(family, parts); if (r) return r; const to = retiredPath(family, parts); if (to) permanentRedirect(to); return notFound(); };
export const metaFor = async (family: string, parts: string[]): Promise<Metadata> => {
  const r = resolveFor(family, parts);
  return r ? dynamicMeta({ path: r.page.path, title: r.page.title, description: r.page.description, index: r.index || (r.page.path === `/${family}/${parts.join("/")}` && await earned.has(r.page.path)) }) : { title: "Page not found", robots: { index: false, follow: false } };
};
