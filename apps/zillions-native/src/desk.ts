// The staff desk model, as the server describes each staff page (site: src/features/mobile/desk.ts; a unit test compares
// the two type blocks). Pure TypeScript, no React Native import, so it runs under node --test.
import type { Block } from './blocks.ts';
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


/** A row matches the search text when every word is in its title, detail or search text (case folded). */
export function matches(r: DRow, q: string): boolean {
  const seen = `${r.title} ${r.detail ?? ''} ${r.trailing ?? ''}`, hay = `${seen} ${plainDates(seen)} ${r.search ?? ''}`.toLowerCase();
  return q.toLowerCase().split(/\s+/).filter(Boolean).every((w) => hay.includes(w));
}

/** The blocks as lines of the page: cards and forms that follow each other are one line (they stand side by side where there is room). */
export function besides(blocks: readonly DBlock[]): DBlock[][] {
  const box = (b: DBlock) => b.t === 'card' || b.t === 'form';
  const out: DBlock[][] = [];
  for (const b of blocks) { const last = out[out.length - 1]; if (last && box(b) && box(last[0]!)) last.push(b); else out.push([b]); }
  return out;
}

/** The React keys of the parts of a page: what a part is, never its place. The page is read again every few seconds, and with its place as the key a
 *  line that came in above an open form closed it, or left the typed words in the form of another record. */
export function blockKeys(blocks: readonly DBlock[]): string[] {
  const seen = new Map<string, number>();
  return blocks.map((b) => {
    const k = b.t === 'form' ? `form:${b.act.action}:${b.act.label}:${JSON.stringify(b.act.fields ?? {})}` : 'title' in b && b.title ? `${b.t}:${b.title.replace(/\s*\(\d+\)/, '')}` : b.t;   // a count in a title moves, the block stays
    const n = seen.get(k) ?? 0;
    seen.set(k, n + 1);
    return n ? `${k}#${n}` : k;
  });
}

/** What is missing from a form: the labels of required fields left empty and required ticks not set (the site lists them beside the send button). */
/** The number pad of a desk field. The decimal pad has no minus key, so a field that asks for a minus number gets the
 *  punctuation pad (iPhone) and no inputMode, which would put the decimal pad back. */
export function numberKeys(label: string): { keyboardType: 'numbers-and-punctuation' } | { keyboardType: 'decimal-pad'; inputMode: 'decimal' } {
  return /\bminus\b/i.test(label) ? { keyboardType: 'numbers-and-punctuation' } : { keyboardType: 'decimal-pad', inputMode: 'decimal' };
}

export function missing(inputs: DField[], values: Record<string, string>): string[] {
  return inputs.filter((f) => f.required && (f.kind === 'check' ? (values[f.name] ?? f.value) !== 'true' : !(values[f.name] ?? f.value ?? '').trim())).map((f) => f.label);
}

/** The fields an action sends: the fixed ones, then what was typed (a check is "true" or left out, as a form checkbox). */
export function actFields(a: DAct, values: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = { ...(a.fields ?? {}) };
  for (const f of a.inputs ?? []) {
    if (f.kind === 'file' || f.kind === 'photo') continue;   // a picked file travels as the file part, not as text
    const v = values[f.name] ?? f.value ?? '';
    if (f.kind === 'check') { if (v === 'true') out[f.name] = 'on'; } else if (v !== '') out[f.name] = v;
  }
  return out;
}

/** A site path in the app, with its query: the one place an address becomes (path, query) for the desk call. */
export function deskAddress(path: string, query?: Record<string, string>): string {
  const q = Object.entries(query ?? {}).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&');
  return q ? `${path}${path.includes('?') ? '&' : '?'}${q}` : path;
}

/** The API address of a file a staff page links to (GET /staff/file): the name and its query. The token is sent as a header, never in the address. */
export function fileAddress(name: string, query?: Record<string, string>): string {
  const q = [['name', name], ...Object.entries(query ?? {})].map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&');
  return `/staff/file?${q}`;
}
const EXT: Record<string, string> = { 'application/pdf': 'pdf', 'text/csv': 'csv', 'image/png': 'png', 'image/jpeg': 'jpg', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx' };
/** The name to save a download under: the server's own filename when it sent one, else the link's label with the type's extension. Safe for the cache folder. */
export function fileNameFrom(headers: Record<string, string>, fallback: string): string {
  const get = (k: string) => Object.entries(headers).find(([h]) => h.toLowerCase() === k)?.[1] ?? '';
  const named = /filename="?([^";]+)"?/i.exec(get('content-disposition'))?.[1];
  const type = get('content-type').split(';')[0]!.trim().toLowerCase();
  const base = (named ?? (EXT[type] && !fallback.toLowerCase().endsWith(`.${EXT[type]}`) ? `${fallback}.${EXT[type]}` : fallback)).replace(/[^\w.-]+/g, '-').replace(/^[-.]+/, '').slice(0, 80);
  return base || 'file';
}

/** A file picked on the phone, kept in the form's values as JSON so one text map holds every input. */
export interface PickedFile { uri: string; name: string; type: string }
export const packFile = (f: PickedFile): string => JSON.stringify(f);
export function pickedOf(v: string | undefined): PickedFile | null {
  try {
    const o = JSON.parse(v ?? '') as Partial<PickedFile>;
    return o && typeof o.uri === 'string' && typeof o.name === 'string' && typeof o.type === 'string' ? { uri: o.uri, name: o.name, type: o.type } : null;
  } catch { return null; }
}
/** The one file an action sends: the value of its first file or photo input. */
export function fileOf(a: DAct, values: Record<string, string>): PickedFile | null {
  const f = (a.inputs ?? []).find((i) => i.kind === 'file' || i.kind === 'photo');
  return f ? pickedOf(values[f.name]) : null;
}

/** The words on a button that opens a sheet: it opens the fields, so it never says it saves yet. */
export function openLabel(a: Pick<DAct, 'label' | 'inputs'>): string {
  if (!a.inputs?.length) return a.label;
  if (/^Save(?: the edit)?$/.test(a.label)) return 'Edit';
  if (a.label === 'Save the draft') return 'Write the quote';
  return a.label.replace(/^Save my /, 'Change my ').replace(/^Save the /, 'Edit the ').replace(/^Save /, 'Edit ');
}
/** Plain words as a label starts them: "in production" to "In production"; codes, emails and names stay as they are. */
export const startCase = (s: string): string => (/^[a-z][a-z' -]*$/.test(s) ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** Words as a person reads them: a date the server wrote as 2026-12-24 is "Dec 24, 2026" and a month 2026-12 is "Dec 2026". A date inside a name or an address stays. */
export const plainDates = (s: string): string => s.replace(/(^|[\s(])(\d{4})-(0[1-9]|1[0-2])(?:-(\d{2}))?(?=$|[\s),.:;])/g, (_, a: string, y: string, m: string, d?: string) => `${a}${MONTHS[Number(m) - 1]}${d ? ` ${Number(d)},` : ''} ${y}`);
/** What a list with nothing in it says: a short heading, and the rest (or all of a long sentence) as reading text under it. */
export function emptyWords(s: string): { title?: string; body?: string } {
  const [first, rest] = [/^[^.]*\.?/.exec(s)![0].trim(), s.slice(/^[^.]*\.?/.exec(s)![0].length).trim()];
  return first.length > 36 ? { body: s } : { title: first.replace(/\.$/, ''), body: rest || undefined };
}
