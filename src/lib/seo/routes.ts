import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { dynamicMeta } from "@/lib/pages";
import { resolveFull, type Resolved } from "./localized";

/** Shared by the route trees: unknown or invalid combinations answer 404; a page outside the core scope is served noindex, follow. */
export const resolveFor = (family: string, parts: string[]): Resolved | null => resolveFull(`/${family}/${parts.join("/")}`);
export const pageFor = (family: string, parts: string[]): Resolved => resolveFor(family, parts) ?? notFound();
export const metaFor = (family: string, parts: string[]): Metadata => {
  const r = resolveFor(family, parts);
  return r ? dynamicMeta({ path: r.page.path, title: r.page.title, description: r.page.description, index: r.index }) : { title: "Page not found", robots: { index: false, follow: false } };
};
