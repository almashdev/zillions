import Link from "next/link";
import { JsonLd } from "@/features/seo/JsonLd";
import { staticMeta } from "@/lib/pages";
import Image from "next/image";
import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { ArrowRight, Check } from "lucide-react";
import { DTF_RATES_BY_SIZE, DTF_COLOR_MULTIPLIERS } from "@/lib/pricing/matrices";

export const metadata = staticMeta("/services/dtf");

const PROS = [
  "No minimums - order as few as 1 piece",
  "Full CMYK colour, no per-colour pricing",
  "No setup fees - ever",
  "Works on cotton, polyester, nylon, and more",
  "Great for gradients and photographic artwork",
];

const NOTES = [
  "Applied with a heat press",
  "No setup fee",
  "Best on light to mid-tone fabrics",
  "Durable wash performance",
  "Price is per side, per piece",
];

const SIZES = ["small", "medium", "large", "xl"] as const;
const SIZE_LABELS: Record<typeof SIZES[number], string> = {
  small: "Small (up to 5x5)",
  medium: "Medium (5x5-10x10)",
  large: "Large (10x10-14x15)",
  xl: 'XL (14x15"+)',
};

function fmtQty(min: number, max: number | null) {
  return max === null ? `${min}+` : `${min}-${max}`;
}

function fmtColors(min: number, max: number | null) {
  if (max === null) return `${min}+ colours`;
  if (min === max) return `${min} colour${min > 1 ? "s" : ""}`;
  return `${min}-${max} colours`;
}

export default function DTFPage() {
  return (
    <StorefrontLayout>
      <JsonLd path="/services/dtf" trail={[["Home", "/"], ["Decoration methods", "/services"], ["DTF printing"]]} />
      {/* Hero */}
      <section className="bg-brand-black text-white py-20 px-4 relative overflow-hidden min-h-[420px] flex flex-col justify-center">
        <Image
          src="https://images.unsplash.com/photo-1562157873-818bc0726f68?auto=format&fit=crop&w=1920&q=80"
          alt="Digital printing"
          fill
          className="object-cover opacity-20"
          sizes="100vw"
        />
        <div className="absolute top-0 left-0 w-full h-1 bg-brand-red z-10" />
        <div className="absolute inset-0 bg-gradient-to-b from-brand-black/60 via-transparent to-brand-black/80 z-10" />
        <div className="relative z-20 max-w-4xl mx-auto w-full">
          <p className="label-red text-brand-red mb-4">Decoration Method</p>
          <h1 className="font-display text-6xl md:text-8xl tracking-widest leading-none mb-6">
            DTF<br />Printing
          </h1>
          <p className="font-subheading text-lg md:text-xl text-white/70 max-w-2xl mb-8 tracking-wide">
            Direct-to-film transfers. Full colour, no minimums, no setup fees. The most flexible decoration method for any quantity.
          </p>
          <Link data-bm="primary"
            href="/quote?method=dtf"
            className="inline-flex items-center gap-2 px-8 py-4 bg-brand-red font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red-dark transition-colors"
          >
            Get a Quote <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </section>

      {/* Why DTF */}
      <section className="py-20 px-4">
        <div className="max-w-5xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-12">
          <div>
            <p className="label-red mb-3">Why DTF</p>
            <h2 className="font-display text-4xl tracking-widest mb-6">No Limits on Colour</h2>
            <ul className="space-y-3">
              {PROS.map((p) => (
                <li key={p} className="flex items-start gap-3 font-body text-sm text-brand-black/70">
                  <Check className="w-4 h-4 text-brand-red flex-shrink-0 mt-0.5" />
                  {p}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="label-red mb-3">Good to Know</p>
            <h2 className="font-display text-4xl tracking-widest mb-6">Process and Specs</h2>
            <ul className="space-y-3">
              {NOTES.map((n) => (
                <li key={n} className="flex items-start gap-3 font-body text-sm text-brand-black/70">
                  <span className="w-1.5 h-1.5 rounded-full bg-brand-red flex-shrink-0 mt-2" />
                  {n}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Pricing tables */}
      <section className="py-20 px-4 bg-brand-grey">
        <div className="max-w-5xl mx-auto space-y-12">

          {/* Base rate table by size */}
          <div>
            <div className="text-center mb-10">
              <p className="label-red mb-3">Transparent Pricing</p>
              <h2 className="font-display text-4xl tracking-widest">Base Rate by Size (CAD)</h2>
              <p className="font-body text-sm text-brand-black/60 mt-2">Per side per piece. Colour multipliers apply on top.</p>
            </div>
            <div role="region" aria-label="DTF prices" tabIndex={0} className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr className="bg-brand-black text-white">
                    <th className="text-left px-4 py-3 font-subheading text-xs uppercase tracking-widest">Quantity</th>
                    {SIZES.map((s) => (
                      <th key={s} className="px-4 py-3 font-subheading text-xs uppercase tracking-widest text-center">
                        {s.toUpperCase()}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {DTF_RATES_BY_SIZE.map((tier, i) => (
                    <tr key={i} className={i % 2 === 0 ? "bg-white" : "bg-brand-grey"}>
                      <td className="px-4 py-3 font-subheading text-sm font-semibold">
                        {fmtQty(tier.minQty, tier.maxQty)}
                      </td>
                      {SIZES.map((s) => (
                        <td key={s} className="px-4 py-3 font-body text-sm text-center">
                          ${tier.bySize[s].toFixed(2)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
              {SIZES.map((s) => (
                <div key={s} className="p-3 bg-white border border-brand-grey-dark">
                  <p className="font-subheading text-xs font-semibold uppercase tracking-wide text-brand-black">{s.toUpperCase()}</p>
                  <p className="font-body text-xs text-brand-black/60 mt-0.5">{SIZE_LABELS[s]}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Colour multiplier table */}
          <div>
            <h3 className="font-display text-2xl tracking-widest mb-6 text-center">Colour Count Multipliers</h3>
            <div role="region" aria-label="DTF prices" tabIndex={0} className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr className="bg-brand-black text-white">
                    <th className="text-left px-4 py-3 font-subheading text-xs uppercase tracking-widest">Colour Count</th>
                    <th className="px-4 py-3 font-subheading text-xs uppercase tracking-widest text-center">Multiplier</th>
                    <th className="px-4 py-3 font-subheading text-xs uppercase tracking-widest text-center">Example (Large qty 24+)</th>
                  </tr>
                </thead>
                <tbody>
                  {DTF_COLOR_MULTIPLIERS.map((tier, i) => {
                    const baseRate = DTF_RATES_BY_SIZE.find((r) => r.minQty === 24)?.bySize.large ?? 0;
                    return (
                      <tr key={i} className={i % 2 === 0 ? "bg-white" : "bg-brand-grey"}>
                        <td className="px-4 py-3 font-subheading text-sm font-semibold">
                          {fmtColors(tier.minColors, tier.maxColors)}
                        </td>
                        <td className="px-4 py-3 font-body text-sm text-center">
                          {tier.multiplier.toFixed(2)}x
                        </td>
                        <td className="px-4 py-3 font-body text-sm text-center">
                          ${(baseRate * tier.multiplier).toFixed(2)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="font-body text-xs text-brand-black/60 mt-3 text-center">
              Multiplier applied to the base rate per piece. Full-colour (7+ colours) = 1.5x base.
            </p>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-20 px-4 text-center">
        <h2 className="font-display text-5xl tracking-widest mb-6">Ready to Start?</h2>
        <div className="flex flex-col sm:flex-row gap-4 justify-center">
          <Link href="/catalog" className="inline-flex items-center gap-2 px-8 py-4 bg-brand-black text-white font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red transition-colors">
            Browse Products <ArrowRight className="w-4 h-4" />
          </Link>
          <Link href="/quote?method=dtf" className="inline-flex items-center gap-2 px-8 py-4 border border-brand-black font-subheading font-semibold uppercase tracking-widest text-sm hover:border-brand-red hover:text-brand-red transition-colors">
            Get a Quote
          </Link>
        </div>
      </section>
    </StorefrontLayout>
  );
}
