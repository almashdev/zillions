import Link from "next/link";
import Image from "next/image";
import { StorefrontLayout } from "@/components/layout/StorefrontLayout";
import { ArrowRight, Check } from "lucide-react";

export const metadata = {
  title: "DTG Printing | Zillions",
  description: "Direct-to-garment (DTG) printing. Photographic quality, full colour, printed directly onto cotton. Perfect for detailed artwork.",
};

const TIERS = [
  { qty: "1-23", light: "$20.00", dark: "$23.00" },
  { qty: "24-49", light: "$16.00", dark: "$19.00" },
  { qty: "50-99", light: "$13.00", dark: "$16.00" },
  { qty: "100-249", light: "$11.00", dark: "$14.00" },
  { qty: "250-499", light: "$9.00", dark: "$12.00" },
  { qty: "500+", light: "$7.00", dark: "$10.00" },
];

const PROS = [
  "Photographic quality and detail",
  "Unlimited colours in a single print",
  "No setup fees",
  "Ideal for detailed artwork and photography",
  "On-demand production - no waste",
];

const NOTES = [
  "Printed directly onto the garment",
  "Works best on 100% ring-spun cotton",
  "Pre-treatment applied for vibrant results",
  "No minimum order quantity",
  "Price is per side, per piece",
];

export default function DTGPage() {
  return (
    <StorefrontLayout>
      {/* Hero */}
      <section className="bg-brand-black text-white py-20 px-4 relative overflow-hidden min-h-[420px] flex flex-col justify-center">
        <Image
          src="https://images.unsplash.com/photo-1581655353564-df123a1eb820?auto=format&fit=crop&w=1920&q=80"
          alt="Garment printing"
          fill
          className="object-cover opacity-20"
          sizes="100vw"
        />
        <div className="absolute top-0 left-0 w-full h-1 bg-brand-red z-10" />
        <div className="absolute inset-0 bg-gradient-to-b from-brand-black/60 via-transparent to-brand-black/80 z-10" />
        <div className="relative z-20 max-w-4xl mx-auto w-full">
          <p className="label-red text-brand-red mb-4">Decoration Method</p>
          <h1 className="font-display text-6xl md:text-8xl tracking-widest leading-none mb-6">
            DTG<br />Printing
          </h1>
          <p className="font-subheading text-lg md:text-xl text-white/70 max-w-2xl mb-8 tracking-wide">
            Direct-to-garment. Ink printed straight into the fabric fibres. Best for detailed artwork, photography, and designs that need photographic fidelity.
          </p>
          <Link
            href="/quote?method=dtg"
            className="inline-flex items-center gap-2 px-8 py-4 bg-brand-red font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red-dark transition-colors"
          >
            Get a Quote <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </section>

      {/* Why DTG */}
      <section className="py-20 px-4">
        <div className="max-w-5xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-12">
          <div>
            <p className="label-red mb-3">Why DTG</p>
            <h2 className="font-display text-4xl tracking-widest mb-6">Photo-Quality Detail</h2>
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

      {/* Pricing table */}
      <section className="py-20 px-4 bg-brand-grey">
        <div className="max-w-3xl mx-auto">
          <div className="text-center mb-10">
            <p className="label-red mb-3">Transparent Pricing</p>
            <h2 className="font-display text-4xl tracking-widest">Per-Side Rate (CAD)</h2>
            <p className="font-body text-sm text-brand-black/50 mt-2">No setup fee. Price is per side per piece.</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr className="bg-brand-black text-white">
                  <th className="text-left px-4 py-3 font-subheading text-xs uppercase tracking-widest">Quantity</th>
                  <th className="px-4 py-3 font-subheading text-xs uppercase tracking-widest">Light Garments</th>
                  <th className="px-4 py-3 font-subheading text-xs uppercase tracking-widest">Dark / Coloured</th>
                </tr>
              </thead>
              <tbody>
                {TIERS.map((row, i) => (
                  <tr key={row.qty} className={i % 2 === 0 ? "bg-white" : "bg-brand-grey"}>
                    <td className="px-4 py-3 font-subheading text-sm font-semibold">{row.qty}</td>
                    <td className="px-4 py-3 font-body text-sm text-center">{row.light}</td>
                    <td className="px-4 py-3 font-body text-sm text-center">{row.dark}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="font-body text-xs text-brand-black/50 mt-3 text-center">Dark/coloured garments require pre-treatment. Price is per side, per piece.</p>
        </div>
      </section>

      {/* CTA */}
      <section className="py-20 px-4 text-center">
        <h2 className="font-display text-5xl tracking-widest mb-6">Ready to Start?</h2>
        <div className="flex flex-col sm:flex-row gap-4 justify-center">
          <Link href="/catalog" className="inline-flex items-center gap-2 px-8 py-4 bg-brand-black text-white font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red transition-colors">
            Browse Products <ArrowRight className="w-4 h-4" />
          </Link>
          <Link href="/quote?method=dtg" className="inline-flex items-center gap-2 px-8 py-4 border border-brand-black font-subheading font-semibold uppercase tracking-widest text-sm hover:border-brand-red hover:text-brand-red transition-colors">
            Get a Quote
          </Link>
        </div>
      </section>
    </StorefrontLayout>
  );
}
