"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { clearCache, dbMessage } from "./db";
import { currentStaff, door } from "./session";
import { ALLOWED, doneWords, onlyLook, prepareFields } from "./staff-allowed";
import { env } from "./env";
import { afterStaffAction } from "./airwallex";
import { safeFields } from "@/lib/client-ip";
import { requestHubCall } from "@almash/kit/comms";
import { addLeadEmail, sendLeadEmail, type LeadEmailResult } from "@almash/kit/email";
import { investorDeps } from "./investor";
import { ChangeProblem, staffChange } from "./order-change";

// Every staff write goes through the door as the signed-in person; the database decides and its refusal comes back in
// plain words (shown beside the button).
export interface ActionState { ok: boolean; message: string; /** nothing is saved yet: the form keeps what was typed */ look?: true }
export async function doorAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const staff = await currentStaff();
  if (!staff) redirect("/sso/start");
  const name = String(form.get("_action") ?? "");
  if (name === "order_change") {   // priced on the server first (src/server/order-change.ts)
    try { const r = await staffChange(staff, safeFields(form, 20_000)); revalidatePath("/", "layout"); return { ok: true, message: r.message, ...onlyLook(r) }; }
    catch (e) { return { ok: false, message: e instanceof ChangeProblem ? e.message : dbMessage(e) }; }
  }
  const kind = ALLOWED[name];
  if (!kind) return { ok: false, message: "That action is not available." };
  const p: Record<string, unknown> = safeFields(form, 100_000);
  const fixed = prepareFields(name, p, staff);
  if (!fixed.ok) return { ok: false, message: fixed.message };
  let r: unknown;
  try { r = await door(staff, kind, name, fixed.p); if (name === "store_set") clearCache("tenant_map"); await afterStaffAction(name, fixed.p); }
  catch (e) { return { ok: false, message: dbMessage(e) }; }
  if (name === "customer_remove") redirect("/staff/customers?removed=1");   // the page of that person is gone
  revalidatePath("/", "layout");   // the portals, and the public pages kept for five minutes
  return { ok: true, message: doneWords(r, String(form.get("_done") ?? "Saved.")), ...onlyLook(r) };
}

/** Call on the shared line (r44 port, kit 0.1.4): the call is placed in the Almash hub's browser phone from the shared
 *  number, never the staff member's own. The number is read on the server (Sales: only a lead they own). */
export async function callLead(_prev: ActionState, form: FormData): Promise<ActionState> {
  const staff = await currentStaff();
  if (!staff) redirect("/sso/start");
  let t: { phone: string; name: string | null; about: { kind: string; id: string } };
  try { t = await door(staff, "staff_read", "lead_call", { id: String(form.get("id") ?? "") }) as typeof t; }
  catch (e) { return { ok: false, message: dbMessage(e) }; }
  const cfg = env.hubInternalUrl && env.hubCallKeyId && env.hubCallSecret ? { base: env.hubInternalUrl, keyId: env.hubCallKeyId, secret: env.hubCallSecret } : null;
  const r = await requestHubCall(cfg, { to: t.phone, staffId: staff.id, about: t.about, name: t.name });
  if (!r.ok) return { ok: false, message: r.message };
  redirect(r.url);
}

/** Email a lead from the site (kit lead-email): the email is made here, never in the browser. */
export async function emailLead(id: string, v: { subject: string; body: string }): Promise<LeadEmailResult> {
  const staff = await currentStaff();
  if (!staff) return { ok: false, message: "Your session has ended. Sign in again." };
  return sendLeadEmail({ brand: investorDeps().brand, id, subject: v.subject, body: v.body, from: staff.name, send: (p) => door(staff, "staff_do", "lead_email", p), refusal: dbMessage });
}

/** The email address of a lead who left none, as they said it on the phone. */
export async function addLeadAddress(id: string, email: string): Promise<LeadEmailResult> {
  const staff = await currentStaff();
  if (!staff) return { ok: false, message: "Your session has ended. Sign in again." };
  return addLeadEmail({ id, email, save: (p) => door(staff, "staff_do", "lead_email_add", p), refusal: dbMessage });
}
