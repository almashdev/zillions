// The cart, as the site keeps it (src/lib/cart/cartStore.ts): lines in the order added, kept on the phone. Prices here are
// the ones shown when the line was added; the server prices every line again at the cart and at checkout. Pure
// TypeScript with a storage adapter, so it runs under node --test.
import type { LineSpec, Money } from './shop-api.ts';

export interface CartItem extends LineSpec {
  id: string; productName: string; productType: string; image: string | null;
  quantity: number; unit_cents: Money; setup_cents: Money; size_extra_cents?: Money; line_total_cents: Money;
  hex?: string;        // the hex of the chosen colour, for the picture
  sizeList?: string;   // the organizer's link of the team size list made from this line
}
export interface Storage { get(): Promise<string | null>; set(v: string): Promise<void> }
const VERSION = 2;   // the site's cart version: size -> sizeBreakdown

let counter = 0;
const newId = () => `cart-${Date.now()}-${++counter}`;
const sizesTotal = (b: Record<string, number>) => Object.values(b).reduce((a, n) => a + (n > 0 ? n : 0), 0);

export function createCart(storage: Storage) {
  let items: CartItem[] = [];
  let ordered: { token: string; ids: string[] } | null = null;   // which lines went into the order just placed
  const subs = new Set<() => void>();
  const emit = () => { for (const s of subs) s(); };
  const save = () => storage.set(JSON.stringify({ v: VERSION, items, ordered })).catch(() => {});
  return {
    get: () => items,
    subscribe(fn: () => void) { subs.add(fn); return () => { subs.delete(fn); }; },
    async load() {
      try {
        const raw = await storage.get();
        const j = raw ? (JSON.parse(raw) as { v?: number; items?: CartItem[]; ordered?: typeof ordered }) : null;
        items = j && j.v === VERSION && Array.isArray(j.items) ? j.items.filter((i) => i && typeof i.productId === 'string' && i.sizeBreakdown && sizesTotal(i.sizeBreakdown) > 0) : [];
        ordered = j?.v === VERSION && j.ordered && Array.isArray(j.ordered.ids) ? j.ordered : null;
      } catch { items = []; }
      emit();
    },
    add(i: Omit<CartItem, 'id' | 'quantity'>) { items = [...items, { ...i, id: newId(), quantity: sizesTotal(i.sizeBreakdown) }]; void save(); emit(); },
    remove(id: string) { items = items.filter((i) => i.id !== id); void save(); emit(); },
    setSizes(id: string, sizes: Record<string, number>) {
      const kept = Object.fromEntries(Object.entries(sizes).filter(([, n]) => Number.isInteger(n) && n > 0)), quantity = sizesTotal(kept);
      if (quantity > 0) { items = items.map((i) => (i.id === id ? { ...i, sizeBreakdown: kept, quantity, line_total_cents: i.unit_cents * quantity + i.setup_cents } : i)); void save(); emit(); }
    },
    setSizeList(id: string, link: string) { items = items.map((i) => (i.id === id ? { ...i, sizeList: link } : i)); void save(); emit(); },
    /** The order was placed: remember its lines, so the order page takes only those out of the cart. */
    placed(token: string) { ordered = { token, ids: items.map((i) => i.id) }; void save(); },
    /** Takes the lines of that order out of the cart; an older order opened from an email changes nothing. */
    done(token: string) { if (ordered?.token !== token) return; const ids = ordered.ids; ordered = null; items = items.filter((i) => !ids.includes(i.id)); void save(); emit(); },
    clear() { items = []; void save(); emit(); },
    subtotal: () => items.reduce((a, i) => a + i.line_total_cents, 0),
    count: () => items.reduce((a, i) => a + i.quantity, 0)
  };
}
export type Cart = ReturnType<typeof createCart>;
export { sizesTotal };

/** The lines the server reads (readCartLine): only the fields it takes, nothing the phone invented. */
export const toLines = (items: CartItem[]): LineSpec[] => items.map((i) => ({ productId: i.productId, color: i.color, sizeBreakdown: i.sizeBreakdown, printMethod: i.printMethod, locations: i.locations, specs: i.specs, speedTier: i.speedTier, designFileUrl: i.designFileUrl ?? null, canvasRenderUrl: i.canvasRenderUrl ?? null, ...(i.sides?.length ? { sides: i.sides } : {}) }));

/** An item as the server sends it (dollars, the site's cart shape) as a line of this cart (cents). */
export interface SiteItem extends LineSpec { productName: string; productType: string; quantity: number; unitPrice: number; setupFees: number; sizeExtra?: number; lineTotal: number; colorHex?: string }
export const fromSite = (i: SiteItem): Omit<CartItem, 'id' | 'quantity'> => ({ productId: i.productId, productName: i.productName, productType: i.productType, color: i.color, sizeBreakdown: i.sizeBreakdown, printMethod: i.printMethod, locations: i.locations, specs: i.specs, speedTier: i.speedTier,
  designFileUrl: i.designFileUrl ?? null, canvasRenderUrl: i.canvasRenderUrl ?? null, ...(i.sides?.length ? { sides: i.sides } : {}), ...(i.colorHex ? { hex: i.colorHex } : {}), image: null, unit_cents: Math.round(i.unitPrice * 100), setup_cents: Math.round(i.setupFees * 100), ...(i.sizeExtra ? { size_extra_cents: Math.round(i.sizeExtra * 100) } : {}), line_total_cents: Math.round(i.lineTotal * 100) });
