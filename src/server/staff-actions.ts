"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { dbMessage } from "./db";
import { currentStaff, door } from "./session";

// Every staff write goes through the door as the signed-in person; the database decides and its refusal comes back in
// plain words (shown beside the button).
export interface ActionState { ok: boolean; message: string }
type Kind = "staff_do" | "ops_do" | "admin_do";
const ALLOWED: Record<string, Kind> = { order_note: "staff_do", order_status: "ops_do", lead_assign: "staff_do", lead_note: "staff_do", lead_status: "staff_do", alert_read: "staff_do", text_send: "staff_do", quote_send: "staff_do", quote_withdraw: "staff_do", setting_set: "admin_do", gsc_disconnect: "admin_do" };

export async function doorAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const staff = await currentStaff();
  if (!staff) redirect("/sso/start");
  const name = String(form.get("_action") ?? "");
  const kind = ALLOWED[name];
  if (!kind) return { ok: false, message: "That action is not available." };
  const p: Record<string, unknown> = {};
  for (const [k, v] of form.entries()) if (!k.startsWith("_") && !k.startsWith("$") && typeof v === "string") p[k] = v;
  if (name === "setting_set") {
    try { p.value = JSON.parse(String(p.value)); } catch { return { ok: false, message: "The value is not valid JSON. Check the brackets and quotes." }; }
  }
  if (name === "lead_assign" && p.owner === "me") p.owner = staff.id;
  try { await door(staff, kind, name, p); }
  catch (e) { return { ok: false, message: dbMessage(e) }; }
  revalidatePath("/staff", "layout"); revalidatePath("/admin", "layout");
  return { ok: true, message: String(form.get("_done") ?? "Saved.") };
}
