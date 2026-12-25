import { ImageResponse } from "next/og";
import { garmentSvg, sidesOf } from "@/lib/garments";
import { PRODUCT_TYPES } from "@/lib/catalog-filters";

// One of our garment drawings as a picture file: /garment/hoodie.front.2d5a27.svg. A page with many products names the
// files, so the browser loads each drawing once, when it comes near the screen, and keeps it. The phone's widget draws no SVG:
// it reads the same drawing as a small picture, /garment/hoodie.front.2d5a27.png.
const PNG = 192, KEEP = "public, max-age=604800, stale-while-revalidate=2592000";
export async function GET(_req: Request, ctx: { params: Promise<{ file: string }> }) {
  const m = /^([a-z-]{3,20})\.(front|back|left|right|under)\.([0-9a-f]{6})\.(svg|png)$/.exec((await ctx.params).file);
  const side = m && PRODUCT_TYPES.some((t) => t.value === m[1]) ? sidesOf(m[1]!).find((s) => s === m[2]) : undefined;
  if (!m || !side) return new Response("Not found", { status: 404 });
  if (m[4] === "png") {
    const src = `data:image/svg+xml;base64,${Buffer.from(garmentSvg(m[1]!, side, `#${m[3]}`)).toString("base64")}`;
    return new ImageResponse(<img src={src} alt="" width={PNG} height={PNG} />, { width: PNG, height: PNG, headers: { "cache-control": KEEP, "x-content-type-options": "nosniff" } });
  }
  return new Response(garmentSvg(m[1]!, side, `#${m[3]}`), { headers: { "content-type": "image/svg+xml; charset=utf-8", "cache-control": KEEP,
    "x-content-type-options": "nosniff", "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox" } });
}
