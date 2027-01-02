// The documents of a print shop (0235): the same words on the site and in the app, for the shop and for staff.
export interface ShopDocument { id: string; kind: string; title: string; status: "asked" | "review" | "approved" | "returned" | "replaced" | "ended"; file: boolean; filename: string | null; bytes: number | null; expires_on: string | null; note: string | null; reason: string | null; sent_at: string | null; decided_at: string | null; decided_by?: string | null; created_at: string }
export const DOCUMENT_KINDS: Record<string, string> = { insurance: "Proof of insurance", tax_form: "Tax form", registration: "Business registration", licence: "Licence", other: "Another document" };
export const DOCUMENT_STATUS: Record<ShopDocument["status"], string> = { asked: "Please send", review: "We are checking it", approved: "Approved", returned: "Send again", replaced: "Replaced", ended: "Ended" };
/** The same for staff: who it waits for. */
export const DOCUMENT_STAFF: Record<ShopDocument["status"], string> = { ...DOCUMENT_STATUS, asked: "Asked for", review: "To check", returned: "Sent back" };
export const DOCUMENT_TONE: Record<ShopDocument["status"], string> = { asked: "queued", review: "contacted", approved: "ok", returned: "late", replaced: "withdrawn", ended: "late" };
export const DOCUMENT_ACCEPT = ".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg";
