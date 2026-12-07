// The cart, as the site keeps it (src/lib/cart/cartStore.ts): lines in the order added, kept on the phone. Prices here are
// the ones shown when the line was added; the server prices every line again at the cart and at checkout. Pure
// TypeScript with a storage adapter, so it runs under node --test.
import type { LineSpec, Money } from './shop-api.ts';

export interface CartItem extends LineSpec {
  id: string; productName: string; productType: string; image: string | null;
  quantity: number; unit_cents: Money; setup_cents: Money; line_total_cents: Money;
}
export interface Storage { get(): Promise<string | null>; set(v: string): Promise<void> }
const VERSION = 2;   // the site's cart version: size -> sizeBreakdown

let counter = 0;
const newId = () => `cart-${Date.now()}-${++counter}`;
const sizesTotal = (b: Record<string, number>) => Object.values(b).reduce((a, n) => a + (n > 0 ? n : 0), 0);

export function createCart(storage: Storage) {
  let items: CartItem[] = [];
  const subs = new Set<() => void>();
  const emit = () => { for (const s of subs) s(); };
  const save = () => storage.set(JSON.stringify({ v: VERSION, items })).catch(() => {});
  return {
    get: () => items,
    subscribe(fn: () => void) { subs.add(fn); return () => { subs.delete(fn); }; },
    async load() {
      try {
        const raw = await storage.get();
        const j = raw ? (JSON.parse(raw) as { v?: number; items?: CartItem[] }) : null;
        items = j && j.v === VERSION && Array.isArray(j.items) ? j.items.filter((i) => i && typeof i.productId === 'string' && i.sizeBreakdown && sizesTotal(i.sizeBreakdown) > 0) : [];
      } catch { items = []; }
      emit();
    },
    add(i: Omit<CartItem, 'id' | 'quantity'>) { items = [...items, { ...i, id: newId(), quantity: sizesTotal(i.sizeBreakdown) }]; void save(); emit(); },
    remove(id: string) { items = items.filter((i) => i.id !== id); void save(); emit(); },
    clear() { items = []; void save(); emit(); },
    subtotal: () => items.reduce((a, i) => a + i.line_total_cents, 0),
    count: () => items.reduce((a, i) => a + i.quantity, 0)
  };
}
export type Cart = ReturnType<typeof createCart>;
export { sizesTotal };

/** The lines the server reads (readCartLine): only the fields it takes, nothing the phone invented. */
export const toLines = (items: CartItem[]): LineSpec[] => items.map((i) => ({ productId: i.productId, color: i.color, sizeBreakdown: i.sizeBreakdown, printMethod: i.printMethod, locations: i.locations, specs: i.specs, speedTier: i.speedTier, designFileUrl: i.designFileUrl ?? null, canvasRenderUrl: i.canvasRenderUrl ?? null }));
