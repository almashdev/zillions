import Link from "next/link";
import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { OfferBand } from "@/features/seo/OfferBand";
import { JsonLd, Crumbs } from "@/features/seo/JsonLd";
import { day } from "@/features/orders/OrderSummary";
import { call } from "@/server/db";
import { staticMeta } from "@/lib/pages";

export const metadata = staticMeta("/blog");
export interface PostRow { slug: string; title: string; description: string; cover_url: string | null; published_at: string; updated_at: string }

// Posts are served from this site's own database (the old site read them from another site's API on every view).
export default async function Blog() {
  const posts = await call<PostRow[]>("posts_list");
  const trail = [["Home", "/"], ["Blog"]] as const;
  return (
    <StorefrontLayout>
      <JsonLd path="/blog" trail={trail} />
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <Crumbs trail={trail} />
        <h1 className="font-display text-5xl tracking-widest mb-4">Custom merch guides and news</h1>
        <p className="font-body text-lg text-brand-black/80 mb-8">Notes from the Zillions team on decoration methods, artwork and ordering merch.</p>
        {posts.length === 0 ? (
          <p className="font-body border-l-4 border-brand-black bg-brand-grey px-4 py-3">New guides are on the way. Until then, start with <Link className="underline" href="/services">how the decoration methods compare</Link> or the <Link className="underline" href="/cost">price guides</Link>.</p>
        ) : (
          <ul className="flex flex-col gap-6">
            {posts.map((p) => (
              <li key={p.slug} className="border-b border-brand-grey-dark pb-6">
                <p className="font-subheading text-xs uppercase tracking-widest text-brand-black/70 mb-1">{day(p.published_at)}</p>
                <h2 className="text-3xl mb-2"><Link href={`/blog/${p.slug}`} className="hover:text-brand-red">{p.title}</Link></h2>
                <p className="font-body text-brand-black/80">{p.description}</p>
              </li>
            ))}
          </ul>
        )}
        <OfferBand />
      </div>
    </StorefrontLayout>
  );
}
