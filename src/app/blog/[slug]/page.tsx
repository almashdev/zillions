import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { article as articleLd } from "@almash/kit/seo";
import { render } from "@almash/kit/guides";
import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { OfferBand } from "@/features/seo/OfferBand";
import { JsonLd, Crumbs } from "@/features/seo/JsonLd";
import { day } from "@/features/orders/OrderSummary";
import { call } from "@/server/db";
import { dynamicMeta } from "@/lib/pages";
import { SITE } from "@/lib/site-seo";

interface Post { slug: string; title: string; description: string; body_md: string; cover_url: string | null; published_at: string; updated_at: string }
interface Props { params: Promise<{ slug: string }> }
const load = (slug: string) => (/^[a-z0-9-]{2,100}$/.test(slug) ? call<Post | null>("post_get", slug) : Promise.resolve(null));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const post = await load((await params).slug);
  if (!post) return { title: "Post not found", robots: { index: false, follow: false } };
  return dynamicMeta({ path: `/blog/${post.slug}`, title: post.title.slice(0, 49), description: post.description.slice(0, 160), type: "article", published: post.published_at, modified: post.updated_at });
}

export default async function BlogPost({ params }: Props) {
  const post = await load((await params).slug);
  if (!post) notFound();
  const path = `/blog/${post.slug}`;
  const trail = [["Home", "/"], ["Blog", "/blog"], [post.title]] as const;
  // the kit's Markdown subset escapes everything it does not know, so the body is safe to place as HTML
  const html = render(post.body_md, { idPrefix: "post" }).html;
  return (
    <StorefrontLayout>
      <JsonLd path={path} trail={trail} nodes={[articleLd(SITE, { headline: post.title, path, description: post.description, published: post.published_at, modified: post.updated_at, author: "Zillions" })]} />
      <article className="max-w-3xl mx-auto px-4 py-10">
        <Crumbs trail={trail} />
        <p className="font-subheading text-xs uppercase tracking-widest text-brand-black/70 mb-2">{day(post.published_at)}</p>
        <h1 className="font-display text-4xl md:text-6xl tracking-widest leading-tight mb-6">{post.title}</h1>
        <div className="post-body font-body text-lg leading-relaxed" dangerouslySetInnerHTML={{ __html: html }} />
        <aside className="mt-12 bg-brand-black text-white p-8">
          <h2 className="text-3xl mb-2">Ready to order?</h2>
          <p className="font-body text-white/80 mb-4">Browse the catalogue and get instant pricing on screen printing, embroidery, DTF and DTG.</p>
          <Link data-bm="primary" href="/catalog" className="inline-flex h-12 items-center px-6 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm">Browse the catalogue</Link>
        </aside>
      </article>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pb-10"><OfferBand /></div>
    </StorefrontLayout>
  );
}
