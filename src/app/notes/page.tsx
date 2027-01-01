import "@almash/kit/blog/blog.css";
import { notFound } from "next/navigation";
import { BlogIndex } from "@almash/kit/blog/pages";
import { pageMeta } from "@almash/kit/seo";
import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { NOTES } from "@/features/notes/config";
import { SITE } from "@/lib/site-seo";
import { publishedNotes } from "@/server/notes";
import { currentTenant } from "@/server/tenant";

// REQ-085: the quiet blog, on the Zillions site only (a store's own address has no notes). No menu item; one small footer link; posts are in the sitemap.
export const dynamic = "force-dynamic";
export const generateMetadata = () => pageMeta(SITE, { title: "Notes from Zillions: how custom merch gets made", rawTitle: true, description: "How Zillions works, written by the people who run it: the steps, the rules and the small details behind every custom order.", path: NOTES.basePath });
export default async function Notes() {
  const tenant = await currentTenant().catch(() => null);
  if (tenant && !tenant.is_platform) notFound();
  const posts = await publishedNotes();
  return <StorefrontLayout><BlogIndex cfg={NOTES} posts={posts} seo={SITE} />{posts.length ? null : <p className="max-w-[44rem] mx-auto px-4 pb-16 font-body">No notes are published yet. Until then, see <a href="/how-it-works" className="underline text-brand-red">how an order works</a>.</p>}</StorefrontLayout>;
}
