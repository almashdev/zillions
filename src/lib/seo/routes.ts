import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { dynamicMeta } from "@/lib/pages";
import { resolvePath, type SeoPage } from "./families";

/** Shared by the four route trees: unknown or invalid combinations answer 404, valid ones get their own metadata. */
export const pageFor = (family: string, parts: string[]): SeoPage => resolvePath(`/${family}/${parts.join("/")}`) ?? notFound();
export const metaFor = (family: string, parts: string[]): Metadata => {
  const d = resolvePath(`/${family}/${parts.join("/")}`);
  return d ? dynamicMeta({ path: d.path, title: d.title, description: d.description }) : { title: "Page not found", robots: { index: false, follow: false } };
};
