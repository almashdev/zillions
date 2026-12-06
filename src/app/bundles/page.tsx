import Link from "next/link";
import { JsonLd } from "@/features/seo/JsonLd";
import { siteData } from "@/server/settings";
import { staticMeta } from "@/lib/pages";
import Image from "next/image";
import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { ArrowRight, Package, PackagePlus, Package2, PackageOpen, PackageCheck, PackageSearch, Check } from "lucide-react";
import { CurrencyPrice } from "@/features/ui/CurrencyPrice";

export const metadata = staticMeta("/bundles");

interface BundleItem {
  product: string;
  qty: number;
  method: string;
  detail: string;
}

import type { LucideIcon } from "lucide-react";

interface Bundle {
  id: string;
  name: string;
  tagline: string;
  items: BundleItem[];
  totalPieces: number;
  priceCAD: number;
  badge?: string;
  highlight?: boolean;
  BundleIcon: LucideIcon;
}

const BUNDLES: Bundle[] = [
  {
    id: "starter-team",
    name: "Starter Team Pack",
    tagline: "Perfect for small teams, clubs, or new businesses getting branded.",
    items: [
      { product: "T-Shirts", qty: 25, method: "Screen Print", detail: "2-colour, front chest" },
      { product: "Hats", qty: 25, method: "Embroidery", detail: "2-colour, left panel" },
    ],
    totalPieces: 50,
    priceCAD: 649,
    badge: "Most Popular",
    highlight: true,
    BundleIcon: Package,
  },
  {
    id: "full-team",
    name: "Full Team Kit",
    tagline: "Head-to-toe branding for sports teams, corporate events, or staff.",
    items: [
      { product: "T-Shirts", qty: 25, method: "Screen Print", detail: "2-colour, front chest" },
      { product: "Hats", qty: 25, method: "Embroidery", detail: "2-colour, left panel" },
      { product: "Hoodies", qty: 25, method: "Embroidery", detail: "2-colour, left chest" },
    ],
    totalPieces: 75,
    priceCAD: 1249,
    BundleIcon: PackagePlus,
  },
  {
    id: "event-pack",
    name: "Event Pack",
    tagline: "Staff or volunteer shirts and hats for festivals, markets, and events.",
    items: [
      { product: "T-Shirts", qty: 50, method: "Screen Print", detail: "1-colour, front" },
      { product: "Hats", qty: 50, method: "Embroidery", detail: "1-colour, front" },
    ],
    totalPieces: 100,
    priceCAD: 999,
    badge: "Best Value",
    BundleIcon: Package2,
  },
  {
    id: "merch-drop",
    name: "Merch Drop",
    tagline: "Launch a merch line with a mix of wearables and headwear.",
    items: [
      { product: "T-Shirts", qty: 50, method: "Screen Print", detail: "3-colour, front" },
      { product: "Hoodies", qty: 25, method: "Screen Print", detail: "3-colour, front" },
      { product: "Hats", qty: 25, method: "Embroidery", detail: "3-colour, front" },
    ],
    totalPieces: 100,
    priceCAD: 1599,
    BundleIcon: PackageOpen,
  },
  {
    id: "corporate-gift",
    name: "Corporate Gift Set",
    tagline: "Premium gifting with embroidery on every piece. Great for client gifts.",
    items: [
      { product: "Polo Shirts", qty: 25, method: "Embroidery", detail: "2-colour, left chest" },
      { product: "Hats", qty: 25, method: "Embroidery", detail: "2-colour, left panel" },
    ],
    totalPieces: 50,
    priceCAD: 849,
    BundleIcon: PackageCheck,
  },
  {
    id: "all-in",
    name: "All-In Package",
    tagline: "The full wardrobe. Best per-piece rate on the entire site.",
    items: [
      { product: "T-Shirts", qty: 50, method: "Screen Print", detail: "2-colour, front" },
      { product: "Hoodies", qty: 50, method: "Screen Print", detail: "2-colour, front" },
      { product: "Hats", qty: 50, method: "Embroidery", detail: "2-colour, left panel" },
    ],
    totalPieces: 150,
    priceCAD: 2499,
    badge: "Lowest Per-Piece",
    BundleIcon: PackageSearch,
  },
];

const INCLUDED = [
  "All blanks sourced and fulfilled by Zillions",
  "Artwork setup and production-ready file prep",
  "Screen or embroidery setup fees included",
  "Standard delivery in 12-15 business days",
  "Rush available for +20% (7-12 business days)",
  "Mix sizes within each product type at no extra cost",
];


export default async function BundlesPage() {
  // Bundle prices are a setting (cents); the constants above are the defaults when the setting has no row for a bundle.
  const prices = (await siteData().catch(() => null))?.settings.bundles ?? {};
  const bundles = BUNDLES.map((b) => ({ ...b, priceCAD: prices[b.id] ? prices[b.id]! / 100 : b.priceCAD }));
  return (
    <StorefrontLayout>
      <JsonLd path="/bundles" trail={[["Home", "/"], ["Bundles"]]} />
      {/* Hero */}
      <section className="bg-brand-black text-white py-20 px-4 relative overflow-hidden min-h-[420px] flex flex-col justify-center">
        <Image
          src="https://images.unsplash.com/photo-1523381210434-271e8be1f52b?auto=format&fit=crop&w=1920&q=80"
          alt="Team in matching branded gear"
          fill
          className="object-cover opacity-20"
          sizes="100vw"
        />
        <div className="absolute top-0 left-0 w-full h-1 bg-brand-red z-10" />
        <div className="absolute inset-0 bg-gradient-to-b from-brand-black/60 via-transparent to-brand-black/80 z-10" />
        <div className="relative z-20 max-w-4xl mx-auto w-full">
          <p className="label-red !text-brand-red-on-dark mb-4">Bundles and Packages</p>
          <h1 className="font-display text-6xl md:text-8xl tracking-widest leading-none mb-6">
            More.<br />For Less.
          </h1>
          <p className="font-subheading text-lg md:text-xl text-white/70 max-w-2xl mb-8 tracking-wide">
            Pre-configured bundles combine multiple apparel types into one order at a locked-in price. No math required.
          </p>
          <Link data-bm="primary"
            href="/quote"
            className="inline-flex items-center gap-2 px-8 py-4 bg-brand-red font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red-dark transition-colors"
          >
            Build a Custom Bundle <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </section>

      {/* What is included */}
      <section className="py-16 px-4 bg-brand-grey">
        <div className="max-w-5xl mx-auto">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-10 items-center">
            <div>
              <p className="label-red mb-3">Every Bundle Includes</p>
              <h2 className="font-display text-4xl tracking-widest mb-6">Everything Done for You</h2>
              <p className="font-body text-sm text-brand-black/60 mb-6">
                Bundles are all-in prices. There are no hidden fees, no setup surprises, and no minimums beyond what the bundle states.
              </p>
            </div>
            <ul className="space-y-3">
              {INCLUDED.map((item) => (
                <li key={item} className="flex items-start gap-3 font-body text-sm text-brand-black/70">
                  <Check className="w-4 h-4 text-brand-red flex-shrink-0 mt-0.5" />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Bundle cards */}
      <section className="py-20 px-4">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-12">
            <p className="label-red mb-3">Available Packages</p>
            <h2 className="font-display text-5xl tracking-widest">Choose Your Bundle</h2>
            <p className="font-body text-sm text-brand-black/60 mt-3">
              All prices in CAD. Garment colour and exact styles chosen at order time. Mix sizes freely.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {bundles.map((bundle) => (
              <div
                key={bundle.id}
                className={`relative flex flex-col border ${bundle.highlight ? "border-brand-red" : "border-brand-grey-dark"} bg-white`}
              >
                {bundle.badge && (
                  <div className="absolute top-0 right-0 bg-brand-red text-white font-subheading text-xs font-semibold uppercase tracking-widest px-3 py-1">
                    {bundle.badge}
                  </div>
                )}

                <div className="p-6 flex-1">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-14 h-14 bg-brand-black flex items-center justify-center flex-shrink-0">
                      <bundle.BundleIcon className="w-7 h-7 text-brand-red" />
                    </div>
                    <div>
                      <h3 className="font-display text-xl tracking-widest">{bundle.name}</h3>
                      <span className="font-body text-xs text-brand-black/60">{bundle.totalPieces} pieces total</span>
                    </div>
                  </div>

                  <p className="font-body text-sm text-brand-black/60 mb-5">{bundle.tagline}</p>

                  <div className="space-y-2 mb-6">
                    {bundle.items.map((item) => (
                      <div key={item.product} className="flex items-start gap-2 py-2 border-b border-brand-grey-dark last:border-0">
                        <span className="w-1.5 h-1.5 rounded-full bg-brand-red flex-shrink-0 mt-2" />
                        <div>
                          <span className="font-subheading text-xs font-semibold uppercase tracking-wide">
                            {item.qty} {item.product}
                          </span>
                          <span className="font-body text-xs text-brand-black/60 ml-2">
                            {item.method} / {item.detail}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="flex items-baseline gap-2">
                    <CurrencyPrice amount={bundle.priceCAD} className="font-display text-4xl tracking-widest" />
                    <span className="font-body text-xs text-brand-black/60">all-in</span>
                  </div>
                  <p className="font-body text-xs text-brand-black/60 mt-1">
                    <CurrencyPrice amount={Math.round(bundle.priceCAD / bundle.totalPieces)} /> per piece
                  </p>
                </div>

                <div className="px-6 pb-6">
                  <Link
                    href={`/quote?bundle=${bundle.id}`}
                    className={`w-full flex items-center justify-center gap-2 px-4 py-3 font-subheading font-semibold uppercase tracking-widest text-sm transition-colors ${
                      bundle.highlight
                        ? "bg-brand-red text-white hover:bg-brand-red-dark"
                        : "bg-brand-black text-white hover:bg-brand-red"
                    }`}
                  >
                    Order This Bundle <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Custom bundle CTA */}
      <section className="py-20 px-4 bg-brand-black text-white text-center relative">
        <div className="absolute top-0 left-0 w-full h-1 bg-brand-red" />
        <div className="max-w-3xl mx-auto">
          <p className="label-red !text-brand-red-on-dark mb-4">Need Something Different?</p>
          <h2 className="font-display text-5xl md:text-6xl tracking-widests mb-6">Build Your Own</h2>
          <p className="font-subheading text-base text-white/60 tracking-wide mb-8 max-w-xl mx-auto">
            Need a different quantity, decoration method, or product mix? Use the quote form to configure exactly what you need. We price every order by hand.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link data-bm="primary"
              href="/quote"
              className="inline-flex items-center gap-2 px-8 py-4 bg-brand-red font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red-dark transition-colors"
            >
              Get a Custom Quote <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/catalog"
              className="inline-flex items-center gap-2 px-8 py-4 border border-white/20 font-subheading font-semibold uppercase tracking-widest text-sm hover:border-brand-red hover:text-brand-red transition-colors"
            >
              Browse Products
            </Link>
          </div>
        </div>
      </section>
    </StorefrontLayout>
  );
}
