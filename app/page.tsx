import Link from "next/link";
import Image from "next/image";
import { StorefrontLayout } from "@/components/layout/StorefrontLayout";
import { getTenantFromHeaders } from "@/lib/tenant";
import { ArrowRight, Zap, Clock, Shield, Truck, Printer } from "lucide-react";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Zillions | Custom Merch. Printed Fast.",
  description: "Screen printing, embroidery, DTF, and DTG on 900+ blanks. Instant pricing, no minimums on select methods. Toronto-based, ship anywhere in Canada.",
  openGraph: {
    title: "Zillions | Custom Merch. Printed Fast.",
    description: "Screen printing, embroidery, DTF, and DTG on 900+ blanks. Instant pricing, no minimums on select methods.",
    images: [{ url: "/Logo.png", width: 1200, height: 630 }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Zillions | Custom Merch. Printed Fast.",
    description: "Screen printing, embroidery, DTF, and DTG on 900+ blanks.",
  },
};

// Custom SVG icons for each service method
function SqueegeeIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="18" height="4" rx="1" />
      <path d="M7 7v10a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2V7" />
      <line x1="12" y1="7" x2="12" y2="19" />
    </svg>
  );
}

function NeedleIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 21l9-9" />
      <path d="M12.5 3.5l8 8-1.5 1.5-8-8 1.5-1.5z" />
      <path d="M21 3l-9 9" />
      <path d="M9 9c-1 2-1.5 3.5-1.5 5 0 2.5 2 4.5 4.5 4.5 1.5 0 3-.5 5-1.5" />
      <circle cx="18.5" cy="5.5" r="0.5" fill="currentColor" />
    </svg>
  );
}

function FilmLayersIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polygon points="12 2 2 7 12 12 22 7 12 2" />
      <polyline points="2 12 12 17 22 12" />
      <polyline points="2 17 12 22 22 17" />
    </svg>
  );
}

const SERVICES = [
  {
    title: "Screen Printing",
    desc: "Vibrant, durable prints for large runs. Per-color pricing with setup fees that vanish at volume.",
    Icon: SqueegeeIcon,
    href: "/services/screen-printing",
  },
  {
    title: "Embroidery",
    desc: "Premium, long-lasting thread decoration. Perfect for hats, polos, and anything that needs to look expensive.",
    Icon: NeedleIcon,
    href: "/services/embroidery",
  },
  {
    title: "DTF Printing",
    desc: "No minimums, full color, any design. Direct-to-film transfers for small runs or complex artwork.",
    Icon: FilmLayersIcon,
    href: "/services/dtf",
  },
  {
    title: "DTG Printing",
    desc: "Photographic quality prints on-demand. Ideal for detailed designs on cotton garments.",
    Icon: Printer,
    href: "/services/dtg",
  },
];

const CATEGORIES = [
  { label: "T-Shirts", href: "/catalog?type=t-shirt", from: "8" },
  { label: "Hoodies", href: "/catalog?type=hoodie", from: "22" },
  { label: "Crewnecks", href: "/catalog?type=crewneck", from: "18" },
  { label: "Hats", href: "/catalog?type=hat-snapback", from: "10" },
  { label: "Tote Bags", href: "/catalog?type=tote-bag", from: "8" },
  { label: "All Products", href: "/catalog", from: null },
];

const TRUST_ITEMS = [
  { icon: <Zap className="w-5 h-5" />, label: "Rush in 7-12 Days" },
  { icon: <Clock className="w-5 h-5" />, label: "Standard 12-15 Days" },
  { icon: <Shield className="w-5 h-5" />, label: "Quality Guaranteed" },
  { icon: <Truck className="w-5 h-5" />, label: "Free Shipping at $500" },
];

export default async function HomePage() {
  const tenant = await getTenantFromHeaders();

  return (
    <StorefrontLayout>
      {/* HERO */}
      <section className="bg-brand-black text-white py-28 px-4 text-center relative overflow-hidden min-h-[520px] flex flex-col justify-center">
        {/* Background photo */}
        <Image
          src="https://images.pexels.com/photos/581339/pexels-photo-581339.jpeg?auto=compress&cs=tinysrgb&w=1920"
          alt=""
          fill
          className="object-cover opacity-35"
          priority
          sizes="100vw"
        />
        <div className="absolute top-0 left-0 w-full h-1 bg-brand-red z-10" />
        <div className="absolute inset-0 bg-gradient-to-b from-brand-black/60 via-transparent to-brand-black/80 z-10" />
        <div className="relative z-20">
          <p className="label-red text-brand-red mb-4">Waterloo&apos;s Custom Merch House</p>
          {tenant.is_zillions ? (
            <div className="flex justify-center mb-6">
              <Image src="/zillions logo white.png" alt="Zillions" width={320} height={80} className="h-20 w-auto" />
            </div>
          ) : (
            <h1 className="font-display text-7xl md:text-9xl tracking-widest leading-none mb-6">
              {tenant.name}
            </h1>
          )}
          <p className="font-subheading text-xl md:text-2xl text-white/70 max-w-xl mx-auto mb-10 tracking-wide">
            Screen printing, embroidery, DTF &amp; DTG on 900+ products.
            <br />
            Your logo on anything. Live price. Instant order.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link
              href="/catalog"
              className="inline-flex items-center gap-2 px-8 py-4 bg-brand-red font-subheading font-semibold uppercase tracking-widests text-sm hover:bg-brand-red-dark transition-colors"
            >
              Start Your Order <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/quote"
              className="inline-flex items-center gap-2 px-8 py-4 border border-white/30 font-subheading font-semibold uppercase tracking-widest text-sm hover:border-brand-red hover:text-brand-red transition-colors"
            >
              Get a Quote
            </Link>
          </div>
        </div>
      </section>

      {/* TRUST BAR */}
      <section className="bg-brand-grey border-b border-brand-grey-dark">
        <div className="max-w-7xl mx-auto px-4 py-5">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {TRUST_ITEMS.map((item) => (
              <div
                key={item.label}
                className="flex items-center justify-center gap-2.5 text-brand-black/70"
              >
                <span className="text-brand-red">{item.icon}</span>
                <span className="font-subheading text-sm font-semibold uppercase tracking-wide">
                  {item.label}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* SERVICES */}
      <section id="services" className="py-24 px-4 max-w-7xl mx-auto">
        <div className="text-center mb-14">
          <p className="label-red mb-3">Decoration Methods</p>
          <h2 className="font-display text-5xl md:text-6xl tracking-widest">
            What We Do
          </h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {SERVICES.map((s) => (
            <Link
              key={s.title}
              href={s.href}
              className="group border border-brand-grey-dark p-8 hover:border-brand-red hover:shadow-md transition-all"
            >
              <div className="mb-4 text-brand-red group-hover:scale-110 transition-transform w-fit">
                <s.Icon className="w-9 h-9" />
              </div>
              <h3 className="font-subheading text-lg font-semibold uppercase tracking-wide mb-3 group-hover:text-brand-red transition-colors">
                {s.title}
              </h3>
              <p className="font-body text-sm text-brand-black/60 leading-relaxed">
                {s.desc}
              </p>
            </Link>
          ))}
        </div>
      </section>

      {/* CATEGORIES */}
      <section className="py-24 px-4 bg-brand-grey">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-14">
            <p className="label-red mb-3">900+ Products</p>
            <h2 className="font-display text-5xl md:text-6xl tracking-widest">
              Shop by Category
            </h2>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
            {CATEGORIES.map((cat) => (
              <Link
                key={cat.href}
                href={cat.href}
                className="group flex flex-col items-center justify-center bg-white p-8 border border-brand-grey-dark hover:border-brand-red hover:shadow-md transition-all text-center"
              >
                <span className="font-subheading font-semibold uppercase tracking-wide text-sm group-hover:text-brand-red transition-colors">
                  {cat.label}
                </span>
                {cat.from && (
                  <span className="mt-1 font-body text-xs text-brand-black/40">
                    from ${cat.from}
                  </span>
                )}
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section className="py-24 px-4 relative overflow-hidden">
        <Image
          src="https://images.unsplash.com/photo-1523381210434-271e8be1f52b?auto=format&fit=crop&w=1920&q=80"
          alt=""
          fill
          className="object-cover opacity-20"
          sizes="100vw"
        />
        <div className="max-w-7xl mx-auto relative z-10">
        <div className="text-center mb-14">
          <p className="label-red mb-3">Dead Simple</p>
          <h2 className="font-display text-5xl md:text-6xl tracking-widest">
            How It Works
          </h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          {[
            { step: "01", title: "Pick a Product", desc: "Browse 900+ blanks. Filter by type, color, and brand." },
            { step: "02", title: "Upload Your Logo", desc: "Drop your file directly onto the product canvas. Drag, resize, and position it exactly where you want it." },
            { step: "03", title: "Set Your Specs", desc: "Choose your print method, locations, color count, quantity, and speed. Price updates live." },
            { step: "04", title: "Check Out", desc: "Pay securely. You get an order confirmation with your full spec and mockup." },
          ].map((step) => (
            <div key={step.step} className="flex flex-col">
              <span className="font-display text-6xl text-brand-red/20 leading-none">
                {step.step}
              </span>
              <h3 className="font-subheading text-base font-semibold uppercase tracking-wide mt-2 mb-3">
                {step.title}
              </h3>
              <p className="font-body text-sm text-brand-black/60 leading-relaxed">
                {step.desc}
              </p>
            </div>
          ))}
        </div>
        </div>
      </section>

      {/* ABOUT / HISTORY (Zillions only) */}
      {tenant.is_zillions && (
        <section className="py-24 px-4 bg-brand-grey">
          <div className="max-w-4xl mx-auto">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-12 items-center">
              <div>
                <p className="label-red mb-3">Our Story</p>
                <h2 className="font-display text-5xl tracking-widest mb-6">
                  Built in Toronto Since 2017
                </h2>
                <p className="font-body text-brand-black/70 leading-relaxed mb-4">
                  Zillions started in 2017 with a simple idea: make custom merch less of a headache. No back-and-forth quotes that take a week. No minimums that price out small teams. No mystery markups.
                </p>
                <p className="font-body text-brand-black/70 leading-relaxed mb-4">
                  We handle screen printing, embroidery, DTF, and DTG in-house out of our Waterloo, ON facility. Seven years later, we&apos;ve decorated hundreds of thousands of pieces for startups, sports teams, restaurants, events, and everything in between.
                </p>
                <p className="font-body text-brand-black/70 leading-relaxed">
                  The platform you&apos;re using right now is how we run it all. Upload your logo, build your order, get an instant price. No salesperson required.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-4">
                {[
                  { value: "2017", label: "Year Founded" },
                  { value: "900+", label: "Products" },
                  { value: "4", label: "Print Methods" },
                  { value: "Waterloo", label: "Based In" },
                ].map((stat) => (
                  <div key={stat.label} className="bg-white border border-brand-grey-dark p-6 text-center">
                    <p className="font-display text-4xl tracking-widest text-brand-red">{stat.value}</p>
                    <p className="font-subheading text-xs uppercase tracking-widest text-brand-black/50 mt-2">{stat.label}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* FOR PRINT SHOPS (Zillions only) */}
      {tenant.is_zillions && (
        <section className="py-20 px-4 bg-brand-black text-white">
          <div className="max-w-4xl mx-auto text-center">
            <p className="label-red text-brand-red mb-4">Attention Print Shops</p>
            <h2 className="font-display text-5xl md:text-6xl tracking-widest mb-6">
              Run Your Business on Our Platform
            </h2>
            <p className="font-body text-white/70 max-w-xl mx-auto mb-10 leading-relaxed">
              Get a fully branded storefront, your own pricing, and access to overflow orders from Zillions.
              Free to start. White-label for $150/month.
            </p>
            <Link
              href="/for-print-shops"
              className="inline-flex items-center gap-2 px-8 py-4 border border-brand-red text-brand-red font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red hover:text-white transition-colors"
            >
              Learn More <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </section>
      )}

      {/* CTA */}
      <section className="py-24 px-4 text-center border-t border-brand-grey-dark bg-brand-black text-white relative overflow-hidden">
        <Image
          src="https://images.unsplash.com/photo-1489987707025-afc232f7ea0f?auto=format&fit=crop&w=1920&q=80"
          alt=""
          fill
          className="object-cover opacity-20"
          sizes="100vw"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-brand-black/60 via-transparent to-brand-black/80 z-10" />
        <div className="relative z-20">
          <h2 className="font-display text-5xl md:text-7xl tracking-widest mb-6">
            Ready to Order?
          </h2>
          <p className="font-body text-white/60 mb-10 max-w-md mx-auto">
            Start building your order now. Live pricing. Mockup before you pay.
          </p>
          <Link
            href="/catalog"
            className="inline-flex items-center gap-2 px-10 py-5 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red-dark transition-colors"
          >
            Browse Products <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </section>
    </StorefrontLayout>
  );
}
