// The garments with the print area marked, for the pages that explain products and placements. The drawings and the
// print boxes come from src/lib/garments, the same ones the designer uses.
import { PRODUCT_TYPES } from "@/lib/site-seo";
import { locationBySlug } from "@/lib/seo/methods";
import { printBox, sideOf } from "@/lib/garments";
import { GarmentPicture } from "@/features/garment/GarmentPicture";

export interface ArtProps { product: string; placement?: string; method?: string }

/** Where a design usually goes on a garment, for a page that names a method but no place. */
export const usualPlace = (type: string, method?: string): string => (type.startsWith("hat") ? "hat-front" : type === "tote-bag" ? "tote-front" : method === "embroidery" || type === "polo" || type === "jacket" ? "left-chest" : "center-chest");

/** One garment, seen from the side the print goes on, with the print area in red. */
export function Art({ product, placement: place, method, className, small }: ArtProps & { className?: string; small?: boolean }) {
  const placement = place ?? (method ? usualPlace(product, method) : undefined);
  const side = placement ? sideOf(product, placement) : "front", b = placement ? printBox(product, placement) : null;
  const name = PRODUCT_TYPES.find((p) => p.type === product)?.singular ?? "garment"; const loc = placement ? locationBySlug(placement)?.name.toLowerCase() : undefined;
  const label = `Drawing of a ${name}, seen from the ${side === "left" || side === "right" ? "side" : side}${loc ? `, with the ${loc} print area marked in red` : ""}`;
  const stitched = method === "embroidery";
  return (
    <div className={className}>
      <GarmentPicture type={product} colour="#FFFFFF" side={side} label={small ? undefined : label} className="block h-auto w-full">
        {b ? <g transform={b.turn ? `rotate(${b.turn} ${b.x + b.w / 2} ${b.y + b.h / 2})` : undefined}>
          <rect x={b.x} y={b.y} width={b.w} height={b.h} rx="4" fill="#cc0000" fillOpacity={stitched ? 0.2 : 0.85} stroke="#cc0000" strokeWidth="4" strokeDasharray={stitched ? "8 5" : undefined} />
          {stitched ? Array.from({ length: Math.floor(b.w / 9) }, (_, i) => <line key={i} x1={b.x + 4 + i * 9} x2={b.x + 9 + i * 9} y1={b.y + b.h - 5} y2={b.y + 5} stroke="#cc0000" strokeWidth="3" />) : null}
        </g> : null}
      </GarmentPicture>
    </div>
  );
}
