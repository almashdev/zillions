"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { clearCache, dbMessage } from "./db";
import { currentStaff, door } from "./session";
import { env } from "./env";
import { safeFields } from "@/lib/client-ip";
import { requestHubCall } from "@almash/kit/comms";

// Every staff write goes through the door as the signed-in person; the database decides and its refusal comes back in
// plain words (shown beside the button).
export interface ActionState { ok: boolean; message: string }
type Kind = "staff_do" | "ops_do" | "admin_do";
const ALLOWED: Record<string, Kind> = { order_note: "staff_do", order_status: "ops_do", lead_assign: "staff_do", lead_note: "staff_do", lead_status: "staff_do", alert_read: "staff_do", alert_read_all: "staff_do", review_set: "staff_do", text_send: "staff_do", quote_send: "staff_do", quote_withdraw: "staff_do", setting_set: "admin_do", gsc_disconnect: "admin_do",
  fulfilment_act: "ops_do", shop_payout_hold: "staff_do", print_shop_status: "admin_do", provider_save: "admin_do", store_set: "admin_do", claim_act: "staff_do", print_shop_ask: "admin_do", partner_pay: "staff_do", shop_statement_make: "staff_do",
  expense_add: "staff_do", expense_remove: "staff_do", statement_finalise: "admin_do", shop_referral_pay: "staff_do", channel_key_revoke: "staff_do", partner_feed_set: "staff_do",
  investment_add: "admin_do", investment_received: "staff_do", investor_return_pay: "staff_do", investment_close: "admin_do", ledger_entry: "staff_do", ledger_period: "staff_do", rewards_do: "admin_do",
  listing_act: "staff_do", social_act: "staff_do", lead_merge: "staff_do", fee_evidence_act: "staff_do", data_check_remind: "staff_do", chat_confirm: "staff_do", staff_access_do: "admin_do", terms_publish: "admin_do", company_document_save: "admin_do", payout_desk_do: "admin_do" };

export async function doorAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const staff = await currentStaff();
  if (!staff) redirect("/sso/start");
  const name = String(form.get("_action") ?? "");
  const kind = ALLOWED[name];
  if (!kind) return { ok: false, message: "That action is not available." };
  const p: Record<string, unknown> = safeFields(form, 100_000);
  if (name === "setting_set") {
    try { p.value = JSON.parse(String(p.value)); } catch { return { ok: false, message: "The value is not valid JSON. Check the brackets and quotes." }; }
  }
  if (name === "lead_assign" && p.owner === "me") p.owner = staff.id;
  try { await door(staff, kind, name, p); if (name === "store_set") clearCache("tenant_map"); }
  catch (e) { return { ok: false, message: dbMessage(e) }; }
  revalidatePath("/staff", "layout"); revalidatePath("/admin", "layout");
  return { ok: true, message: String(form.get("_done") ?? "Saved.") };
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
