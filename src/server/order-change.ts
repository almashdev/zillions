import 'server-only';
import { call } from './db';
import { door, type Staff } from './session';
import { siteData } from './settings';
import { str } from './http';
import { priceLine } from '@/lib/pricing/line';
import { bySize } from '@/lib/sizes';
import type { ChangeLine, ChangeView } from '@/features/orders/change-words';
import type { PrintLocation, PrintMethod, Product, SpeedTier } from '@/types/database';
import type { PrintSize } from '@/lib/pricing/types';

// A change to a confirmed order (db/migrations/0234_order_changes.sql). The database keeps every rule; the one thing done here is the price of a
// catalogue line for its new sizes, from the same engine as the cart. Nothing the browser or the app says about money is read.
interface Row { item: string; product_id: string | null; name: string; color: string; sizes: Record<string, number>; quantity: number; print_method: PrintMethod; locations: PrintLocation[]; specs: Record<string, unknown> }
type Wanted = { sizes?: Record<string, number>; quantity?: number };
type Answer = { ok: boolean; message: string; diff_cents?: number; said?: string[] };
export class ChangeProblem extends Error {}

const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
const productOf = async (id: string | null) => (id ? (await call<{ product: Product } | null>('product_get', id))?.product ?? null : null);
const variantOf = (p: Product | null, color: string) => p?.variants.find((v) => v.color === color) ?? p?.variants[0];

/** The lines of the form: each item with the sizes it comes in. */
export async function changeLines(rows: Row[]): Promise<ChangeLine[]> {
  return Promise.all(rows.map(async (r) => {
    const offered = Object.keys(r.sizes).length ? [...new Set([...(variantOf(await productOf(r.product_id), r.color)?.sizes ?? []), ...Object.keys(r.sizes)])].sort(bySize) : [];
    return { item: r.item, name: r.name, color: r.color, sizes: r.sizes, quantity: r.quantity, offered };
  }));
}

/** The changed lines with their new price. */
async function priced(rows: Row[], wanted: Map<string, Wanted>): Promise<Array<Record<string, unknown>>> {
  await siteData();   // the price tables of today
  const out: Array<Record<string, unknown>> = [];
  for (const r of rows) {
    const w = wanted.get(r.item);
    if (!w) continue;
    const sized = Object.keys(r.sizes).length > 0;
    const sizes = sized ? Object.fromEntries(Object.entries(w.sizes ?? r.sizes).filter(([, n]) => n > 0)) : {};
    const quantity = sized ? Object.values(sizes).reduce((a, n) => a + n, 0) : w.quantity ?? r.quantity;
    if (quantity < 1) throw new ChangeProblem(`Write how many pieces of ${r.name} you need. To leave an item out, write to us.`);
    if (quantity === r.quantity && JSON.stringify(Object.entries(sizes).sort()) === JSON.stringify(Object.entries(r.sizes).sort())) continue;
    if (!r.product_id) { out.push({ item: r.item, sizes, quantity }); continue; }   // a line of a quote: its price for each piece is agreed, the database works it out
    const product = await productOf(r.product_id), v = variantOf(product, r.color);
    if (!product || !v) throw new ChangeProblem(`${r.name} is not in our catalogue any more, so write to us to change it.`);
    const not = Object.keys(sizes).find((s) => v.sizes.length && !v.sizes.includes(s) && !(s in r.sizes));
    if (not) throw new ChangeProblem(`${r.name} does not come in size ${not}.`);
    const s = r.specs;
    const p = priceLine(product, { color: r.color, sizes, printMethod: r.print_method, locations: r.locations, printSize: (str(s.print_size, 10) ?? 'medium') as PrintSize, colorCount: num(s.color_count), stitchCount: num(s.stitch_count), threadColors: num(s.thread_colors),
      speedTier: (str(s.speed_tier, 10) ?? 'standard') as SpeedTier, setupPaid: Array.isArray(s.setup_done) ? s.setup_done.length : 0 });
    out.push({ item: r.item, sizes, quantity, garment_unit_cents: p.garmentUnitCents, decoration_unit_cents: p.decorationUnitCents, setup_cents: p.setupCents, size_extra_cents: p.sizeExtraCents });
  }
  return out;
}

const whole = (v: unknown): number | null => { const t = String(v ?? '').trim(); return t === '' ? 0 : /^\d{1,5}$/.test(t) ? Number(t) : null; };
/** What was typed, by item: s_<line>_<size> or q_<line> of a form, in the order of the lines. */
export function wantedOf(rows: Pick<Row, 'item' | 'sizes' | 'name'>[], f: Record<string, unknown>): Map<string, Wanted> {
  const out = new Map<string, Wanted>();
  rows.forEach((r, i) => {
    if (Object.keys(r.sizes).length === 0) {
      if (f[`q_${i}`] === undefined) return;
      const n = whole(f[`q_${i}`]);
      if (n === null) throw new ChangeProblem(`Write the pieces of ${r.name} as a whole number.`);
      out.set(r.item, { quantity: n });
      return;
    }
    const keys = Object.keys(f).filter((k) => k.startsWith(`s_${i}_`));
    if (keys.length === 0) return;
    const sizes: Record<string, number> = {};
    for (const k of keys) {
      const size = k.slice(`s_${i}_`.length), n = whole(f[k]);
      if (n === null) throw new ChangeProblem(`Write the pieces of ${r.name} in ${size} as a whole number.`);
      if (/^[A-Za-z0-9 /-]{1,12}$/.test(size)) sizes[size] = n;
    }
    out.set(r.item, { sizes });
  });
  return out;
}
const ADDRESS = ['line1', 'line2', 'city', 'province', 'postal_code'] as const;
/** The address, when the form had one. */
const addressOf = (f: Record<string, unknown>) => (typeof f.line1 === 'string' ? Object.fromEntries(ADDRESS.map((k) => [k, str(f[k], 200) ?? ''])) : undefined);
async function question(rows: Row[], f: Record<string, unknown>) {
  return { lines: await priced(rows, wantedOf(rows, f)), address: addressOf(f), needed_by: str(f.needed_by, 10) ?? '', note: str(f.note, 1000) ?? '' };
}

/** The customer, by the link of the order. */
export async function customerChange(token: string, f: Record<string, unknown>): Promise<Answer> {
  const what = str(f.step, 10) ?? '';   // `do` is the app's word for the whole call
  const answer = (p: Record<string, unknown>) => call<Answer>('order_change_customer', token, p);
  if (what === 'price' || what === 'ask') {
    const rows = await call<Row[]>('order_change_lines_of', token);
    return answer({ do: what, ...(await question(rows, f)) });
  }
  if (!['accept', 'decline', 'withdraw'].includes(what)) throw new ChangeProblem('That action is not available.');
  return answer({ do: what, change: str(f.change, 40) ?? null, reason: str(f.reason, 500) ?? '' });
}
export async function customerChangeView(token: string): Promise<{ view: ChangeView; lines: ChangeLine[] }> {
  const view = await call<ChangeView>('order_change_customer', token, { do: 'view' });
  const ask = !view.stop && !view.open;
  return { view, lines: ask ? await changeLines(await call<Row[]>('order_change_lines_of', token)) : [] };
}

/** The team, through the door. */
export async function staffChange(staff: Staff, f: Record<string, unknown>): Promise<Answer> {
  const id = str(f.id, 40) ?? '', what = str(f.do, 10) ?? '';
  if (!/^[0-9a-f-]{36}$/.test(id)) throw new ChangeProblem('That order does not exist.');
  const rest = what === 'price' || what === 'ask' ? await question(await door<Row[]>(staff, 'staff_read', 'order_change_lines', { id }), f) : { change: str(f.change, 40) ?? null, reason: str(f.reason, 500) ?? '' };
  return door<Answer & Record<string, unknown>>(staff, 'staff_do', 'order_change', { id, do: what, ...rest });
}
export const staffChangeLines = async (staff: Staff, id: string): Promise<ChangeLine[]> => changeLines(await door<Row[]>(staff, 'staff_read', 'order_change_lines', { id }));
