// Our own line drawings of the garments, with the print area marked, for the pages that explain products and placements.
// 5 units are about an inch on a garment, so a 10 inch print is half the width of the shirt.
import { PRODUCT_TYPES } from "@/lib/site-seo";
import { locationBySlug } from "@/lib/seo/methods";

export interface ArtProps { product: string; placement?: string; method?: string }
type Box = { x: number; y: number; w: number; h: number; turn?: number };
type View = "front" | "back" | "side";
const HATS = new Set(["hat-snapback", "hat-dad"]);
const LONG = new Set(["hoodie", "crewneck", "long-sleeve", "jacket"]);
const BACKS = new Set(["back", "upper-back", "hood", "hat-back"]);

const BOX: Record<string, Box> = {
  "center-chest": { x: 74, y: 56, w: 52, h: 44 }, "full-front": { x: 66, y: 50, w: 68, h: 82 }, "left-chest": { x: 109, y: 58, w: 22, h: 18 }, "right-chest": { x: 69, y: 58, w: 22, h: 18 },
  back: { x: 66, y: 48, w: 68, h: 84 }, "upper-back": { x: 89, y: 36, w: 22, h: 12 }, "lower-hem": { x: 76, y: 180, w: 48, h: 11 }, pocket: { x: 110, y: 64, w: 20, h: 11 }, "neck-label": { x: 92, y: 20, w: 16, h: 9 },
  "hat-front": { x: 80, y: 84, w: 40, h: 26 }, "hat-side": { x: 96, y: 92, w: 22, h: 18 }, "hat-back": { x: 82, y: 84, w: 36, h: 16 }, "tote-front": { x: 66, y: 98, w: 68, h: 74 }
};
function boxFor(slug: string, type: string): Box | null {
  if (slug === "sleeve") return LONG.has(type) ? { x: 158, y: 66, w: 14, h: 22, turn: -8 } : { x: 157, y: 48, w: 17, h: 17, turn: -42 };
  if (slug === "full-sleeve") return { x: 161, y: 60, w: 12, h: 112, turn: -7 };
  if (slug === "hood") return { x: 88, y: 8, w: 24, h: 14 };
  if (slug === "back" && type === "hoodie") return { x: 66, y: 60, w: 68, h: 76 };
  if (slug === "upper-back" && type === "hoodie") return { x: 89, y: 46, w: 22, h: 12 };
  return BOX[slug] ?? null;
}
export const viewOf = (placement?: string): View => (placement === "hat-side" ? "side" : placement && BACKS.has(placement) ? "back" : "front");

const SHORT_BODY = "M74 18C84 32 116 32 126 18L150 26L190 66L166 90L150 76V206H50V76L34 90L10 66L50 26Z";
const LONG_BODY = "M74 18C84 32 116 32 126 18L148 25C164 31 171 46 174 66L189 190L166 194L150 96V206H50V96L34 194L11 190L26 66C29 46 36 31 52 25Z";
const line = { fill: "none", stroke: "#0a0a0a", strokeWidth: 1.6, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const fill = { ...line, fill: "#f2f2f2", strokeWidth: 2.2 } as const;

function Hat({ view, dad }: { view: View; dad: boolean }) {
  if (view === "back") return <><path d="M38 134C36 74 62 50 100 50C138 50 164 74 162 134Z" {...fill} /><path d="M100 50V74M76 134C76 108 86 102 100 102C114 102 124 108 124 134" {...line} fill="#fff" /><path d="M72 126H128V136H72Z" {...fill} /><circle cx="100" cy="49" r="4" {...fill} /></>;
  if (view === "side") return <><path d="M52 132C48 80 72 54 112 54C150 54 168 84 166 132Z" {...fill} /><path d="M52 132C34 132 14 138 8 146C22 152 44 146 62 134Z" {...fill} /><path d="M112 54C92 66 82 98 80 132M112 54C130 72 138 98 138 132" {...line} /><circle cx="112" cy="53" r="4" {...fill} /></>;
  return <><path d={dad ? "M38 130C38 84 62 62 100 62C138 62 162 84 162 130Z" : "M36 130C34 76 58 50 100 50C142 50 166 76 164 130Z"} {...fill} /><path d={dad ? "M68 66C58 84 54 106 54 128M132 66C142 84 146 106 146 128" : "M66 56C56 78 52 104 52 128M134 56C144 78 148 104 148 128"} {...line} /><path d="M36 128C58 118 142 118 164 128C172 140 170 150 166 154C138 142 62 142 34 154C30 150 28 140 36 128Z" {...fill} /><circle cx="100" cy={dad ? 61 : 49} r="4" {...fill} /></>;
}
const Tote = () => <><path d="M74 72V44C74 20 126 20 126 44V72M84 72V46C84 32 116 32 116 46V72" {...line} /><path d="M46 70H154L160 204H40Z" {...fill} /><path d="M46 80H154" {...line} strokeDasharray="4 4" /></>;
function Top({ type, view }: { type: string; view: View }) {
  const back = view === "back"; const long = LONG.has(type);
  return <>
    <path d={long ? LONG_BODY : SHORT_BODY} {...fill} />
    <path d="M50 76V46M150 76V46" {...line} opacity={0.35} />
    {type === "hoodie" ? (back ? <path d="M62 30C62 0 138 0 138 30C130 46 70 46 62 30ZM100 5V41" {...fill} /> : <><path d="M66 24C66 -2 134 -2 134 24C128 40 112 48 100 50C88 48 72 40 66 24Z" {...fill} /><path d="M78 26C80 10 120 10 122 26C116 36 108 42 100 45C92 42 84 36 78 26Z" {...line} fill="#d9d9d9" /><path d="M92 46V68M108 46V66" {...line} /><path d="M72 152H128L140 188H60Z" {...line} /></>)
      : type === "polo" ? (back ? <path d="M72 18C84 10 116 10 128 18L124 28C112 22 88 22 76 28Z" {...fill} /> : <><path d="M74 18C84 32 116 32 126 18L132 24L112 46L100 32L88 46L68 24Z" {...fill} /><path d="M95 38V74H105V38" {...line} /><circle cx="100" cy="52" r="1.6" /><circle cx="100" cy="64" r="1.6" /></>)
        : type === "jacket" ? (back ? <path d="M74 18C84 8 116 8 126 18C116 26 84 26 74 18Z" {...fill} /> : <><path d="M74 18C80 8 120 8 126 18L116 34H84Z" {...fill} /><path d="M100 28V206" {...line} /><path d="M64 142L78 168M136 142L122 168" {...line} /></>)
          : <><path d={back ? "M74 18C84 24 116 24 126 18" : "M69 20C82 40 118 40 131 20"} {...line} />{back ? null : <path d="M74 18C84 12 116 12 126 18C116 32 84 32 74 18Z" {...line} fill="#d9d9d9" />}</>}
    {long ? <path d="M12 180L36 184M188 180L164 184M50 196H150" {...line} /> : <path d="M17 60L40 83M183 60L160 83M50 199H150" {...line} opacity={0.5} />}
  </>;
}

/** Where a design usually goes on a garment, for a page that names a method but no place. */
export const usualPlace = (type: string, method?: string): string => (HATS.has(type) ? "hat-front" : type === "tote-bag" ? "tote-front" : method === "embroidery" || type === "polo" || type === "jacket" ? "left-chest" : "center-chest");

/** One garment, seen from the side the print goes on, with the print area in red. */
export function Art({ product, placement: place, method, className, small }: ArtProps & { className?: string; small?: boolean }) {
  const placement = place ?? (method ? usualPlace(product, method) : undefined);
  const hat = HATS.has(product); const view = viewOf(placement); const b = placement ? boxFor(placement, product) : null;
  const name = PRODUCT_TYPES.find((p) => p.type === product)?.singular ?? "garment"; const loc = placement ? locationBySlug(placement)?.name.toLowerCase() : undefined;
  const label = `Drawing of a ${name}, seen from the ${view}${loc ? `, with the ${loc} print area marked in red` : ""}`;
  const cy = b ? b.y + b.h / 2 : 0; const cx = b ? b.x + b.w / 2 : 0;
  return (
    <div className={className}>
      <svg viewBox={hat ? "0 36 200 126" : "0 -4 200 216"} className="w-full h-auto block" focusable="false" {...(small ? { "aria-hidden": true } : { role: "img", "aria-label": label })}>
        {hat ? <Hat view={view} dad={product === "hat-dad"} /> : product === "tote-bag" ? <Tote /> : <Top type={product} view={view} />}
        {placement === "pocket" && product !== "hoodie" ? <path d="M108 78H132V100L120 106L108 100Z" {...line} /> : null}
        {b ? <g transform={b.turn ? `rotate(${b.turn} ${cx} ${cy})` : undefined}>
          <rect x={b.x} y={b.y} width={b.w} height={b.h} rx="2" fill="#cc0000" fillOpacity={method === "embroidery" ? 0.25 : 0.85} stroke="#cc0000" strokeWidth="2" strokeDasharray={method === "embroidery" ? "3 2" : undefined} />
          {method === "embroidery" ? Array.from({ length: Math.floor(b.w / 4) }, (_, i) => <line key={i} x1={b.x + 2 + i * 4} x2={b.x + 4 + i * 4} y1={b.y + b.h - 2} y2={b.y + 2} stroke="#cc0000" strokeWidth="1.4" />) : null}
        </g> : null}
      </svg>
    </div>
  );
}
