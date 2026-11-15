import { forStore } from "@/server/store-meta";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { product as productLd } from "@almash/kit/seo";
import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { EditorLoader } from "@/features/editor/EditorLoader";
import { JsonLd, Crumbs } from "@/features/seo/JsonLd";
import { call } from "@/server/db";
import { siteData } from "@/server/settings";
import { currentTenant } from "@/server/tenant";
import { dynamicMeta, fit } from "@/lib/pages";
import { SITE, METHOD_LABEL } from "@/lib/site-seo";
import { priceLine } from "@/lib/pricing/line";
import type { Product, ProductPrintArea } from "@/types/database";
import { ShareButton } from "@/features/app-shell/ShareButton";

interface Props { params: Promise<{ id: string }> }
type Loaded = { product: Product; print_areas: ProductPrintArea[] } | null;
const load = (ref: string) => (/^[a-z0-9-]{2,80}$/.test(ref) ? call<Loaded>("product_get", ref) : Promise.resolve(null));

/** The price of one piece at 24 pieces with the product's first method: a real figure from the pricing engine. */
function fromPrice(p: Product, markupPct = 0): number {
  const method = p.available_methods[0] ?? "screen_print";
  const l = priceLine(p, { color: p.variants[0]?.color ?? "", sizes: { M: 24 }, printMethod: method, locations: ["front"], printSize: "medium", colorCount: 1, stitchCount: 5000, speedTier: "standard" }, markupPct);
  return Math.round(l.lineTotalCents / 24);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const r = await load((await params).id);
  if (!r) return { title: "Product not found", robots: { index: false, follow: false } };
  const p = r.product;
  const methods = p.available_methods.map((m) => METHOD_LABEL[m]).join(", ");
  const title = fit(`Custom ${p.name}`, 49);
  return forStore(dynamicMeta({ title, path: `/product/${p.slug}`, description: `Add your logo to the ${p.name} with ${methods}. Choose colours and sizes, upload artwork and see your price update as you design.`.slice(0, 160) }), title);
}

export default async function ProductPage({ params }: Props) {
  const { id } = await params;
  const [r, tenant] = await Promise.all([load(id), currentTenant(), siteData()]);
  if (!r || !tenant) notFound();
  const { product, print_areas } = r;
  const path = `/product/${product.slug}`;
  const trail = [["Home", "/"], ["Catalogue", "/catalog"], [product.name]] as const;
  return (
    <StorefrontLayout>
      {tenant.is_zillions && <JsonLd path={path} trail={trail} nodes={[productLd(SITE, { name: product.name, path, description: product.description, sku: product.sanmar_style ?? undefined, brand: product.brand || undefined, priceCents: fromPrice(product), currency: "CAD", inStock: true })]} />}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6">
        <Crumbs trail={trail} />
        <h1 className="font-display text-4xl sm:text-5xl tracking-widest">Custom {product.name}</h1>
        <p className="font-body text-brand-black/70 max-w-3xl mt-2">{product.description}</p>
        <div className="mt-3"><ShareButton title={`Custom ${product.name}`} path={path} /></div>
      </div>
      <EditorLoader product={product} printAreas={print_areas} />
    </StorefrontLayout>
  );
}
