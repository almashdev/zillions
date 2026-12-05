// SanMar Canada Bulk Data 1.0 (guide ATC_Pstd_IntegrationGuide_2025, "Bulk Data"): one XML answer with a Product per
// part (style x colour x size). This file reads it and shapes the rows the database functions take (migration 0070).
// SanMar's cost never leaves the server: nothing here is meant for a page.

export interface BulkPart {
  partId: string; style: string; name: string; description: string; brand: string; color: string; size: string; image: string;
  hex: string; quantity: number; price: number; salePrice: number; saleEnd: string;
}
export interface SkuRow { style: string; color: string; size: string; cost_cents: number; stock: number; provider_sku: string }
export interface ProductRow {
  style: string; name: string; description: string; brand: string; product_type: string; cost_cents: number;
  variants: Array<{ color: string; color_hex: string; sizes: string[]; images: string[] }>;
}

const ENT: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&apos;': "'" };
const decode = (s: string) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&(amp|lt|gt|quot|apos);|&#(\d+);/g, (m, _n, d) => (d ? String.fromCodePoint(Number(d)) : ENT[m] ?? m)).trim();
const field = (block: string, name: string): string => {
  const m = new RegExp(`<(?:[\\w-]+:)?${name}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:[\\w-]+:)?${name}>`).exec(block);
  return m ? decode(m[1]) : '';
};
const num = (s: string) => { const n = Number(s); return Number.isFinite(n) ? n : 0; };

/** Every Product of a GetBulkDataResponse, and the service message (code 200 is "no error"). */
export function parseBulk(xml: string): { parts: BulkPart[]; code: number; message: string } {
  const parts: BulkPart[] = [];
  const re = /<(?:[\w-]+:)?(Product|ProductV1\.1)>([\s\S]*?)<\/(?:[\w-]+:)?\1>/g;
  for (let m = re.exec(xml); m; m = re.exec(xml)) {
    const b = m[2];
    parts.push({
      partId: field(b, 'productId'), style: field(b, 'style'), name: field(b, 'productName'), description: field(b, 'description'), brand: field(b, 'brand'),
      color: field(b, 'swatchColor'), size: field(b, 'size'), image: field(b, 'image').replace(/\s+/g, ''), hex: field(b, 'hex'),
      quantity: Math.max(0, Math.floor(num(field(b, 'quantity')))), price: num(field(b, 'price')), salePrice: num(field(b, 'salePrice')), saleEnd: field(b, 'saleEndDate')
    });
  }
  const msg = /<(?:[\w-]+:)?ServiceMessage>([\s\S]*?)<\/(?:[\w-]+:)?ServiceMessage>/.exec(xml);
  return { parts, code: msg ? num(field(msg[1], 'code')) : 0, message: msg ? field(msg[1], 'description') : '' };
}

const SIZE_ORDER = ['XXS', 'XS', 'S', 'M', 'L', 'XL', '2XL', '3XL', '4XL', '5XL', '6XL', 'OSFA'];
const sizeRank = (s: string) => { const i = SIZE_ORDER.indexOf(s.toUpperCase()); return i < 0 ? 100 : i; };

/** The product type from the name (the feed has no category). */
export function productType(name: string): string {
  const n = name.toLowerCase();
  if (/\b(hoodie|hooded|pullover)\b/.test(n)) return 'hoodie';
  if (/\b(crew ?neck|crewneck|sweatshirt)\b/.test(n)) return 'crewneck';
  if (/\b(long sleeve|longsleeve)\b/.test(n)) return 'long-sleeve';
  if (/\bpolo\b/.test(n)) return 'polo';
  if (/\b(jacket|vest|parka|coat|softshell)\b/.test(n)) return 'jacket';
  if (/\bsnapback|trucker\b/.test(n)) return 'hat-snapback';
  if (/\b(fitted|flexfit)\b/.test(n)) return 'hat-fitted';
  if (/\b(cap|hat|beanie|toque|visor|bucket)\b/.test(n)) return /\b(dad|unstructured|bucket)\b/.test(n) ? 'hat-dad' : 'hat-snapback';
  if (/\b(tote|bag|backpack|duffel)\b/.test(n)) return 'tote-bag';
  if (/\b(tee|t-shirt|tshirt|shirt)\b/.test(n)) return 't-shirt';
  return 'promo';
}

const KEEP = new Set(['ATC', 'UPF', 'USA', 'UV', 'DTF', 'NFL', 'NBA', 'CVC', 'LS', 'SS']);
/** ALL CAPS names read as plain title case; marks and registered signs go; a word with a digit, up to 2 letters or a known short brand stays. */
export function cleanName(raw: string): string {
  const s = raw.replace(/[™®©]/g, '').replace(/\b([A-Z]{2,})(TM|MD)\b/g, '$1').replace(/\s+/g, ' ').trim();
  if (s !== s.toUpperCase()) return s;
  return s.split(' ').map((w) => (/\d/.test(w) || w.length <= 2 || KEEP.has(w) ? w : w.charAt(0) + w.slice(1).toLowerCase())).join(' ');
}

const LIGHT = /\b(white|natural|ivory|cream|sand|ash|light|pale|yellow|cyan|silver|oatmeal|bone|vanilla|snow|ice|heather grey|sport grey|stone|lemon|butter|mint|sky)\b/i;
/** The colour for the swatch and for the DTG light or dark rule. The feed's own hex when it sends one; otherwise light names get a light grey and every other colour a dark grey, so an unknown colour is priced as a coloured garment, never cheaper. */
export function colorHex(hex: string, name: string): string {
  const h = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (h) return `#${h[1].toUpperCase()}`;
  return LIGHT.test(name) ? '#F2F2F2' : '#444444';
}

const todayIso = (now: Date) => now.toISOString().slice(0, 10);
/** What SanMar charges today: the sale price while a sale runs, else the price. */
export function costOf(p: BulkPart, now: Date): number {
  const onSale = p.salePrice > 0 && p.salePrice < p.price && (!p.saleEnd || p.saleEnd.slice(0, 10) >= todayIso(now));
  return Math.round((onSale ? p.salePrice : p.price) * 100);
}

export function toCatalogue(parts: BulkPart[], now: Date): { skus: SkuRow[]; products: ProductRow[]; styles: string[] } {
  const skus: SkuRow[] = [];
  const byStyle = new Map<string, BulkPart[]>();
  for (const p of parts) {
    if (!p.style || !p.color || !p.size || p.price <= 0 || p.style.length > 60 || p.color.length > 60 || p.size.length > 12) continue;
    const cost = costOf(p, now);
    if (cost <= 0 || cost > 999_999_999) continue;
    skus.push({ style: p.style, color: p.color, size: p.size, cost_cents: cost, stock: p.quantity, provider_sku: p.partId });
    (byStyle.get(p.style) ?? byStyle.set(p.style, []).get(p.style)!).push(p);
  }
  const products: ProductRow[] = [];
  for (const [style, ps] of byStyle) {
    const first = ps[0];
    const colours = new Map<string, { hex: string; sizes: Set<string>; image: string }>();
    for (const p of ps) {
      const c = colours.get(p.color) ?? colours.set(p.color, { hex: p.hex, sizes: new Set(), image: '' }).get(p.color)!;
      c.sizes.add(p.size);
      if (!c.image && p.image.startsWith('https://media.sanmarcanada.com/')) c.image = p.image;
    }
    const name = cleanName(first.name);
    products.push({
      style, name, description: first.description || name, brand: first.brand, product_type: productType(name),
      cost_cents: Math.min(...ps.map((p) => Math.round(p.price * 100))),
      variants: [...colours].map(([color, c]) => ({ color, color_hex: colorHex(c.hex, color), sizes: [...c.sizes].sort((a, b) => sizeRank(a) - sizeRank(b) || a.localeCompare(b)), images: c.image ? [c.image] : [] }))
    });
  }
  return { skus, products, styles: products.map((p) => p.style) };
}
