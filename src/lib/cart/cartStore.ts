/**
 * Zustand cart store.
 * Persisted to localStorage.
 * All prices in CAD dollars.
 */

import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { PrintMethod, PrintLocation, SpeedTier, ProductType } from "@/types/database";
import type { PrintSize } from "@/lib/pricing/types";

export interface CartItemSpecs {
  color_count?: number;
  stitch_count?: number;
  thread_colors?: number;
  print_size: PrintSize;
}

/** One printed side: its original files and one picture of the garment with the art. The addresses are our own (/files/...). */
export interface CartSide { location: PrintLocation; files: string[]; render: string | null }

export interface CartItem {
  id: string;                          // UUID generated client-side
  productId: string;
  sanmarStyle: string | null;
  productName: string;
  productType: ProductType;
  color: string;
  sizeBreakdown: Record<string, number>; // e.g. { S: 4, M: 12, L: 8 }
  quantity: number;                    // total units = sum of sizeBreakdown values
  printMethod: PrintMethod;
  locations: PrintLocation[];
  specs: CartItemSpecs;
  garmentUnitPrice: number;            // CAD
  decorationPricePerPiece: number;     // CAD
  setupFees: number;                   // CAD, once a line: setup, the rush minimum and the extra for 2XL and larger
  setupDone?: boolean;                 // the setup of a place was made before, so it is not charged again
  sizeExtra?: number;                  // CAD: the part of setupFees that is for 2XL and larger
  unitPrice: number;                   // garment + decoration
  lineTotal: number;                   // (unitPrice × qty) + setupFees
  speedTier: SpeedTier;
  designFileUrl: string | null;
  canvasRenderUrl: string | null;
  sides?: CartSide[];                  // the files and the preview of each printed side
  colorHex?: string;                   // the hex of the chosen colour, for the picture
  sizeList?: string;                   // the private link of the team size list made from this line
}

export interface PricedLine { unit_cents: number; setup_cents: number; size_extra_cents?: number; setup_done?: boolean; line_total_cents: number; quantity: number }
const EMPTY: CartItem[] = [];

interface CartStore {
  items: CartItem[];
  addItem: (item: Omit<CartItem, "id">) => void;
  removeItem: (id: string) => void;
  addItems: (items: Array<Omit<CartItem, "id">>) => void;
  removeItems: (ids: readonly string[]) => void;
  /** New sizes for a line. The server prices it again (the cart page asks), so the old price is kept until the answer. */
  setSizes: (id: string, sizes: Record<string, number>) => void;
  setSizeList: (id: string, link: string) => void;
  /** Take the server's prices, one for each item in order. Nothing changes when they are the same. */
  setPrices: (ids: readonly string[], lines: readonly PricedLine[]) => void;
  clearCart: () => void;
  subtotal: () => number;
  itemCount: () => number;
}

let idCounter = 0;
function generateId(): string {
  return `cart-${Date.now()}-${++idCounter}`;
}

export const useCartStore = create<CartStore>()(
  persist(
    (set, get) => ({
      items: [],

      addItem: (itemData) =>
        set((state) => ({
          items: [...state.items, { ...itemData, id: generateId() }],
        })),

      removeItem: (id) =>
        set((state) => ({
          items: state.items.filter((item) => item.id !== id),
        })),

      addItems: (added) => set((state) => ({ items: [...state.items, ...added.map((i) => ({ ...i, id: generateId() }))] })),
      removeItems: (ids) => set((state) => ({ items: state.items.filter((i) => !ids.includes(i.id)) })),
      setSizes: (id, sizes) => {
        const kept = Object.fromEntries(Object.entries(sizes).filter(([, n]) => Number.isInteger(n) && n > 0));
        const quantity = Object.values(kept).reduce((a, n) => a + n, 0);
        if (quantity > 0) set((state) => ({ items: state.items.map((i) => (i.id === id ? { ...i, sizeBreakdown: kept, quantity, lineTotal: i.unitPrice * quantity + i.setupFees } : i)) }));
      },
      setSizeList: (id, link) => set((state) => ({ items: state.items.map((i) => (i.id === id ? { ...i, sizeList: link } : i)) })),
      setPrices: (ids, lines) => {
        const by = new Map(ids.map((id, n) => [id, lines[n]]));
        const next = get().items.map((i) => {
          const l = by.get(i.id);
          if (!l || l.quantity !== i.quantity) return i;
          const p = { unitPrice: l.unit_cents / 100, setupFees: l.setup_cents / 100, sizeExtra: (l.size_extra_cents ?? 0) / 100, setupDone: !!l.setup_done, lineTotal: l.line_total_cents / 100 };
          return p.unitPrice === i.unitPrice && p.setupFees === i.setupFees && p.sizeExtra === (i.sizeExtra ?? 0) && p.setupDone === !!i.setupDone && p.lineTotal === i.lineTotal ? i : { ...i, ...p };
        });
        if (next.some((i, n) => i !== get().items[n])) set({ items: next });
      },

      clearCart: () => set({ items: [] }),

      subtotal: () => {
        return get().items.reduce((sum, item) => sum + item.lineTotal, 0);
      },

      itemCount: () => {
        return get().items.reduce((sum, item) => sum + item.quantity, 0);
      },
    }),
    {
      name: "zillions-cart",
      version: 2, // bumped: size -> sizeBreakdown
    }
  )
);

/** False on the server and during the first render, true once this browser's cart is read: a page never paints a cart the
 *  server could not know, which made React throw away the server's page. */
export const useCartReady = (): boolean => useSyncExternalStore((cb) => useCartStore.persist.onFinishHydration(cb), () => useCartStore.persist.hasHydrated(), () => false);
/** The items, empty until the browser's cart is read. */
export function useCartItems(): CartItem[] {
  const ready = useCartReady(), items = useCartStore((s) => s.items);
  return ready ? items : EMPTY;
}
