import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { StorefrontLayout } from "@/components/layout/StorefrontLayout";
import { ArrowRight, Calendar } from "lucide-react";

export const metadata: Metadata = {
  title: "Blog | Zillions",
  description: "Custom apparel tips, merch trends, and decoration guides from the Zillions team.",
  openGraph: {
    title: "Blog | Zillions",
    description: "Custom apparel tips, merch trends, and decoration guides from the Zillions team.",
    images: [{ url: "/Logo.png", width: 800, height: 400 }],
  },
};

interface BlogPost {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  cover_image?: string;
  published_at: string;
  author?: string;
  tags?: string[];
}

async function getPosts(): Promise<BlogPost[]> {
  try {
    const res = await fetch("https://almash.ca/api/blogs?source=zillions", {
      next: { revalidate: 3600 },
    });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? data : (data.posts ?? data.data ?? []);
  } catch {
    return [];
  }
}

function formatDate(dateStr: string) {
  const d = new Date(dateStr);
  return d.toLocaleDateString("en-CA", { year: "numeric", month: "long", day: "numeric" });
}

export default async function BlogPage() {
  const posts = await getPosts();

  return (
    <StorefrontLayout>
      {/* Header */}
      <section className="bg-brand-black text-white py-20 px-4 relative overflow-hidden min-h-[320px] flex flex-col justify-center">
        <div className="absolute top-0 left-0 w-full h-1 bg-brand-red z-10" />
        <div className="relative z-10 max-w-4xl mx-auto w-full">
          <p className="label-red text-brand-red mb-4">Zillions</p>
          <h1 className="font-display text-6xl md:text-8xl tracking-widest leading-none mb-4">
            Blog
          </h1>
          <p className="font-subheading text-lg text-white/70 tracking-wide">
            Custom apparel tips, merch trends, and decoration guides.
          </p>
        </div>
      </section>

      {/* Posts */}
      <section className="py-16 px-4">
        <div className="max-w-5xl mx-auto">
          {posts.length === 0 ? (
            <div className="text-center py-20 text-brand-black/40">
              <p className="font-subheading text-lg uppercase tracking-wide">No posts yet</p>
              <p className="font-body text-sm mt-2">Check back soon.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
              {posts.map((post) => (
                <Link
                  key={post.id ?? post.slug}
                  href={`/blog/${post.slug}`}
                  className="group flex flex-col border border-brand-grey-dark hover:border-brand-red transition-colors overflow-hidden"
                >
                  {post.cover_image && (
                    <div className="relative aspect-[16/9] overflow-hidden bg-brand-grey">
                      <Image
                        src={post.cover_image}
                        alt={post.title}
                        fill
                        className="object-cover group-hover:scale-105 transition-transform duration-300"
                        sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                      />
                    </div>
                  )}
                  <div className="flex flex-col flex-1 p-5">
                    {post.tags && post.tags.length > 0 && (
                      <p className="font-subheading text-xs font-semibold uppercase tracking-widest text-brand-red mb-2">
                        {post.tags[0]}
                      </p>
                    )}
                    <h2 className="font-display text-xl tracking-widest leading-tight mb-3 group-hover:text-brand-red transition-colors">
                      {post.title}
                    </h2>
                    {post.excerpt && (
                      <p className="font-body text-sm text-brand-black/60 leading-relaxed flex-1 mb-4">
                        {post.excerpt}
                      </p>
                    )}
                    <div className="flex items-center justify-between mt-auto">
                      <div className="flex items-center gap-1.5 text-xs text-brand-black/40 font-body">
                        <Calendar className="w-3.5 h-3.5" />
                        {formatDate(post.published_at)}
                      </div>
                      <span className="flex items-center gap-1 font-subheading text-xs font-semibold uppercase tracking-wide text-brand-red">
                        Read <ArrowRight className="w-3 h-3" />
                      </span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>
    </StorefrontLayout>
  );
}
