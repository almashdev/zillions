// What the lead pages of the site and the app share: the shape of a lead, its words, the first line of a quote from what was asked,
// and which call script fits.
import { clockTo } from "@almash/kit/time";
import type { Heat } from "./today";
export interface Lead { id: string; created_at: string; kind: string; status: string; source: string; name: string | null; email: string | null; phone: string | null; message: string | null; detail: Record<string, unknown>;
  owner_id: string | null; owner_name: string | null; last_contact_at: string | null; next_step: string | null; next_on: string | null; heat: Heat; value_cents: number | null; notes?: Array<{ at: string; note: string; by: string | null }>;
  source_label?: string | null; source_detail?: { source?: string; medium?: string; campaign?: string; term?: string; referrer?: string; landing?: string }; repeat_of?: string | null; repeat_of_name?: string | null;
  /** a form they began and did not send, in words; and the contacts typed into forms */ unfinished?: string | null; typed?: Array<{ form: string; about: string | null; at: string; sent: boolean }>;
  repeats?: Array<{ id: string; at: string; kind: string; source_label: string | null }>;
  /** whose turn it is, until when who took it makes contact, and who answers it now (0235) */
  held?: { name: string; mine: boolean; until: string } | null; claim_until?: string | null; answering?: { name: string; mine: boolean; since: string } | null }
/** Whose turn a lead is, in one line, for the site and the app. Null when it is open to everybody. */
export const turnWords = (l: Pick<Lead, 'held' | 'claim_until' | 'owner_id'>, me: string): string | null =>
  l.held ? (l.held.mine ? `This lead is yours first until ${clockTo(l.held.until)} Take it, or pass it on.` : `Held for ${l.held.name} until ${clockTo(l.held.until)} After that it is open.`)
    : l.claim_until && l.owner_id === me ? `Make contact until ${clockTo(l.claim_until)} After that a colleague may take it.` : null;
/** Somebody else answers it now. */
export const answeringWords = (l: Pick<Lead, 'answering'>): string | null => (l.answering && !l.answering.mine ? `${l.answering.name} is answering this lead since ${clockTo(l.answering.since)} One person answers, so please wait.` : null);
/** A number this role sees in part only (0236). */
export const phoneHidden = (p: string | null | undefined): boolean => !!p && p.includes('\u2022');
export const KIND: Record<string, string> = { quote: "Quote request", contact: "Contact", supplier: "Print shop", partner: "Partner", game: "Discount game", checkout: "Checkout" };
/** What kind of lead it is, in words: a form that was not sent says so. */
export const kindWords = (l: { kind: string; unfinished?: string | null }) => (l.unfinished ? `Unfinished ${l.unfinished}` : (KIND[l.kind] ?? l.kind));
/** What staff read on such a lead. */
export const unfinishedWords = (form: string, page?: string | null) => `They left their contact in the ${form}${page ? ` on ${page}` : ""} and did not send it. Reach out once: say who you are, ask if something was unclear, and offer to finish it with them.`;
/** "To work" is every new or contacted lead, hottest first. The other lists are newest first. */
export const LEAD_FILTERS: ReadonlyArray<readonly [status: string, label: string]> = [["open", "To work"], ["unowned", "No owner"], ["due", "Follow up now"], ["new", "New"], ["contacted", "Contacted"], ["won", "Won"], ["lost", "Lost"], ["all", "All"]];
export const leadFilter = (v: string | null | undefined) => (LEAD_FILTERS.some(([k]) => k === v) ? v! : "open");
export const OUTCOMES = [["reached", "Spoke with them"], ["voicemail", "Left a voicemail"], ["no_answer", "No answer"], ["wrong_number", "Wrong number"]] as const;

export interface Script { kind: string; code: string; title: string; body: { for?: string[]; steps?: string[]; answer?: string; sort?: number } }
export interface Reply { id: string; title: string; body: string; about: string }
export interface Replies { replies: Reply[]; scripts: Script[] }
/** The scripts for this kind of lead, the closest first, and the quick answers. */
export function scriptsFor(scripts: Script[], kind: string): { talk: Script[]; answers: Script[] } {
  const by = (a: Script, b: Script) => (a.body.sort ?? 99) - (b.body.sort ?? 99);
  const talk = scripts.filter((s) => s.kind === "situation").sort(by), fit = talk.filter((s) => s.body.for?.includes(kind));
  return { talk: fit.length ? fit : talk, answers: scripts.filter((s) => s.kind === "faq").sort(by) };
}
/** Puts the person's first name and the order number in a saved reply. */
export const fillReply = (body: string, name: string | null, number?: string | null) => body.replaceAll("{name}", (name ?? "").trim().split(/\s+/)[0] || "there").replaceAll("{number}", number ?? "").replace(/ {2,}/g, " ");

const METHODS = ["screen_print", "embroidery", "dtf", "dtg"];
/** The first line of a quote, from what the person asked for on the site. The price stays empty: staff set it. */
export function askedLine(detail: Record<string, unknown>): { description: string; print_method: string; quantity: string } | null {
  const w = (v: unknown) => (typeof v === "string" ? v.replace(/_/g, " ").trim() : "");
  const product = w(detail.product_type), where = Array.isArray(detail.locations) ? detail.locations.map(w).filter(Boolean).join(" and ") : "";
  if (!product && !detail.quantity) return null;
  const text = [product || "Item", where && `print on ${where}`].filter(Boolean).join(", ");
  return { description: text.charAt(0).toUpperCase() + text.slice(1), print_method: METHODS.includes(String(detail.method)) ? String(detail.method) : "screen_print", quantity: typeof detail.quantity === "number" ? String(detail.quantity) : "" };
}
/** (416) 555-0123 from +14165550123; any other number as it is. */
export const phoneWords = (p: string | null) => { const m = /^\+?1?(\d{3})(\d{3})(\d{4})$/.exec((p ?? "").replace(/[\s().-]/g, "")); return m ? `(${m[1]}) ${m[2]}-${m[3]}` : (p ?? ""); };
/** What was asked, as label and value: no empty values, lists as words. */
export const askedRows = (detail: Record<string, unknown>): Array<[string, string]> => Object.entries(detail).flatMap(([k, v]): Array<[string, string]> => {
  const text = Array.isArray(v) ? v.filter((x) => typeof x === "string" || typeof x === "number").join(", ") : typeof v === "object" ? "" : String(v ?? "");
  if (!text || k === "ref" || k === "form") return [];   // the form of an unfinished lead is its kind
  const label = k.replace(/_cents$/, "").replace(/_/g, " ");
  return [[label.charAt(0).toUpperCase() + label.slice(1), k.endsWith("_cents") ? `$${(Number(v) / 100).toFixed(2)}` : text.replace(/_/g, " ").replace(/\b(dtf|dtg)\b/g, (x) => x.toUpperCase())]];
});

/** Answering a request by email (0212): a request that was sent, is open and has an address. An application has its own page. */
export const canAnswer = (l: Pick<Lead, 'status' | 'kind' | 'source' | 'email'>): boolean => (l.status === 'new' || l.status === 'contacted') && !['supplier', 'partner'].includes(l.kind) && l.source !== 'unfinished_form' && !!l.email;
export const ANSWER = { ask: 'What you need to know (they read it)', by: 'Answer by (optional)', why: 'Why not (they read it)', sure: 'Decline this request? They get the reason by email and the lead closes.' };
/** The email box of an order and of a customer. */
export const EMAIL_LABEL = 'Message (signed with your first name)';
/** Beside a box that writes to somebody with a phone number. A hint, never a stop: the box works without a call. */
export const callFirst = (phone: string): string => `Can you call first?${phoneHidden(phone) ? '' : ` ${phoneWords(phone)}.`} A call settles most questions at once. Then write what you agreed.`;
/** A lead somebody called already needs no hint. */
export const wasCalled = (notes: Array<{ note: string }> | null | undefined): boolean => (notes ?? []).some((n) => n.note.startsWith('Call: '));
