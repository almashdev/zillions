"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { clearCache, dbMessage } from "./db";
import { currentStaff, door } from "./session";
import { ALLOWED, doneWords, prepareFields } from "./staff-allowed";
import { env } from "./env";
import { afterStaffAction } from "./airwallex";
import { safeFields } from "@/lib/client-ip";
import { requestHubCall } from "@almash/kit/comms";

// Every staff write goes through the door as the signed-in person; the database decides and its refusal comes back in
// plain words (shown beside the button).
export interface ActionState { ok: boolean; message: string }
export async function doorAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const staff = await currentStaff();
  if (!staff) redirect("/sso/start");
  const name = String(form.get("_action") ?? "");
  const kind = ALLOWED[name];
  if (!kind) return { ok: false, message: "That action is not available." };
  const p: Record<string, unknown> = safeFields(form, 100_000);
  const fixed = prepareFields(name, p, staff);
  if (!fixed.ok) return { ok: false, message: fixed.message };
  let r: unknown;
  try { r = await door(staff, kind, name, fixed.p); if (name === "store_set") clearCache("tenant_map"); await afterStaffAction(name, fixed.p); }
  catch (e) { return { ok: false, message: dbMessage(e) }; }
  revalidatePath("/staff", "layout"); revalidatePath("/admin", "layout");
  return { ok: true, message: doneWords(r, String(form.get("_done") ?? "Saved.")) };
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
