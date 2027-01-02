import { forStore } from "@/server/store-meta";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { product as productLd } from "@almash/kit/seo";
import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { OfferBand } from "@/features/seo/OfferBand";
import { EditorLoader } from "@/features/editor/EditorLoader";
import { JsonLd, Crumbs } from "@/features/seo/JsonLd";
import { call } from "@/server/db";
import { siteData } from "@/server/settings";
import { currentTenant } from "@/server/tenant";
import { dynamicMeta, fit, sayWithin } from "@/lib/pages";
import { SITE, METHOD_LABEL } from "@/lib/site-seo";
import { fromPriceCents } from "@/lib/pricing/line";
import type { Product, ProductPrintArea } from "@/types/database";
import { ShareButton } from "@/features/app-shell/ShareButton";

interface Props { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }
type Loaded = { product: Product; print_areas: ProductPrintArea[] } | null;
const load = (ref: string) => (/^[a-z0-9-]{2,80}$/.test(ref) ? call<Loaded>("product_get", ref) : Promise.resolve(null));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const r = await load((await params).id);
  if (!r) return { title: "Product not found", robots: { index: false, follow: false } };
  const p = r.product;
  const methods = p.available_methods.map((m) => METHOD_LABEL[m]).join(", ");
  const title = fit(`Custom ${p.name}`, 49);
  return forStore(dynamicMeta({ title, path: `/product/${p.slug}`, description: sayWithin(`Add your logo to the ${p.name} with ${methods}. Choose colours and sizes, upload artwork and see your price update as you design.`) }), title);
}

export default async function ProductPage({ params, searchParams }: Props) {
  const [{ id }, q] = await Promise.all([params, searchParams]);
  const one = (k: string) => (typeof q[k] === "string" ? (q[k] as string).slice(0, 60) : undefined), qty = Number(one("qty"));
  const start = { color: one("color"), method: one("method"), quantity: Number.isInteger(qty) && qty >= 1 && qty <= 10_000 ? qty : undefined };
  const [r, tenant] = await Promise.all([load(id), currentTenant(), siteData()]);
  if (!r || !tenant) notFound();
  const { product, print_areas } = r;
  const path = `/product/${product.slug}`;
  const trail = [["Home", "/"], ["Catalogue", "/catalog"], [product.name]] as const;
  return (
    <StorefrontLayout>
      {tenant.is_platform && <JsonLd path={path} trail={trail} nodes={[productLd(SITE, { name: product.name, path, description: product.description, sku: product.sanmar_style ?? undefined, brand: (!product.our_pick && product.brand) || undefined, priceCents: fromPriceCents(product), currency: "CAD", inStock: true })]} />}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6">
        <Crumbs trail={trail} />
        <h1 className="font-display text-4xl sm:text-5xl tracking-widest">Custom {product.name}</h1>
        <p className="font-body text-brand-black/70 max-w-3xl mt-2">{product.description}{product.our_pick && <> <a href={`/catalog?type=${product.product_type}`} className="underline">Choose the brand yourself</a></>}</p>
        <div className="mt-3"><ShareButton title={`Custom ${product.name}`} path={path} /></div>
      </div>
      <EditorLoader product={product} printAreas={print_areas} start={start} />
      {tenant.is_platform && <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-12"><OfferBand /></div>}
    </StorefrontLayout>
  );
}
