import { forStore } from "@/server/store-meta";
import type { Metadata } from "next";
import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { ProductCard } from "@/features/catalog/ProductCard";
import { JsonLd } from "@/features/seo/JsonLd";
import { call } from "@/server/db";
import { staticMeta } from "@/lib/pages";
import { CATALOG_PAGE_SIZE as PAGE_SIZE, PRODUCT_TYPES, METHODS } from "@/lib/catalog-filters";
import type { Product } from "@/types/database";

export function generateMetadata(): Promise<Metadata> { return forStore(staticMeta("/catalog"), "Catalogue"); }

interface CatalogPageProps {
  searchParams: Promise<{ type?: string; page?: string; q?: string; method?: string }>;
}

export default async function CatalogPage({ searchParams }: CatalogPageProps) {
  const sp = await searchParams;
  const currentType = PRODUCT_TYPES.some((t) => t.value === sp.type) ? (sp.type ?? "") : "";
  const currentMethod = METHODS.some((m) => m.value === sp.method) ? (sp.method ?? "") : "";
  const currentPage = Math.max(1, parseInt(sp.page ?? "1", 10) || 1);
  const searchQuery = (sp.q ?? "").slice(0, 60);
  const { rows: products, total: count } = await call<{ rows: Product[]; total: number }>("products_list", {
    type: currentType, method: currentMethod, q: searchQuery, limit: PAGE_SIZE, offset: (currentPage - 1) * PAGE_SIZE,
  });
  const link = (o: { type?: string; method?: string; page?: number }) => {
    const q = new URLSearchParams();
    const t = o.type ?? currentType, m = o.method ?? currentMethod;
    if (t) q.set("type", t);
    if (m) q.set("method", m);
    if (searchQuery) q.set("q", searchQuery);
    if (o.page && o.page > 1) q.set("page", String(o.page));
    const qs = q.toString();
    return `/catalog${qs ? `?${qs}` : ""}`;
  };

  const totalPages = Math.ceil((count ?? 0) / PAGE_SIZE);
  const activeTypeLabel =
    PRODUCT_TYPES.find((t) => t.value === currentType)?.label ?? "All Products";

  return (
    <StorefrontLayout>
      <JsonLd path="/catalog" trail={[["Home", "/"], ["Catalogue"]]} />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        {/* Header */}
        <div className="mb-8">
          <p className="label-red mb-2">Catalog</p>
          <h1 className="font-display text-5xl tracking-widest">{activeTypeLabel}</h1>
          {(
            <p className="font-body text-sm text-brand-black/60 mt-1">
              {count} product{count !== 1 ? "s" : ""}
            </p>
          )}
        </div>

        <div className="flex flex-col md:flex-row gap-8">
          {/* Sidebar filters */}
          <aside className="w-full md:w-48 flex-shrink-0">
            <h2 className="font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/60 mb-3">
              Category
            </h2>
            <nav aria-label="Category" className="flex gap-1 overflow-x-auto md:flex-col md:gap-0.5">
              {PRODUCT_TYPES.map((t) => (
                <a data-bm="sm"
                  key={t.value}
                  href={link({ type: t.value })}
                  className={`flex shrink-0 items-center whitespace-nowrap min-h-11 md:min-h-0 px-3 py-2 font-subheading text-sm font-semibold uppercase tracking-wide transition-colors ${
                    currentType === t.value
                      ? "bg-brand-red text-white"
                      : "text-brand-black/60 hover:text-brand-red"
                  }`}
                >
                  {t.label}
                </a>
              ))}
            </nav>
            <h2 className="font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/60 mt-6 mb-3">
              Decoration
            </h2>
            <nav aria-label="Decoration" className="flex gap-1 overflow-x-auto md:flex-col md:gap-0.5">
              {METHODS.map((m) => (
                <a key={m.value} href={link({ method: m.value })}
                  className={`flex shrink-0 items-center whitespace-nowrap min-h-11 md:min-h-0 px-3 py-2 font-subheading text-sm font-semibold uppercase tracking-wide transition-colors ${currentMethod === m.value ? "bg-brand-black text-white" : "text-brand-black/60 hover:text-brand-red"}`}>
                  {m.label}
                </a>
              ))}
            </nav>
            <form action="/catalog" className="mt-6">
              {currentType && <input type="hidden" name="type" value={currentType} />}
              <label htmlFor="q" className="block font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/60 mb-2">Search</label>
              <input id="q" name="q" defaultValue={searchQuery} maxLength={60} className="w-full h-10 px-3 border border-brand-grey-dark font-body text-sm" />
            </form>
          </aside>

          {/* Product grid */}
          <div className="flex-1">
            {products.length === 0 ? (
              <div className="text-center py-20 text-brand-black/60">
                <p className="font-subheading text-lg uppercase tracking-wide">
                  {currentType && !searchQuery && !currentMethod ? `No ${activeTypeLabel.toLowerCase()} to order right now` : "No products found"}
                </p>
                <p className="mt-3 font-body"><a href="/quote" className="underline text-brand-black">Ask us for a price instead</a></p>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                  {products.map((product) => (
                    <ProductCard key={product.id} product={product} />
                  ))}
                </div>

                {/* Pagination */}
                {totalPages > 1 && (
                  <div className="flex justify-center gap-2 mt-10">
                    {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
                      <a data-bm="sm"
                        key={page}
                        href={link({ page })}
                        className={`w-9 h-9 flex items-center justify-center font-subheading text-sm font-semibold transition-colors ${
                          page === currentPage
                            ? "bg-brand-red text-white"
                            : "border border-brand-grey-dark hover:border-brand-red hover:text-brand-red"
                        }`}
                      >
                        {page}
                      </a>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </StorefrontLayout>
  );
}
