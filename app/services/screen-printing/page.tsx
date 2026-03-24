import Link from "next/link";
import Image from "next/image";
import { StorefrontLayout } from "@/components/layout/StorefrontLayout";
import { ArrowRight, Check } from "lucide-react";

export const metadata = {
  title: "Screen Printing | Zillions",
  description: "High-quality screen printing on t-shirts, hoodies, and more. Vibrant, durable prints for bulk orders. Instant pricing.",
};

const TIERS = [
  { qty: "1-23", colors1: "$7.80", colors2: "$9.80", colors3: "$11.80", colors4: "$13.80" },
  { qty: "24-49", colors1: "$7.00", colors2: "$8.00", colors3: "$9.00", colors4: "$10.00" },
  { qty: "50-99", colors1: "$6.00", colors2: "$7.00", colors3: "$8.00", colors4: "$9.00" },
  { qty: "100-249", colors1: "$5.00", colors2: "$6.00", colors3: "$7.00", colors4: "$8.00" },
  { qty: "250-499", colors1: "$4.00", colors2: "$5.00", colors3: "$6.00", colors4: "$7.00" },
  { qty: "500+", colors1: "$3.00", colors2: "$3.60", colors3: "$4.20", colors4: "$4.80" },
];

const PROS = [
  "Best price per piece at volume (50+ units)",
  "Vibrant, opaque colours on any fabric",
  "Lasts hundreds of washes without fading",
  "Up to 6 spot colours per location",
  "Ideal for team uniforms, merch drops, events",
];

const NOTES = [
  "Setup fee: $100/colour/location (one-time)",
  "Minimum recommended: 24 pieces",
  "Works best on 100% cotton or 50/50 blends",
  "Up to 6 ink colours per location",
  "Pantone colour matching available",
];

export default function ScreenPrintingPage() {
  return (
    <StorefrontLayout>
      {/* Hero */}
      <section className="bg-brand-black text-white py-20 px-4 relative overflow-hidden min-h-[420px] flex flex-col justify-center">
        <Image
          src="https://images.unsplash.com/photo-1489987707025-afc232f7ea0f?auto=format&fit=crop&w=1920&q=80"
          alt="Screen printing press"
          fill
          className="object-cover opacity-20"
          sizes="100vw"
        />
        <div className="absolute top-0 left-0 w-full h-1 bg-brand-red z-10" />
        <div className="absolute inset-0 bg-gradient-to-b from-brand-black/60 via-transparent to-brand-black/80 z-10" />
        <div className="relative z-20 max-w-4xl mx-auto w-full">
          <p className="label-red text-brand-red mb-4">Decoration Method</p>
          <h1 className="font-display text-6xl md:text-8xl tracking-widest leading-none mb-6">
            Screen<br />Printing
          </h1>
          <p className="font-subheading text-lg md:text-xl text-white/70 max-w-2xl mb-8 tracking-wide">
            The gold standard for bulk custom apparel. Sharp edges, opaque colours, and a feel that lasts as long as the garment itself.
          </p>
          <Link
            href="/quote?method=screen_print"
            className="inline-flex items-center gap-2 px-8 py-4 bg-brand-red font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red-dark transition-colors"
          >
            Get a Quote <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </section>

      {/* Why screen print */}
      <section className="py-20 px-4">
        <div className="max-w-5xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-12">
          <div>
            <p className="label-red mb-3">Why Screen Printing</p>
            <h2 className="font-display text-4xl tracking-widest mb-6">Best for Bulk Orders</h2>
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
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-10">
            <p className="label-red mb-3">Transparent Pricing</p>
            <h2 className="font-display text-4xl tracking-widest">Per-Piece Rate (CAD)</h2>
            <p className="font-body text-sm text-brand-black/50 mt-2">Per location. Setup fee of $100/colour/location added once.</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr className="bg-brand-black text-white">
                  <th className="text-left px-4 py-3 font-subheading text-xs uppercase tracking-widest">Quantity</th>
                  <th className="px-4 py-3 font-subheading text-xs uppercase tracking-widest">1 Colour</th>
                  <th className="px-4 py-3 font-subheading text-xs uppercase tracking-widest">2 Colours</th>
                  <th className="px-4 py-3 font-subheading text-xs uppercase tracking-widest">3 Colours</th>
                  <th className="px-4 py-3 font-subheading text-xs uppercase tracking-widest">4 Colours</th>
                </tr>
              </thead>
              <tbody>
                {TIERS.map((row, i) => (
                  <tr key={row.qty} className={i % 2 === 0 ? "bg-white" : "bg-brand-grey"}>
                    <td className="px-4 py-3 font-subheading text-sm font-semibold">{row.qty}</td>
                    <td className="px-4 py-3 font-body text-sm text-center">{row.colors1}</td>
                    <td className="px-4 py-3 font-body text-sm text-center">{row.colors2}</td>
                    <td className="px-4 py-3 font-body text-sm text-center">{row.colors3}</td>
                    <td className="px-4 py-3 font-body text-sm text-center">{row.colors4}</td>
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
          <Link href="/quote?method=screen_print" className="inline-flex items-center gap-2 px-8 py-4 border border-brand-black font-subheading font-semibold uppercase tracking-widest text-sm hover:border-brand-red hover:text-brand-red transition-colors">
            Get a Quote
          </Link>
        </div>
      </section>
    </StorefrontLayout>
  );
}
