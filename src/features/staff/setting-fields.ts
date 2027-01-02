import { typedMoney } from '@/lib/typed-money';
// The Settings page as plain fields (the site and the app draw the same ones): each value of a settings group becomes a switch, a
// number, money in dollars, a percentage, words or a list; only a table of values stays as text to edit. Field names are v0, v1 and
// so on in the order of the stored group, which travels with the form as `base`.
export type SettingKind = 'bool' | 'cents' | 'bps' | 'number' | 'text' | 'maybe' | 'list' | 'json';
export interface SettingField { name: string; path: [string] | [string, string]; label: string; kind: SettingKind; value: string; unit?: string }
type Json = Record<string, unknown>;
const plain = (v: unknown): v is Json => !!v && typeof v === 'object' && !Array.isArray(v);
const scalar = (v: unknown) => v === null || typeof v !== 'object';

const UNITS: Array<[RegExp, string]> = [[/_pct$/, '%'], [/_bps$/, '%'], [/_days$/, 'days'], [/_hours$/, 'hours'], [/_minutes$/, 'minutes'], [/_months$/, 'months'], [/_cents$/, '$']];
const label = (k: string) => { const w = k.replace(/_(pct|bps|cents)$/, '').replace(/^cents_per_/, 'value of ').replace(/[_-]+/g, ' ').toLowerCase().trim().replace(/\b(gsc|api|id|url|dtf|dtg|po|usd|gst|hst)\b/g, (x) => x.toUpperCase()); return w.charAt(0).toUpperCase() + w.slice(1); };
const kindOf = (group: string, k: string, v: unknown): SettingKind => typeof v === 'boolean' ? 'bool' : v === null ? 'maybe'
  : typeof v === 'number' ? (/_cents$|^cents_/.test(k) || group === 'bundles' ? 'cents' : /_bps$/.test(k) ? 'bps' : 'number') : typeof v === 'string' ? 'text' : Array.isArray(v) && v.every((x) => scalar(x) && x !== null) ? 'list' : 'json';
const show = (kind: SettingKind, v: unknown): string => kind === 'cents' ? (Number(v) / 100).toFixed(2) : kind === 'bps' ? String(Number(v) / 100) : kind === 'list' ? (v as unknown[]).join(', ') : kind === 'json' ? JSON.stringify(v, null, 2) : v === null ? '' : String(v);

export function settingFields(group: string, value: unknown): SettingField[] {
  if (!plain(value)) return [];
  const out: SettingField[] = [];
  const add = (path: SettingField['path'], text: string, v: unknown) => {
    const k = path[path.length - 1]!, kind = kindOf(group, k, v);
    const unit = kind === 'cents' ? '$' : UNITS.find(([r]) => r.test(k))?.[1];
    out.push({ name: `v${out.length}`, path, label: text, kind, value: show(kind, v), ...(unit ? { unit } : {}) });
  };
  for (const [k, v] of Object.entries(value)) {
    if (plain(v) && Object.keys(v).length && Object.values(v).every(scalar)) for (const [s, x] of Object.entries(v)) add([k, s], `${label(k)}: ${label(s).toLowerCase()}`, x);
    else add([k], label(k), v);
  }
  return out;
}

/** The group with the typed values in place, or the first field that cannot be read, in plain words. */
export function settingValue(group: string, base: unknown, typed: Record<string, unknown>): { ok: true; value: Json } | { ok: false; message: string } {
  if (!plain(base)) return { ok: false, message: 'That setting could not be read. Reload the page.' };
  const value = structuredClone(base);
  for (const f of settingFields(group, base)) {
    const raw = typeof typed[f.name] === 'string' ? (typed[f.name] as string) : '', t = raw.trim(), bare = typedMoney(t);
    let v: unknown;
    if (f.kind === 'bool') v = ['on', 'true', '1'].includes(t);
    else if (f.kind === 'text') v = raw.replace(/\r\n/g, '\n');
    else if (f.kind === 'maybe') v = t === '' ? null : /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : t;
    else if (f.kind === 'list') {
      const was = f.path.length === 1 ? base[f.path[0]] : (base[f.path[0]] as Json)[f.path[1]!];
      const parts = t.split(',').map((x) => x.trim()).filter(Boolean), numbers = (was as unknown[]).length > 0 && (was as unknown[]).every((x) => typeof x === 'number');
      if (numbers && parts.some((x) => !/^-?\d+(\.\d+)?$/.test(x))) return { ok: false, message: `${f.label}: give numbers with commas between them.` };
      v = numbers ? parts.map(Number) : parts;
    } else if (f.kind === 'json') { try { v = JSON.parse(t); } catch { return { ok: false, message: `${f.label}: the table could not be read. Check the brackets and quotes.` }; } }
    else {
      if (!/^-?\d+(\.\d+)?$/.test(bare)) return { ok: false, message: `${f.label}: give a number.` };
      v = f.kind === 'number' ? Number(bare) : Math.round(Number(bare) * 100);
    }
    if (f.path.length === 1) value[f.path[0]] = v; else (value[f.path[0]] as Json)[f.path[1]!] = v;
  }
  return { ok: true, value };
}

/** Where a settings group sits on the page. */
export const SETTING_AREAS: ReadonlyArray<{ label: string; keys: string[] }> = [
  { label: 'Prices and money', keys: ['pricing', 'bundles', 'shipping', 'currency', 'invoice', 'invoices', 'refunds', 'quote', 'money', 'ledger', 'finance_model', 'fee_audit', 'investors'] },
  { label: 'Orders and print shops', keys: ['order', 'proof', 'fulfilment', 'qc', 'claims', 'data_checks', 'sanmar', 'statements', 'shop_referral', 'white_label'] },
  { label: 'Customers and leads', keys: ['lead', 'digest', 'game', 'rewards', 'referral', 'partners', 'notify', 'texts', 'email', 'documents', 'gift_cards', 'meetings', 'recruit'] },
  { label: 'Site and search', keys: ['site', 'seo', 'social', 'careers', 'attest'] },
  { label: 'Staff and server', keys: ['staff_access', 'work_chats', 'ops', 'slow_pages'] }
];
/** The short name of a group: the words before the colon of its label. */
export const settingTitle = (text: string) => { const at = text.indexOf(':'); return at > 2 && at < 60 ? { title: text.slice(0, at), about: text.slice(at + 1).trim() } : { title: text, about: '' }; };
