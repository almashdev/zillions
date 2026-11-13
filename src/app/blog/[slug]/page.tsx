import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { ArrowLeft, Calendar, User } from "lucide-react";

interface BlogPost {
  id: string;
  slug: string;
  title: string;
  excerpt?: string;
  content: string;
  cover_image?: string;
  published_at: string;
  author?: string;
  tags?: string[];
  meta_title?: string;
  meta_description?: string;
}

async function getPost(slug: string): Promise<BlogPost | null> {
  try {
    const res = await fetch(`https://almash.ca/api/blogs/${slug}?source=zillions`, {
      next: { revalidate: 3600 },
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data.post ?? data ?? null;
  } catch {
    return null;
  }
}

async function getAllSlugs(): Promise<string[]> {
  try {
    const res = await fetch("https://almash.ca/api/blogs?source=zillions", {
      next: { revalidate: 3600 },
    });
    if (!res.ok) return [];
    const data = await res.json();
    const posts: BlogPost[] = Array.isArray(data) ? data : (data.posts ?? data.data ?? []);
    return posts.map((p) => p.slug).filter(Boolean);
  } catch {
    return [];
  }
}

export async function generateStaticParams() {
  const slugs = await getAllSlugs();
  return slugs.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  const post = await getPost(params.slug);
  if (!post) return { title: "Post Not Found | Zillions Blog" };

  const title = post.meta_title ?? `${post.title} | Zillions Blog`;
  const description = post.meta_description ?? post.excerpt ?? "Read on the Zillions blog.";

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      images: post.cover_image ? [{ url: post.cover_image }] : [{ url: "/Logo.png" }],
    },
    alternates: {
      canonical: `https://zillions.ca/blog/${post.slug}`,
    },
  };
}

function formatDate(dateStr: string) {
  const d = new Date(dateStr);
  return d.toLocaleDateString("en-CA", { year: "numeric", month: "long", day: "numeric" });
}

export default async function BlogPostPage({ params }: { params: { slug: string } }) {
  const post = await getPost(params.slug);
  if (!post) notFound();

  return (
    <StorefrontLayout>
      {/* Back nav */}
      <div className="max-w-3xl mx-auto px-4 pt-8">
        <Link
          href="/blog"
          className="inline-flex items-center gap-2 font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/40 hover:text-brand-red transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Blog
        </Link>
      </div>

      {/* Hero image */}
      {post.cover_image && (
        <div className="relative aspect-[21/9] w-full max-h-[480px] overflow-hidden bg-brand-grey mt-6">
          <Image
            src={post.cover_image}
            alt={post.title}
            fill
            className="object-cover"
            priority
            sizes="100vw"
          />
        </div>
      )}

      {/* Article */}
      <article className="max-w-3xl mx-auto px-4 py-12">
        {/* Tags */}
        {post.tags && post.tags.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-4">
            {post.tags.map((tag) => (
              <span
                key={tag}
                className="px-2 py-0.5 font-subheading text-xs font-semibold uppercase tracking-widest text-brand-red border border-brand-red/30 bg-brand-red/5"
              >
                {tag}
              </span>
            ))}
          </div>
        )}

        {/* Title */}
        <h1 className="font-display text-4xl md:text-6xl tracking-widests leading-tight mb-6">
          {post.title}
        </h1>

        {/* Meta */}
        <div className="flex flex-wrap items-center gap-4 mb-8 pb-8 border-b border-brand-grey-dark">
          {post.author && (
            <span className="flex items-center gap-1.5 font-body text-sm text-brand-black/50">
              <User className="w-4 h-4" />
              {post.author}
            </span>
          )}
          <span className="flex items-center gap-1.5 font-body text-sm text-brand-black/50">
            <Calendar className="w-4 h-4" />
            {formatDate(post.published_at)}
          </span>
        </div>

        {/* Content */}
        <div
          className="prose prose-lg max-w-none font-body prose-headings:font-display prose-headings:tracking-widest prose-a:text-brand-red prose-a:no-underline hover:prose-a:underline prose-img:rounded-none"
          dangerouslySetInnerHTML={{ __html: post.content }}
        />

        {/* CTA */}
        <div className="mt-16 p-8 bg-brand-black text-white text-center">
          <h2 className="font-display text-3xl tracking-widests mb-3">Ready to create something?</h2>
          <p className="font-body text-sm text-white/70 mb-6">
            Browse the catalogue and get instant pricing on screen printing, embroidery, DTF, and DTG.
          </p>
          <Link
            href="/catalog"
            className="inline-flex items-center gap-2 px-8 py-3 bg-brand-red font-subheading font-semibold uppercase tracking-widests text-sm hover:bg-brand-red-dark transition-colors"
          >
            Shop the Catalog
          </Link>
        </div>
      </article>
    </StorefrontLayout>
  );
}
