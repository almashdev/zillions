import type { ShopAgreement, ShopFees } from "@/server/fulfilment";

// What a print shop reads about a change of its terms (0234), on the site and in the app.
export function feeWords(c: ShopFees["changes"][number], day: (d: string) => string): string {
  const what = c.what === "platform_fee" ? `The platform fee of your store goes from ${c.was} to ${c.value} on ${day(c.starts_on)}. Jobs that are with you keep the fee they have.`
    : `From ${day(c.starts_on)} a payout is sent ${c.value} after a job ships. It is ${c.was} now.`;
  return c.note ? `${what} ${c.note}` : what;
}
/** One line for the home screen, or null when nothing waits. */
export function termsNotice(a: ShopAgreement, f: ShopFees, documents: string[], day: (d: string) => string): { text: string; href: string; label: string } | null {
  if (a.waiting) return { text: `A new partner agreement is ready. ${a.waiting.late ? `It was due on ${day(a.waiting.sign_by)}.` : `Please sign by ${day(a.waiting.sign_by)}.`}`, href: "/shop/agreement", label: "Read and sign" };
  if (documents.length) return { text: `Please send: ${documents.join(", ")}.`, href: "/shop/documents", label: "Send it" };
  if (f.changes[0]) return { text: feeWords(f.changes[0], day), href: "/shop/agreement", label: "See what changes" };
  return null;
}
