/**
 * Zustand cart store.
 * Persisted to localStorage.
 * All prices in CAD dollars.
 */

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
  setupFees: number;                   // CAD
  unitPrice: number;                   // garment + decoration
  lineTotal: number;                   // (unitPrice × qty) + setupFees
  speedTier: SpeedTier;
  designFileUrl: string | null;
  canvasRenderUrl: string | null;
}

interface CartStore {
  items: CartItem[];
  addItem: (item: Omit<CartItem, "id">) => void;
  removeItem: (id: string) => void;
  updateQuantity: (id: string, quantity: number) => void;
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

      updateQuantity: (id, quantity) =>
        set((state) => ({
          items: state.items.map((item) =>
            item.id === id ? { ...item, quantity } : item
          ),
        })),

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
