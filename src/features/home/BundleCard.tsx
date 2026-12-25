import { ArrowRight } from "lucide-react";
import { PrintedGarment } from "@/features/garment/PrintedGarment";
import { CurrencyPrice } from "@/features/ui/CurrencyPrice";
import type { Bundle } from "@/lib/bundles";

// where each piece of the picture sits: the shirt or polo in front, the hoodie behind it, the hat on top
const SPOT: Record<number, string[]> = {
  2: ["-left-[3%] -top-[1%] w-[80%]", "-right-[4%] bottom-[2%] w-[54%]"],
  3: ["-left-[4%] top-[7%] w-[64%] z-10", "-right-[5%] -top-[1%] w-[70%]", "left-[32%] -bottom-[3%] w-[44%] z-20"],
};

/** What is in a bundle, drawn from its own list: each product in its colour with the logo where it goes. */
export function BundlePicture({ bundle }: { bundle: Bundle }) {
  const order = bundle.items.length === 3 ? [...bundle.items].sort((a, b) => Number(a.type.startsWith("hat")) - Number(b.type.startsWith("hat"))) : bundle.items;
  return (
    <div className="relative aspect-[5/4] bg-brand-grey overflow-hidden" role="img" aria-label={bundle.items.map((i) => `${i.quantity} ${i.name}`).join(", ")}>
      {order.map((i, n) => <div key={i.type} className={`absolute aspect-square ${SPOT[order.length]![n]}`}><PrintedGarment type={i.type} colour={i.colour} place={i.place} ink={i.ink} stitched={i.stitched} /></div>)}
    </div>
  );
}

export function BundleCard({ bundle: b, level = 2 }: { bundle: Bundle; level?: 2 | 3 }) {
  const H = `h${level}` as const;
  return (
    <article className="h-full flex flex-col bg-white text-brand-black border border-brand-grey-dark" data-testid="bundle">
      <BundlePicture bundle={b} />
      <div className="flex flex-col flex-1 p-5 sm:p-6">
        <H className="font-subheading text-2xl font-semibold tracking-normal normal-case leading-tight">{b.name}</H>
        <p className="font-body text-brand-black/75 mt-1">{b.tagline}</p>
        <ul className="my-4 divide-y divide-brand-grey-dark border-y border-brand-grey-dark">
          {b.items.map((i) => <li key={i.type} className="py-2.5 font-body"><strong>{i.quantity} {i.name}</strong><span className="block text-sm text-brand-black/75">{i.detail}</span></li>)}
        </ul>
        <div className="mt-auto">
          <p className="flex flex-wrap items-baseline gap-x-3"><CurrencyPrice amount={b.price} className="font-subheading font-bold text-4xl leading-none tabular-nums" /><span className="font-body text-sm"><CurrencyPrice amount={b.perPiece} /> each{b.best ? <strong className="text-brand-red">, our lowest</strong> : null}</span></p>
          {b.apart > b.price && <p className="font-body text-sm text-brand-black/75 mt-1.5"><strong className="text-brand-black" data-testid="saving">You save <CurrencyPrice amount={b.apart - b.price} /></strong> on the same items bought one by one (<CurrencyPrice amount={b.apart} />)</p>}
          <a data-bm="primary" href={`/quote?bundle=${b.id}`} className="mt-4 flex min-h-12 items-center justify-center gap-2 px-4 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red-dark transition-colors">Order the {b.name} <ArrowRight className="w-4 h-4" aria-hidden="true" /></a>
        </div>
      </div>
    </article>
  );
}
