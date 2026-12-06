import Link from "next/link";
import { JsonLd } from "@/features/seo/JsonLd";
import { staticMeta } from "@/lib/pages";
import Image from "next/image";
import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { ArrowRight, Check } from "lucide-react";
import {
  EMBROIDERY_RATES,
  EMBROIDERY_RATE_PER_1K_ABOVE_10K,
  EMBROIDERY_DIGITIZING_BASE,
  EMBROIDERY_DIGITIZING_PER_1K_ABOVE_8K,
  EMBROIDERY_THREAD_COLOR_SURCHARGE,
} from "@/lib/pricing/matrices";

export const metadata = staticMeta("/services/embroidery");

const STITCH_COUNTS = [5000, 6000, 7000, 8000, 9000, 10000] as const;

const PROS = [
  "Unmatched premium look and feel",
  "Lasts the lifetime of the garment",
  "Perfect for hats, polos, jackets, and bags",
  "3D puff embroidery available",
  "Works on virtually any fabric weight",
];

const NOTES = [
  `Digitizing fee: $${EMBROIDERY_DIGITIZING_BASE.toFixed(0)} up to 8,000 stitches`,
  `Above 8k stitches: +$${EMBROIDERY_DIGITIZING_PER_1K_ABOVE_8K.toFixed(0)} per 1,000 additional`,
  "Digitizing is a one-time fee per design",
  "Small logo: ~5,000 stitches typical",
  "Left chest print: ~8,000-10,000 stitches",
  "Full chest/back: 12,000-20,000 stitches",
  "More thread colours add a per-piece surcharge",
];

function fmtQty(min: number, max: number | null) {
  return max === null ? `${min}+` : `${min}-${max}`;
}

function fmtStitch(n: number) {
  return `${(n / 1000).toFixed(0)}k`;
}

export default function EmbroideryPage() {
  return (
    <StorefrontLayout>
      <JsonLd path="/services/embroidery" trail={[["Home", "/"], ["Decoration methods", "/services"], ["Embroidery"]]} />
      {/* Hero */}
      <section className="bg-brand-black text-white py-20 px-4 relative overflow-hidden min-h-[420px] flex flex-col justify-center">
        <Image
          src="https://images.unsplash.com/photo-1620799140408-edc6dcb6d633?auto=format&fit=crop&w=1920&q=80"
          alt="Embroidery on fabric"
          fill
          className="object-cover opacity-20"
          sizes="100vw"
        />
        <div className="absolute top-0 left-0 w-full h-1 bg-brand-red z-10" />
        <div className="absolute inset-0 bg-gradient-to-b from-brand-black/60 via-transparent to-brand-black/80 z-10" />
        <div className="relative z-20 max-w-4xl mx-auto w-full">
          <p className="label-red text-brand-red mb-4">Decoration Method</p>
          <h1 className="font-display text-6xl md:text-8xl tracking-widest leading-none mb-6">
            Embroidery
          </h1>
          <p className="font-subheading text-lg md:text-xl text-white/70 max-w-2xl mb-8 tracking-wide">
            Thread-sewn decoration that outlasts print. The go-to for hats, polos, and anything that needs to look serious.
          </p>
          <Link data-bm="primary"
            href="/quote?method=embroidery"
            className="inline-flex items-center gap-2 px-8 py-4 bg-brand-red font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red-dark transition-colors"
          >
            Get a Quote <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </section>

      {/* Why embroidery */}
      <section className="py-20 px-4">
        <div className="max-w-5xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-12">
          <div>
            <p className="label-red mb-3">Why Embroidery</p>
            <h2 className="font-display text-4xl tracking-widest mb-6">Built to Last</h2>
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
            <h2 className="font-display text-4xl tracking-widest mb-6">Setup and Specs</h2>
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

      {/* Pricing table */}
      <section className="py-20 px-4 bg-brand-grey">
        <div className="max-w-5xl mx-auto space-y-12">
          {/* Per-piece rate table */}
          <div>
            <div className="text-center mb-10">
              <p className="label-red mb-3">Transparent Pricing</p>
              <h2 className="font-display text-4xl tracking-widest">Per-Piece Rate (CAD)</h2>
              <p className="font-body text-sm text-brand-black/60 mt-2">Per location. One-time digitizing fee applies.</p>
            </div>
            <div role="region" aria-label="Embroidery prices" tabIndex={0} className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr className="bg-brand-black text-white">
                    <th className="text-left px-4 py-3 font-subheading text-xs uppercase tracking-widest">Quantity</th>
                    {STITCH_COUNTS.map((s) => (
                      <th key={s} className="px-4 py-3 font-subheading text-xs uppercase tracking-widest text-center">
                        {fmtStitch(s)} stitches
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {EMBROIDERY_RATES.map((tier, i) => (
                    <tr key={i} className={i % 2 === 0 ? "bg-white" : "bg-brand-grey"}>
                      <td className="px-4 py-3 font-subheading text-sm font-semibold">
                        {fmtQty(tier.minQty, tier.maxQty)}
                      </td>
                      {STITCH_COUNTS.map((s) => (
                        <td key={s} className="px-4 py-3 font-body text-sm text-center">
                          ${(tier.byStitches[s] ?? 0).toFixed(2)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="font-body text-xs text-brand-black/60 mt-3 text-center">
              Above 10,000 stitches: +${EMBROIDERY_RATE_PER_1K_ABOVE_10K.toFixed(2)} per additional 1,000 stitches per piece.
            </p>
          </div>

          {/* Digitizing fee table */}
          <div>
            <h3 className="font-display text-2xl tracking-widest mb-6 text-center">Digitizing Fee (One-Time)</h3>
            <div role="region" aria-label="Embroidery prices" tabIndex={0} className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr className="bg-brand-black text-white">
                    <th className="text-left px-4 py-3 font-subheading text-xs uppercase tracking-widest">Stitch Count</th>
                    <th className="px-4 py-3 font-subheading text-xs uppercase tracking-widest text-center">Digitizing Fee</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="bg-white">
                    <td className="px-4 py-3 font-subheading text-sm font-semibold">Up to 8,000 stitches</td>
                    <td className="px-4 py-3 font-body text-sm text-center">${EMBROIDERY_DIGITIZING_BASE.toFixed(2)}</td>
                  </tr>
                  <tr className="bg-brand-grey">
                    <td className="px-4 py-3 font-subheading text-sm font-semibold">9,000 stitches</td>
                    <td className="px-4 py-3 font-body text-sm text-center">${(EMBROIDERY_DIGITIZING_BASE + EMBROIDERY_DIGITIZING_PER_1K_ABOVE_8K).toFixed(2)}</td>
                  </tr>
                  <tr className="bg-white">
                    <td className="px-4 py-3 font-subheading text-sm font-semibold">10,000 stitches</td>
                    <td className="px-4 py-3 font-body text-sm text-center">${(EMBROIDERY_DIGITIZING_BASE + EMBROIDERY_DIGITIZING_PER_1K_ABOVE_8K * 2).toFixed(2)}</td>
                  </tr>
                  <tr className="bg-brand-grey">
                    <td className="px-4 py-3 font-subheading text-sm font-semibold">12,000 stitches</td>
                    <td className="px-4 py-3 font-body text-sm text-center">${(EMBROIDERY_DIGITIZING_BASE + EMBROIDERY_DIGITIZING_PER_1K_ABOVE_8K * 4).toFixed(2)}</td>
                  </tr>
                  <tr className="bg-white">
                    <td className="px-4 py-3 font-subheading text-sm font-semibold">15,000 stitches</td>
                    <td className="px-4 py-3 font-body text-sm text-center">${(EMBROIDERY_DIGITIZING_BASE + EMBROIDERY_DIGITIZING_PER_1K_ABOVE_8K * 7).toFixed(2)}</td>
                  </tr>
                  <tr className="bg-brand-grey">
                    <td className="px-4 py-3 font-subheading text-sm font-semibold">20,000 stitches</td>
                    <td className="px-4 py-3 font-body text-sm text-center">${(EMBROIDERY_DIGITIZING_BASE + EMBROIDERY_DIGITIZING_PER_1K_ABOVE_8K * 12).toFixed(2)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="font-body text-xs text-brand-black/60 mt-3 text-center">
              Digitizing is a one-time fee. Re-use the same design on future orders at no extra charge.
            </p>
          </div>

          {/* Thread colour surcharge table */}
          <div>
            <h3 className="font-display text-2xl tracking-widest mb-6 text-center">Thread Colour Surcharge</h3>
            <div role="region" aria-label="Embroidery prices" tabIndex={0} className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr className="bg-brand-black text-white">
                    <th className="text-left px-4 py-3 font-subheading text-xs uppercase tracking-widest">Thread Colours</th>
                    <th className="px-4 py-3 font-subheading text-xs uppercase tracking-widest text-center">Surcharge Per Piece / Location</th>
                  </tr>
                </thead>
                <tbody>
                  {EMBROIDERY_THREAD_COLOR_SURCHARGE.map((tier, i) => (
                    <tr key={i} className={i % 2 === 0 ? "bg-white" : "bg-brand-grey"}>
                      <td className="px-4 py-3 font-subheading text-sm font-semibold">
                        {tier.maxColors === null ? `${tier.minColors}+` : `${tier.minColors}-${tier.maxColors}`} colours
                      </td>
                      <td className="px-4 py-3 font-body text-sm text-center">
                        {tier.surchargePerPiecePerLocation === 0 ? "No surcharge" : `+$${tier.surchargePerPiecePerLocation.toFixed(2)}`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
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
          <Link href="/quote?method=embroidery" className="inline-flex items-center gap-2 px-8 py-4 border border-brand-black font-subheading font-semibold uppercase tracking-widest text-sm hover:border-brand-red hover:text-brand-red transition-colors">
            Get a Quote
          </Link>
        </div>
      </section>
    </StorefrontLayout>
  );
}
