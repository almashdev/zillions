import { mergeFields, toBlocks, type Block } from "@almash/kit/esign";

// The texts of Admin, Agreements and fees: the site's page and the app's desk read them the same way.
export interface AgreementField { name: string; label: string; sample: string }
export interface AgreementRow { kind: string; about: string; title: string; version: number; published_at: string; draft: boolean; waiting: number | null }
export interface AgreementPage {
  kind: string; about: string; fields: AgreementField[]; notice_days: number; first_day: string; shops: string[] | null; waiting: Array<{ shop_id: string; name: string; sign_by: string; late: boolean }> | null;
  draft: { title: string; body: string; summary: string; sign_by: string | null; saved_at: string; saved_by: string | null; seal: string } | null;
  versions: Array<{ version: number; title: string; body: string; summary: string | null; published_at: string; published_by: string | null; signed: number }>;
}
export interface ShopFees {
  notice_days: number; first_day: string; today: string; platform_fee: number; payout_days: number; stores: Array<{ id: string; name: string; fee: number }>; shops: number;
  changes: Array<{ id: string; what: "platform_fee" | "payout_days"; store: string | null; was: string; value: string; starts_on: string; note: string; told: number; by: string | null; state: "planned" | "started" | "called off" }>;
}
export const FEE_NAME = { platform_fee: "Platform fee", payout_days: "Days to a payout" } as const;
export const token = (name: string) => `{{${name}}}`;

/** Fields an agreement needs that are not in the text, and names in it that are no field. The database checks the same before it publishes. */
export function fieldsWrong(fields: AgreementField[], body: string): { missing: AgreementField[]; unknown: string[] } {
  const have = new Set([...body.matchAll(/\{\{\s*([A-Za-z][A-Za-z0-9_]*)\s*\}\}/g)].map((m) => m[1]!));
  return { missing: fields.filter((f) => !have.has(f.name)), unknown: [...have].filter((n) => !fields.some((f) => f.name === n)) };
}
/** The text with made-up values, as a signer reads it; null while a name in it is no field. */
export function sampleBlocks(fields: AgreementField[], body: string): Block[] | null {
  try { return toBlocks(mergeFields(body, Object.fromEntries(fields.map((f) => [f.name, f.sample])))); } catch { return null; }
}
