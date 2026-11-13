import type { Metadata } from "next";
import { StorefrontLayout } from "@/components/layout/StorefrontLayout";
import { ProductCard } from "@/components/catalog/ProductCard";
import { createClient } from "@/lib/supabase/server";
import { getTenantIdFromHeaders } from "@/lib/tenant";
import type { ProductType } from "@/types/database";

export const metadata: Metadata = {
  title: "Shop Custom Apparel | Zillions",
  description: "Browse 900+ custom apparel products. T-shirts, hoodies, hats, tote bags and more. Screen printing, embroidery, DTF, and DTG. Instant pricing.",
  openGraph: {
    title: "Shop Custom Apparel | Zillions",
    description: "Browse 900+ blanks ready for your logo. Screen printing, embroidery, DTF, and DTG. Live pricing, no salesperson.",
    images: [{ url: "/Logo.png", width: 800, height: 400 }],
  },
};

const PAGE_SIZE = 24;

const PRODUCT_TYPES: { value: string; label: string }[] = [
  { value: "", label: "All Products" },
  { value: "t-shirt", label: "T-Shirts" },
  { value: "hoodie", label: "Hoodies" },
  { value: "crewneck", label: "Crewnecks" },
  { value: "hat-snapback", label: "Snapback Hats" },
  { value: "hat-fitted", label: "Fitted Hats" },
  { value: "hat-dad", label: "Dad Hats" },
  { value: "tote-bag", label: "Tote Bags" },
  { value: "long-sleeve", label: "Long Sleeves" },
  { value: "polo", label: "Polos" },
  { value: "jacket", label: "Jackets" },
  { value: "promo", label: "Promo Products" },
];

interface CatalogPageProps {
  searchParams: {
    type?: string;
    page?: string;
    q?: string;
  };
}

export default async function CatalogPage({ searchParams }: CatalogPageProps) {
  const tenantId = await getTenantIdFromHeaders();
  const supabase = await createClient();

  const currentType = searchParams.type ?? "";
  const currentPage = Math.max(1, parseInt(searchParams.page ?? "1", 10));
  const searchQuery = searchParams.q ?? "";
  const offset = (currentPage - 1) * PAGE_SIZE;

  let query = supabase
    .from("products")
    .select("*", { count: "exact" })
    .eq("is_active", true)
    .range(offset, offset + PAGE_SIZE - 1)
    .order("name");

  if (currentType) {
    query = query.eq("product_type", currentType as ProductType);
  }

  const { data: products, count } = await query;

  const totalPages = Math.ceil((count ?? 0) / PAGE_SIZE);
  const activeTypeLabel =
    PRODUCT_TYPES.find((t) => t.value === currentType)?.label ?? "All Products";

  return (
    <StorefrontLayout>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        {/* Header */}
        <div className="mb-8">
          <p className="label-red mb-2">Catalog</p>
          <h1 className="font-display text-5xl tracking-widest">{activeTypeLabel}</h1>
          {count !== null && (
            <p className="font-body text-sm text-brand-black/40 mt-1">
              {count} product{count !== 1 ? "s" : ""}
            </p>
          )}
        </div>

        <div className="flex flex-col md:flex-row gap-8">
          {/* Sidebar filters */}
          <aside className="w-full md:w-48 flex-shrink-0">
            <h2 className="font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/40 mb-3">
              Category
            </h2>
            <nav className="flex flex-col gap-0.5">
              {PRODUCT_TYPES.map((t) => (
                <a
                  key={t.value}
                  href={`/catalog${t.value ? `?type=${t.value}` : ""}`}
                  className={`block px-3 py-2 font-subheading text-sm font-semibold uppercase tracking-wide transition-colors ${
                    currentType === t.value
                      ? "bg-brand-red text-white"
                      : "text-brand-black/60 hover:text-brand-red"
                  }`}
                >
                  {t.label}
                </a>
              ))}
            </nav>
          </aside>

          {/* Product grid */}
          <div className="flex-1">
            {!products || products.length === 0 ? (
              <div className="text-center py-20 text-brand-black/40">
                <p className="font-subheading text-lg uppercase tracking-wide">
                  No products found
                </p>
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
                      <a
                        key={page}
                        href={`/catalog?${currentType ? `type=${currentType}&` : ""}page=${page}`}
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
