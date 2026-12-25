/** The fields of the checkout, and what they open with: what was typed on this tab, else what we know of the signed-in customer. */
export const EMPTY = { name: "", email: "", phone: "", line1: "", line2: "", city: "", province: "ON", postal_code: "", notes: "", promoCode: "" };
export type Fields = typeof EMPTY;
/** The profile, and where the last paid order went. */
export interface Known { email: string; name: string | null; phone: string | null; address: { line1?: string; line2?: string | null; city?: string; province?: string; postal_code?: string } | null }

export const filled = (k: Known | null): Fields => !k ? EMPTY : { ...EMPTY, name: k.name ?? "", email: k.email, phone: k.phone ?? "", line1: k.address?.line1 ?? "", line2: k.address?.line2 ?? "",
  city: k.address?.city ?? "", province: k.address?.province ?? EMPTY.province, postal_code: k.address?.postal_code ?? "" };

export const keepDraft = (f: Fields, k: Known | null): string => JSON.stringify({ who: k?.email ?? "", f });

interface Draft { who?: string; f?: Partial<Fields> }
const parse = (kept: string | null): Draft | null => { try { return kept ? (JSON.parse(kept) as Draft) : null; } catch { return null; } };

/** A draft belongs to the person who typed it: after a sign-out or a change of account it is dropped. Typed before signing in, it goes over
 *  what we know, field by field, and the address as a whole. */
export function openDraft(kept: string | null, k: Known | null): Fields {
  const known = filled(k);
  const d = parse(kept);
  if (!d?.f) return known;
  if (d.who === (k?.email ?? "")) return { ...known, ...d.f };
  if (d.who) return known;
  const t = { ...EMPTY, ...d.f }, own = !!(t.line1 || t.city || t.postal_code);
  return { name: t.name || known.name, email: t.email || known.email, phone: t.phone || known.phone, notes: t.notes, promoCode: t.promoCode,
    ...(({ line1, line2, city, province, postal_code }) => ({ line1, line2, city, province, postal_code }))(own ? t : known) };
}
