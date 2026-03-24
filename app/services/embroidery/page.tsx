import Link from "next/link";
import Image from "next/image";
import { StorefrontLayout } from "@/components/layout/StorefrontLayout";
import { ArrowRight, Check } from "lucide-react";

export const metadata = {
  title: "Embroidery | Zillions",
  description: "Custom embroidery on hats, polos, jackets, and more. Premium thread decoration with fast turnaround. Instant pricing.",
};

const TIERS = [
  { qty: "1-98", s5k: "$18.00", s7k: "$22.00", s10k: "$28.00", s15k: "$36.00" },
  { qty: "99-499", s5k: "$16.00", s7k: "$20.00", s10k: "$26.00", s15k: "$32.00" },
  { qty: "500+", s5k: "$14.00", s7k: "$18.00", s10k: "$24.00", s15k: "$28.00" },
];

const PROS = [
  "Unmatched premium look and feel",
  "Lasts the lifetime of the garment",
  "Perfect for hats, polos, jackets, and bags",
  "3D puff embroidery available",
  "Works on virtually any fabric weight",
];

const NOTES = [
  "Digitizing fee: $180 up to 8,000 stitches",
  "Above 8k stitches: +$14 per 1,000 additional",
  "Digitizing is a one-time fee per design",
  "Small logo: ~5,000 stitches typical",
  "Left chest print: ~8,000-10,000 stitches",
  "Full chest/back: 12,000-20,000 stitches",
  "More thread colors add a per-piece surcharge",
];

export default function EmbroideryPage() {
  return (
    <StorefrontLayout>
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
          <Link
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
        <div className="max-w-4xl mx-auto">
          <div className="text-center mb-10">
            <p className="label-red mb-3">Transparent Pricing</p>
            <h2 className="font-display text-4xl tracking-widest">Per-Piece Rate (CAD)</h2>
            <p className="font-body text-sm text-brand-black/50 mt-2">Per location. One-time digitizing fee applies.</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr className="bg-brand-black text-white">
                  <th className="text-left px-4 py-3 font-subheading text-xs uppercase tracking-widest">Quantity</th>
                  <th className="px-4 py-3 font-subheading text-xs uppercase tracking-widest">5k Stitches</th>
                  <th className="px-4 py-3 font-subheading text-xs uppercase tracking-widest">7k Stitches</th>
                  <th className="px-4 py-3 font-subheading text-xs uppercase tracking-widest">10k Stitches</th>
                  <th className="px-4 py-3 font-subheading text-xs uppercase tracking-widest">15k Stitches</th>
                </tr>
              </thead>
              <tbody>
                {TIERS.map((row, i) => (
                  <tr key={row.qty} className={i % 2 === 0 ? "bg-white" : "bg-brand-grey"}>
                    <td className="px-4 py-3 font-subheading text-sm font-semibold">{row.qty}</td>
                    <td className="px-4 py-3 font-body text-sm text-center">{row.s5k}</td>
                    <td className="px-4 py-3 font-body text-sm text-center">{row.s7k}</td>
                    <td className="px-4 py-3 font-body text-sm text-center">{row.s10k}</td>
                    <td className="px-4 py-3 font-body text-sm text-center">{row.s15k}</td>
                  </tr>
                ))}
              </tbody>
            </table>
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
