import { GarmentPicture } from "./GarmentPicture";
import type { CartSide } from "@/lib/cart/cartStore";

/** The pictures of an ordered line: every printed side with its art, or the garment in its colour while there is no art. */
export function DesignPictures({ name, type, colour, sides, render }: { name: string; type?: string; colour?: string | null; sides?: CartSide[]; render?: string | null }) {
  // places on the same side of the garment can share one picture
  const seen = new Map<string, string[]>();
  for (const s of sides ?? []) if (s.render) seen.set(s.render, [...(seen.get(s.render) ?? []), s.location.replaceAll("_", " ")]);
  if (seen.size === 0 && render) seen.set(render, []);
  if (seen.size === 0 && !type) return null;
  const box = "h-24 w-24 flex-shrink-0 overflow-hidden bg-brand-grey";
  return (
    <div className="flex flex-wrap gap-2">
      {[...seen].map(([src, places]) => (
        <figure key={src} className="w-24"><img src={src} alt={[name, places.join(" and ")].filter(Boolean).join(", ")} width={96} height={96} loading="lazy" className={`${box} object-contain`} />
          {places.length > 0 && <figcaption className="mt-1 text-center font-body text-xs capitalize text-brand-black/70">{places.join(", ")}</figcaption>}</figure>
      ))}
      {seen.size === 0 && <div className={box}><GarmentPicture type={type!} colour={colour ?? "#F2F2F2"} label={name} /></div>}
    </div>
  );
}
