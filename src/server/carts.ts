import 'server-only';
import { priceCart, type PricedCart } from './checkout';
import { call } from './db';
import { str } from './http';
import { cartSides } from '@/lib/editor/sides';
import type { CartItem } from '@/lib/cart/cartStore';

// A cart by link: kept for later, or sent to the person who approves the spending. What was chosen is stored, never a price: every
// view prices it again. The site's /api/cart and the app both call this.
export const CART_TOKEN = /^[0-9a-f]{48}$/;
export interface SharedCart { token: string; tenant_id: string; owner_name: string; note: string | null; items: unknown[]; status: 'open' | 'approved' | 'changes'; decided_by: string | null; decided_note: string | null; decided_at: string | null; created_at: string }
export interface SavedCart { token: string; status: 'open' | 'approved' | 'changes'; decided_by: string | null; created_at: string; pieces: number; first: string | null; lines: number }

/** Cart items with the prices the server just worked out: names and styles come from the browser as plain labels, the rest from the priced line. */
export function pricedItems(raw: readonly unknown[], cart: PricedCart): Array<Omit<CartItem, 'id'>> {
  return cart.items.map((i, n) => {
    const r = (raw[n] ?? {}) as Record<string, unknown>, c = (k: string) => Number(i[k]) / 100;
    const specs = i.specs as { print_size: CartItem['specs']['print_size']; color_count?: number; stitch_count?: number; thread_colors?: number; size_extra_cents?: number; speed_tier: CartItem['speedTier']; product_type?: string; color_hex?: string | null };
    return { productId: String(i.product_id), sanmarStyle: str(r.sanmarStyle, 40) || null, productName: String(i.product_name), productType: (specs.product_type ?? '') as CartItem['productType'], color: String(i.color), sizeBreakdown: i.sizes as Record<string, number>,
      quantity: Number(i.quantity), printMethod: i.print_method as CartItem['printMethod'], locations: i.locations as CartItem['locations'],
      specs: { print_size: specs.print_size, ...(specs.color_count ? { color_count: specs.color_count } : {}), ...(specs.stitch_count ? { stitch_count: specs.stitch_count } : {}), ...(specs.thread_colors ? { thread_colors: specs.thread_colors } : {}) },
      garmentUnitPrice: c('garment_unit_cents'), decorationPricePerPiece: c('decoration_unit_cents'), setupFees: c('setup_cents'), sizeExtra: Number(specs.size_extra_cents ?? 0) / 100, unitPrice: c('unit_cents'), lineTotal: c('line_total_cents'), speedTier: specs.speed_tier,
      designFileUrl: i.design_key ? `/files/${String(i.design_key)}` : null, canvasRenderUrl: i.render_key ? `/files/${String(i.render_key)}` : null,
      sides: cartSides(i.specs as Record<string, unknown>), ...(specs.color_hex ? { colorHex: specs.color_hex } : {}) };
  });
}

export async function shareCart(b: Record<string, unknown>, who: { tenantId?: string; markupPct?: number; customerId?: string }): Promise<{ ok: true; token: string }> {
  const raw = Array.isArray(b.items) ? b.items : [];
  const items = pricedItems(raw, await priceCart(raw, who.markupPct ?? 0));
  const r = await call<{ token: string }>('shared_cart_make', { name: str(b.name, 120) ?? '', email: str(b.email, 200) ?? '', note: str(b.note, 1000) ?? '', items, tenant_id: who.tenantId ?? null, customer_id: who.customerId ?? null });
  return { ok: true, token: r.token };
}

export const sharedCart = async (token: string): Promise<SharedCart | null> => (CART_TOKEN.test(token) ? call<SharedCart | null>('shared_cart_get', token) : null);

export const decideCart = (b: Record<string, unknown>): Promise<SharedCart> =>
  call<SharedCart>('shared_cart_decide', str(b.token, 64) ?? '', b.approve === true, str(b.name, 120) ?? '', str(b.note, 1000) ?? '');
