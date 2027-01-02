// Print shops to write to (0236): the words of the list and of one shop, for the site and the app.
export type ProspectStatus = "new" | "written" | "followed_up" | "answered" | "applied" | "joined" | "not_a_fit" | "stopped";
export const PROSPECT_STATUS: Record<ProspectStatus, string> = { new: "To write to", written: "Written to", followed_up: "Followed up", answered: "Answered", applied: "Applied", joined: "With us", not_a_fit: "Not a fit", stopped: "Asked us to stop" };
export const PROSPECT_TONE: Record<ProspectStatus, string> = { new: "queued", written: "contacted", followed_up: "contacted", answered: "ok", applied: "ok", joined: "ok", not_a_fit: "withdrawn", stopped: "lost" };
export interface ProspectRow { id: string; name: string; city: string | null; province: string | null; status: ProspectStatus; email: string; created_at: string; last_at: string | null; follow: boolean }
export interface ProspectList { counts: Partial<Record<ProspectStatus, number>>; rows: ProspectRow[] }
export interface Prospect extends ProspectRow {
  email_source: string; relevance: string; phone: string | null; methods: string[]; notes: string | null; why: string | null; subject: string | null; body: string | null; shop_id: string | null; added_by: string | null; mailing_address: string | null;
  next: { n: 1 | 2 | null; why?: string; from?: string }; seal: string | null; template: { subject: string; body: string } | null;
  messages: Array<{ n: number; subject: string; body: string; at: string; by: string | null; state: string }>;
}
export const MAIL_STATE: Record<string, string> = { queued: "waits to leave", sent: "sent", failed: "could not be sent", suppressed: "held back" };
export const LAW = "We may write to an address a shop publishes itself, about the work it does, when the page does not say no. Each email has our address and a link to stop.";
