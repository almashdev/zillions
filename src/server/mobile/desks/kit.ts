import 'server-only';
import { door, type Staff } from '../../session';
import { dayClock } from '@/lib/clock';
import type { DAct, DBlock, DField, Desk, DRow, Tone } from '@/features/mobile/desk';

// Small helpers for the desk builders: a door read that answers null when the role may not read it (as the site's
// read()), the site's own money and time words, and the shapes of rows and actions.
export { cad } from '@/features/orders/OrderSummary';
export const when = (iso: string | null | undefined) => (iso ? dayClock(iso) : '');
/** The same time as the last words of a sentence: "p.m." already ends it. */
export const whenEnd = (iso: string | null | undefined) => when(iso).replace(/\.?$/, '.');
export type { Staff };

export interface DeskCtx { staff: Staff; segs: string[]; query: URLSearchParams; path: string }
export type Builder = (c: DeskCtx) => Promise<Desk | null>;

export async function read<T>(staff: Staff, kind: 'staff_read' | 'admin_read', name: string, p: Record<string, unknown> = {}): Promise<T | null> {
  try { return await door<T>(staff, kind, name, p); } catch (e) { if ((e as { code?: string }).code === '42501') return null; throw e; }
}

/** The page for a role that may not see it (the site's pages say the same in plain words, or answer 404). */
export const closed = (path: string, title: string): Desk => ({ path, title, blocks: [{ t: 'text', text: 'This page is not available for your role.', quiet: true }] });

export const text = (t: string, quiet = false, tone?: Tone): DBlock => ({ t: 'text', text: t, quiet, tone });
export const input = (name: string, label: string, o: Partial<DField> = {}): DField => ({ name, label, kind: 'text', ...o });
/** The quiet edit: On is the default, Off sends no email about this change. */
export const TELL: DField = { name: 'tell', label: 'Tell the customer by email', kind: 'select', value: 'on', options: [{ value: 'on', label: 'On' }, { value: 'off', label: 'Off' }] };
export const act = (action: string, label: string, o: Partial<DAct> = {}): DAct => ({ action, label, ...o });
export const row = (id: string, title: string, o: Partial<DRow> = {}): DRow => ({ id, title, ...o });
export const join = (...p: Array<string | null | undefined | false>) => p.filter(Boolean).join(', ');
/** Parts that hold something as sentences: one full stop after each, none after an empty one. */
export const sentences = (...p: Array<string | null | undefined | false>) => p.map((x) => (x || '').trim()).filter(Boolean).map((x) => (/[.!?]$/.test(x) ? x : `${x}.`)).join(' ');
/** A number with its word: "1 lesson", "3 lessons". */
export const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-CA')} ${n === 1 ? one : many}`;
/** The status words and tones the site's badges use. */
export function tone(status: string): Tone {
  if (['paid', 'ok', 'delivered', 'won', 'approved', 'verified', 'posted', 'shipped', 'final', 'signed', 'done', 'active'].includes(status)) return 'ok';
  if (['failed', 'error', 'late', 'urgent', 'lost', 'rejected', 'declined', 'blocking', 'refunded', 'cancelled', 'overdue'].includes(status)) return 'bad';
  if (['held', 'queued', 'new', 'waiting', 'draft', 'warning', 'pending', 'in_production', 'contacted'].includes(status)) return 'warn';
  return 'accent';
}
export const words = (s: string) => s.replace(/_/g, ' ');
export const startCase = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const num = (v: unknown) => String(Number(v) || 0);
