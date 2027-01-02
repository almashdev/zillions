// The staff desk model (REQ-094): the server describes each staff page as data, the app draws it with the kit's list, row,
// sheet and field. Pure types, no server or database import. apps/zillions-native/src/desk.ts holds the same types
// (a unit test compares the two blocks between the markers).
import type { Block } from './blocks';
// desk-types:begin
export type Tone = 'ok' | 'warn' | 'bad' | 'accent';
export interface Opt { value: string; label: string }
export interface DField { name: string; label: string; kind: 'text' | 'long' | 'number' | 'date' | 'email' | 'select' | 'check' | 'photo' | 'file' | 'rows'; required?: boolean; value?: string; options?: Opt[]; hint?: string; max?: number; cols?: DField[] }
/** One door action (or server action) with its fixed fields and the inputs the person fills in. */
/** `go` opens the page the action made (its answer carries `path`); `money` marks a step the hub must confirm. */
export interface DAct { action: string; label: string; fields?: Record<string, string>; inputs?: DField[]; done?: string; confirm?: string; quiet?: boolean; money?: boolean; go?: boolean }
export interface DRow { id: string; title: string; detail?: string; trailing?: string; badge?: { text: string; tone: Tone }; path?: string; acts?: DAct[]; search?: string; /** a public picture on the site's own address, drawn at the left */ image?: string }
export interface DLink { label: string; path?: string; url?: string; file?: string; query?: Record<string, string> }
export type DBlock =
  | { t: 'search'; label: string; path: string; param: string; value: string }
  | { t: 'tiles'; items: Array<{ k: string; v: string; sub?: string; path?: string; warn?: boolean }> }
  | { t: 'card'; title: string; tone?: 'next'; blocks: DBlock[] }
  | { t: 'text'; text: string; quiet?: boolean; tone?: Tone }
  /** words with headings, lists and pictures (a guide, a lesson), drawn like a page of the site */
  | { t: 'page'; blocks: Block[] }
  | { t: 'kv'; rows: string[][] }
  | { t: 'list'; title?: string; search?: boolean; empty: string; rows: DRow[]; filters?: Array<{ label: string; path: string; on?: boolean }> }
  | { t: 'form'; title?: string; act: DAct }
  | { t: 'buttons'; acts: DAct[] }
  | { t: 'links'; items: DLink[] }
  | { t: 'table'; head: string[]; rows: string[][] }
  /** the Live map: the answer of GET /staff/live-map, which the app then keeps new by itself */
  | { t: 'map'; data: unknown }
  /** the form of Report a bug */
  | { t: 'bug' }
  | { t: 'thread'; title?: string; lines: Array<{ who: string; text: string; at: string; mine?: boolean }>; reply?: DAct };
export interface Desk { path: string; title: string; kicker?: string; purpose?: string; live?: string[]; up?: string; blocks: DBlock[]; chips?: Array<{ label: string; path: string; on?: boolean }> }
// desk-types:end

/** The staff menu by role: one list for the app's Menu tab (the same list as the site's header, src/features/staff/nav.ts). */
export interface StaffMe { id: string; name: string; role: string; nav: Array<{ path: string; label: string }>; work: Array<{ path: string; label: string }>; money_ok: boolean; hub_ok: boolean }

/** The work shortcuts of each function: what the Work tab opens first. */
export function workFor(role: string): Array<{ path: string; label: string }> {
  const m: Record<string, Array<[string, string]>> = {
    sales: [['/staff/leads', 'Leads'], ['/staff/quotes', 'Quotes'], ['/staff/customers', 'Customers'], ['/staff/inbox', 'Inbox'], ['/staff/partners', 'Partners']],
    support: [['/staff/inbox', 'Inbox'], ['/staff/orders', 'Orders'], ['/staff/claims', 'Problems'], ['/staff/customers', 'Customers'], ['/staff/disputes', 'Disputes']],
    production: [['/staff/fulfilment', 'Fulfilment'], ['/staff/orders', 'Orders'], ['/staff/blanks', 'Blanks'], ['/staff/print-shops', 'Print shops'], ['/staff/claims', 'Problems']],
    finance: [['/staff/invoices', 'Invoices'], ['/staff/money', 'Money'], ['/staff/payouts', 'Payouts'], ['/staff/accounting', 'Accounting'], ['/staff/investors', 'Investors']],
    admin: [['/staff/orders', 'Orders'], ['/staff/leads', 'Leads'], ['/staff/money', 'Money'], ['/staff/payouts', 'Payouts'], ['/staff/print-shops', 'Print shops']]
  };
  return (m[role] ?? m.support!).map(([path, label]) => ({ path, label }));
}

const TIDY = new Set(['title', 'detail', 'text', 'purpose', 'kicker', 'sub']);
/** The words a person reads, put right in one place: a sentence built from parts never shows two full stops ("3:31 p.m..") or starts with one. */
export const tidyWords = (s: string): string => s.replace(/(?<!\.)\.\.(?!\.)/g, '.').replace(/^[.,]\s+/, '');
export function tidyDesk<T>(v: T): T {
  if (Array.isArray(v)) return v.map(tidyDesk) as T;
  if (!v || typeof v !== 'object' || (v as { t?: string }).t === 'page') return v;   // a page is runs of words: a run may start with a comma
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === 'fields' || k === 'inputs' ? x : typeof x === 'string' && TIDY.has(k) ? tidyWords(x) : tidyDesk(x)])) as T;
}
