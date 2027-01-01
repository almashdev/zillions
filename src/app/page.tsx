import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArrowRight, BadgeCheck, Printer, RotateCcw, Truck, Zap } from "lucide-react";
import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { BundleCard } from "@/features/home/BundleCard";
import { LivePrice } from "@/features/home/LivePrice";
import { PrintedGarment } from "@/features/garment/PrintedGarment";
import { CurrencyPrice } from "@/features/ui/CurrencyPrice";
import { bundleList } from "@/lib/bundles";
import { inkOn } from "@/lib/editor/sides";
import { staticMeta } from "@/lib/pages";
import { getExpectedDeliveryRange } from "@/lib/pricing/engine";
import { fromPriceCents } from "@/lib/pricing/line";
import { FREE_SHIPPING_THRESHOLD } from "@/lib/pricing/matrices";
import { PRODUCT_TYPES } from "@/lib/site-seo";
import { call } from "@/server/db";
import { homeProducts, siteData } from "@/server/settings";
import { forStore } from "@/server/store-meta";
import { currentTenant } from "@/server/tenant";

export function generateMetadata(): Promise<Metadata> { return forStore(staticMeta("/"), ""); }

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

const METHODS = [
  { title: "Screen printing", method: "screen_print", slug: "screen-printing", Icon: SqueegeeIcon, desc: "Bold colour that lasts. One setup fee for each ink colour, so the price of a piece drops fast as the order grows." },
  { title: "Embroidery", method: "embroidery", slug: "embroidery", Icon: NeedleIcon, desc: "Your logo stitched in thread. Made for hats, polos, jackets and anything that should look sharp for years." },
  { title: "DTF printing", method: "dtf", slug: "dtf", Icon: FilmLayersIcon, desc: "Full colour on almost any fabric, with no setup fee. Right for small runs and busy artwork." },
  { title: "DTG printing", method: "dtg", slug: "dtg", Icon: Printer, desc: "Photo detail printed straight into cotton, with no setup fee. Soft to the touch, even for one piece." },
];
// the colour each kind of product is shown in on this page, when the product comes in it
const SHOWN: Record<string, RegExp> = { "t-shirt": /^white$/i, hoodie: /green/i, crewneck: /cardinal|red/i, "hat-snapback": /navy/i, "tote-bag": /natural|navy/i, "long-sleeve": /navy/i, "hat-dad": /washed navy/i, "hat-fitted": /^black$/i };
interface Review { rating: number; comment: string | null; name: string; date: string }

const Head = ({ kicker, title, children }: { kicker: string; title: string; children?: React.ReactNode }) => (
  <div className="max-w-3xl mb-10">
    <p className="label-red mb-2">{kicker}</p>
    <h2 className="font-display text-4xl sm:text-5xl md:text-6xl tracking-wide leading-none">{title}</h2>
    {children ? <p className="font-body text-lg text-brand-black/75 mt-4">{children}</p> : null}
  </div>
);
const BIG = "inline-flex min-h-14 items-center justify-center gap-2 px-8 font-subheading font-semibold uppercase tracking-widest text-base transition-colors";

export default async function HomePage() {
  const tenant = await currentTenant();
  if (!tenant) notFound();
  const [data, products, reviews] = await Promise.all([siteData().catch(() => null), homeProducts().catch(() => []),
    tenant.is_platform ? call<Review[]>("reviews_published", 12).catch(() => []) : Promise.resolve([])]);
  const own = tenant.is_platform;
  const rush = getExpectedDeliveryRange("rush"), standard = getExpectedDeliveryRange("standard");
  const said = reviews.filter((r) => r.comment).slice(0, 3);
  const facts = [
    { Icon: BadgeCheck, title: "You approve a proof first", text: "Nothing is printed until you say yes." },
    { Icon: Zap, title: `Rush in ${rush[0]} to ${rush[1]} business days`, text: `Standard takes ${standard[0]} to ${standard[1]}.` },
    { Icon: Truck, title: "Free shipping in Canada", text: `On orders of $${FREE_SHIPPING_THRESHOLD.toLocaleString("en-CA")} or more.` },
    { Icon: RotateCcw, title: "Wrong? We print it again", text: "Send a photo within 14 days of delivery." },
  ];
  const kinds = products.map((p) => {
    const colour = p.colours.find((c) => SHOWN[p.type]?.test(c.color)) ?? p.colours[0]!;
    return { ...p, colour, label: PRODUCT_TYPES.find((t) => t.type === p.type)?.plural ?? "promo products",
      from: fromPriceCents({ product_type: p.type, available_methods: p.methods, variants: [] }, tenant.markup_pct) / 100 };
  });

  return (
    <StorefrontLayout>
      <section className="bg-brand-black text-white border-t-4 border-brand-red overflow-hidden px-4 sm:px-6 lg:px-8 pt-8 pb-12 lg:py-16">
        <div className="max-w-7xl mx-auto">
          <LivePrice products={products}>
            <p className="label-red !text-brand-red-on-dark mb-3">{own ? "Custom merch, made to order in Ontario" : tenant.tagline || "Custom merch, made to order"}</p>
            <h1 className="font-display text-5xl sm:text-6xl xl:text-7xl tracking-wide leading-[0.95] text-balance break-words">{own ? <><span className="block">Your logo on it.</span> <span className="block">The price before you ask.</span></> : tenant.name}</h1>
            <p className="font-body text-lg text-white/80 mt-4 max-w-xl">Pick a product and a quantity, and see what you pay. {own ? "From one piece to thousands." : ""}</p>
          </LivePrice>
        </div>
      </section>

      <section aria-label="What you can count on" className="bg-brand-grey border-b border-brand-grey-dark px-4 sm:px-6 lg:px-8">
        <ul className="max-w-7xl mx-auto grid sm:grid-cols-2 lg:grid-cols-4 gap-x-8 gap-y-5 py-8">
          {facts.map((f) => <li key={f.title} className="flex gap-3"><f.Icon className="w-6 h-6 mt-0.5 shrink-0 text-brand-red" aria-hidden="true" /><div><p className="font-subheading text-lg font-semibold leading-tight">{f.title}</p><p className="font-body text-sm text-brand-black/75 mt-0.5">{f.text}</p></div></li>)}
        </ul>
      </section>

      <section className="px-4 sm:px-6 lg:px-8 py-16 lg:py-24">
        <div className="max-w-7xl mx-auto">
          <Head kicker="How it works" title="From logo to doorstep">Four steps, and a person checks your artwork before it is made.</Head>
          <ol className="grid sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-6 sm:gap-y-10">
            {[
              { title: "Pick a product", text: "Shirts, hoodies, hats and bags. Choose the colour and the sizes.", art: <PrintedGarment type="hoodie" colour="#2D5A27" blank /> },
              { title: "Add your design", text: "Upload your logo or write your words. Place it on the front, the back or a sleeve.", art: <PrintedGarment type="hoodie" colour="#2D5A27" /> },
              { title: "Approve the proof", text: "Pay online, then we send you a picture of the finished piece. Ask for changes until it is right.", art: <><PrintedGarment type="hoodie" colour="#2D5A27" /><span className="absolute right-2 bottom-2 sm:right-3 sm:bottom-3 grid place-items-center w-9 h-9 sm:w-14 sm:h-14 rounded-full bg-brand-red text-white"><BadgeCheck className="w-5 h-5 sm:w-8 sm:h-8" aria-hidden="true" /></span></> },
              { title: "Get it delivered", text: "Your order is made, checked and shipped with tracking, anywhere in Canada.", art: <><div className="absolute inset-0 p-3 sm:p-6 -translate-x-3 translate-y-2"><PrintedGarment type="hoodie" colour="#1F2B5E" /></div><div className="absolute inset-0 p-3 sm:p-6 translate-x-3 -translate-y-1"><PrintedGarment type="hoodie" colour="#2D5A27" /></div></> },
            ].map((s, i) => (
              <li key={s.title} className="grid grid-cols-[min(8.5rem,36%)_minmax(0,1fr)] gap-x-4 items-center sm:block">
                <div className="relative aspect-square bg-brand-grey p-2 sm:p-5 sm:mb-4">{s.art}</div>
                <div>
                <h3 className="font-subheading text-2xl font-semibold leading-tight"><span className="text-brand-red">{i + 1}.</span> {s.title}</h3>
                <p className="font-body text-brand-black/75 mt-1.5">{s.text}</p></div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {kinds.length > 0 && (
        <section className="bg-brand-grey px-4 sm:px-6 lg:px-8 py-16 lg:py-24">
          <div className="max-w-7xl mx-auto">
            <Head kicker="The catalogue" title="What do you want to print on?">Pick a kind and we pick the brand, at our lowest price for it. Prices are for one piece in an order of 24, with a one-colour logo and setup included.</Head>
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,8.5rem),1fr))] md:grid-cols-4 gap-3 sm:gap-5">
              {kinds.slice(0, 8).map((k) => (
                <li key={k.type}><Link href={`/product/${k.slug}?color=${encodeURIComponent(k.colour.color)}`} className="group block h-full bg-white border border-brand-grey-dark hover:border-brand-red transition-colors p-3 sm:p-5">
                  <PrintedGarment type={k.type} colour={k.colour.color_hex} ink={inkOn(k.colour.color_hex, "#FFFFFF")} />
                  <span className="block font-subheading text-lg sm:text-xl font-semibold leading-tight mt-3 first-letter:uppercase group-hover:text-brand-red transition-colors">{k.label}</span>
                  <span className="block font-body text-sm text-brand-black/75">from <CurrencyPrice amount={k.from} className="font-semibold text-brand-black" /> each</span>
                </Link></li>
              ))}
            </ul>
            <p className="mt-8"><Link href="/catalog" className={`${BIG} border border-brand-black hover:border-brand-red hover:text-brand-red`}>See every product <ArrowRight className="w-4 h-4" aria-hidden="true" /></Link></p>
          </div>
        </section>
      )}

      <section id="services" className="px-4 sm:px-6 lg:px-8 py-16 lg:py-24">
        <div className="max-w-7xl mx-auto">
          <Head kicker="Ways to decorate" title="Printed or stitched" />
          <ul className="grid sm:grid-cols-2 lg:grid-cols-4 border-t border-l border-brand-grey-dark">
            {METHODS.map((m) => (
              <li key={m.slug} className="border-r border-b border-brand-grey-dark"><Link href={own ? `/services/${m.slug}` : `/catalog?method=${m.method}`} className="group block h-full p-6 lg:p-8 hover:bg-brand-grey transition-colors">
                <m.Icon className="w-9 h-9 text-brand-red" aria-hidden="true" />
                <h3 className="font-subheading text-2xl font-semibold mt-4 group-hover:text-brand-red transition-colors">{m.title}</h3>
                <p className="font-body text-brand-black/75 mt-2">{m.desc}</p>
              </Link></li>
            ))}
          </ul>
          {own && <p className="font-body mt-6">Not sure which? <Link href="/tools/method-picker" className="underline underline-offset-4 decoration-brand-red font-semibold">Answer three questions and get a pick</Link>.</p>}
        </div>
      </section>

      {own && (
        <section className="bg-brand-black text-white px-4 sm:px-6 lg:px-8 py-16 lg:py-24">
          <div className="max-w-7xl mx-auto">
            <div className="max-w-3xl mb-10">
              <p className="label-red !text-brand-red-on-dark mb-2">Bundles</p>
              <h2 className="font-display text-4xl sm:text-5xl md:text-6xl tracking-wide leading-none">Dress the team in one order</h2>
              <p className="font-body text-lg text-white/80 mt-4">Shirts, hoodies and hats at one price, setup included.</p>
            </div>
            <ul className="grid md:grid-cols-3 gap-5">{bundleList(data?.settings.bundles).filter((b) => ["starter-team", "full-team", "event-pack"].includes(b.id)).map((b) => <li key={b.id}><BundleCard bundle={b} level={3} /></li>)}</ul>
            <p className="mt-8"><Link href="/bundles" className={`${BIG} border border-white/40 hover:border-white`}>See all bundles <ArrowRight className="w-4 h-4" aria-hidden="true" /></Link></p>
          </div>
        </section>
      )}

      {said.length > 0 && (
        <section className="bg-brand-grey px-4 sm:px-6 lg:px-8 py-16 lg:py-24">
          <div className="max-w-7xl mx-auto">
            <Head kicker="Reviews" title="From delivered orders" />
            <ul className="grid md:grid-cols-3 gap-5">{said.map((r, i) => <li key={i} className="bg-white border border-brand-grey-dark p-6"><p className="font-subheading font-semibold text-brand-red">{r.rating} of 5 stars</p><blockquote className="font-body mt-2">{r.comment}</blockquote><p className="font-body text-sm text-brand-black/75 mt-3">{r.name}</p></li>)}</ul>
            <p className="font-body mt-6"><Link href="/reviews" className="underline underline-offset-4 decoration-brand-red font-semibold">Read every review</Link></p>
          </div>
        </section>
      )}

      {own && (
        <section className="px-4 sm:px-6 lg:px-8 py-16 lg:py-24">
          <div className="max-w-7xl mx-auto grid lg:grid-cols-2 gap-x-16 gap-y-6">
            <div><p className="label-red mb-2">Since 2017</p><h2 className="font-display text-4xl sm:text-5xl md:text-6xl tracking-wide leading-none">Merch without the back and forth</h2></div>
            <div className="font-body text-lg text-brand-black/80 space-y-4">
              <p>Zillions started in Ontario in 2017 with one idea: ordering custom merch should be as easy as ordering anything else online.</p>
              <p>So the price is on the page, small teams are welcome, and you see a proof before anything is made. Startups, sports teams, restaurants and events order the same way.</p>
              <p><Link href="/about" className="underline underline-offset-4 decoration-brand-red font-semibold">More about Zillions</Link></p>
            </div>
          </div>
        </section>
      )}

      <section className="bg-brand-red text-white px-4 sm:px-6 lg:px-8 py-14 lg:py-20">
        <div className="max-w-7xl mx-auto flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <h2 className="font-display text-4xl sm:text-5xl md:text-6xl tracking-wide leading-none">Start with your logo</h2>
          <div className="flex flex-col sm:flex-row gap-3">
            <Link href="/catalog" className={`${BIG} bg-white text-brand-black hover:bg-brand-black hover:text-white`}>Design online <ArrowRight className="w-4 h-4" aria-hidden="true" /></Link>
            <Link href="/quote" className={`${BIG} border border-white hover:bg-white hover:text-brand-black`}>Get a quote</Link>
          </div>
        </div>
      </section>
    </StorefrontLayout>
  );
}
