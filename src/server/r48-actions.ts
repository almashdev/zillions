"use server";

import { revalidatePath } from "next/cache";
import { call, dbMessage, type Arg } from "./db";
import { allowed, currentCustomer, currentStaff, sha256, suspendedStaffId } from "./session";
import type { ActionState } from "./staff-actions";

// The release 48 port: actions a person takes on their own record (choices, terms, details, agreement). The database
// checks every rule and its refusal is shown in plain words. Staff work on other people's records goes through the door.
const KEY = /^[A-Za-z0-9_-]{20,100}$/;
const fields = (form: FormData): Record<string, string> => {
  const p: Record<string, string> = {};
  for (const [k, v] of form.entries()) if (!k.startsWith("_") && !k.startsWith("$") && typeof v === "string") p[k] = v.slice(0, 2000);
  return p;
};
async function run(fn: Parameters<typeof call>[0], args: Arg[], done: string, path?: string): Promise<ActionState> {
  try { const r = await call<unknown>(fn, ...args); if (r === null && fn.startsWith("notify")) return { ok: false, message: "This link is not valid any more." }; if (path) revalidatePath(path, "layout"); return { ok: true, message: done }; }
  catch (e) { return { ok: false, message: dbMessage(e) }; }
}

/** Notification choices: by the private link of an email, as the signed-in customer (or their print shop), or as staff. */
export async function saveNotify(_prev: ActionState, form: FormData): Promise<ActionState> {
  const as = String(form.get("_as") ?? "");
  const p = fields(form);
  if (as === "token") {
    const t = String(form.get("_token") ?? "");
    if (!/^[0-9a-f]{64}$/.test(t) || !(await allowed("notify_save", 20))) return { ok: false, message: "This link is not valid any more." };
    return run("notify_by_token", [t, p], "Saved.");
  }
  if (as === "staff") {
    const s = await currentStaff();
    if (!s) return { ok: false, message: "Please sign in again." };
    return run("staff_notify", [s.id, p], "Saved.", "/staff/notifications");
  }
  const me = await currentCustomer();
  if (!me) return { ok: false, message: "Please sign in again." };
  return run("customer_notify", [me.id, as === "shop" ? "shop" : "customer", p], "Saved.", "/account/notifications");
}

/** "I agree" on the updated terms pop-up, for whoever is looking at it. */
export async function acceptTerms(_prev: ActionState, form: FormData): Promise<ActionState> {
  const audience = String(form.get("audience") ?? ""), version = Number(form.get("version") ?? 0), key = String(form.get("_key") ?? "");
  if (!Number.isInteger(version) || version < 1) return { ok: false, message: "Those terms were not found." };
  if (audience === "staff") {
    const s = await currentStaff();
    if (!s) return { ok: false, message: "Please sign in again." };
    return run("staff_terms", [s.id, { version }], "Thank you.", "/staff");
  }
  if (audience === "partner" || audience === "investor") {
    if (!KEY.test(key) || !(await allowed("terms_accept", 10))) return { ok: false, message: "This page's link is not valid any more." };
    return run("portal_terms", [audience, sha256(key), { version }], "Thank you.", `/${audience}`);
  }
  const me = await currentCustomer();
  if (!me) return { ok: false, message: "Please sign in again." };
  return run("customer_terms", [me.id, { audience: audience === "shop" ? "shop" : "customer", version }], "Thank you.", "/account");
}

/** A data check fixed in place, or a warning set aside for 30 days. */
export async function dataFix(_prev: ActionState, form: FormData): Promise<ActionState> {
  const me = await currentCustomer();
  if (!me) return { ok: false, message: "Please sign in again." };
  const later = form.get("what") === "later";
  const r = await run("customer_data_fix", [me.id, fields(form)], later ? "We will remind you in 30 days." : "Saved. Thank you.", "/account");
  if (r.ok) revalidatePath("/shop", "layout");
  return r;
}

export async function signStaffAgreement(_prev: ActionState, form: FormData): Promise<ActionState> {
  const s = await currentStaff();
  if (!s) return { ok: false, message: "Please sign in again." };
  if (form.get("agree") !== "on") return { ok: false, message: "Tick the box to say you have read it." };
  return run("staff_agreement_sign", [s.id, String(form.get("name") ?? "")], "Signed. A copy is on its way to your email.", "/staff");
}

/** A suspended staff member asks for access back. Their session is still theirs; the door stays closed until an Admin restores it. */
export async function askRestore(_prev: ActionState, form: FormData): Promise<ActionState> {
  const id = await suspendedStaffId();
  if (!id) return { ok: false, message: "Your access is not suspended. Open the staff portal." };
  if (!(await allowed("staff_restore", 5, "1 hour"))) return { ok: false, message: "Your request was sent. An Admin will answer." };
  return run("staff_restore_request", [id, String(form.get("note") ?? "")], "Sent. An Admin will restore your access and you get an email.");
}

/** Points for a merch kit, with the address to mail it to. */
export async function redeemKit(_prev: ActionState, form: FormData): Promise<ActionState> {
  const me = await currentCustomer();
  if (!me) return { ok: false, message: "Please sign in again." };
  return run("customer_reward_kit", [me.id, fields(form)], "Done. Your kit will be mailed within a few business days.", "/account/rewards");
}
