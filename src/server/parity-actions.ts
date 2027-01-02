"use server";

import { revalidatePath } from "next/cache";
import { call, dbMessage } from "./db";
import { allowed, currentCustomer, CUSTOMER_COOKIE } from "./session";
import { cookies } from "next/headers";
import { askEmailChange, confirmEmailChange } from "./email-change";
import { env } from "./env";
import { currentTenant, storeBrandOf } from "./tenant";
import type { ActionState } from "./staff-actions";

// The customer's own profile (REQ-068) and the review of a delivered order. The
// database checks every rule and its refusal is shown in plain words.
export async function profileSave(_prev: ActionState, form: FormData): Promise<ActionState> {
  const me = await currentCustomer();
  if (!me) return { ok: false, message: "Please sign in again." };
  try {
    await call("customer_profile_set", me.id, { name: String(form.get("name") ?? "").slice(0, 200), phone: String(form.get("phone") ?? "").slice(0, 40) });
    revalidatePath("/account/profile");
    return { ok: true, message: "Saved." };
  } catch (e) { return { ok: false, message: dbMessage(e) }; }
}

/** Ask for a new sign-in email: a link goes to the new address. */
export async function emailAsk(_prev: ActionState, form: FormData): Promise<ActionState> {
  const me = await currentCustomer();
  if (!me) return { ok: false, message: "Please sign in again." };
  if (!(await allowed("email_change", 5, "10 minutes"))) return { ok: false, message: "Too many tries. Wait ten minutes, then try again." };
  try {
    const store = storeBrandOf(await currentTenant().catch(() => null));
    return { ok: true, message: await askEmailChange(me.id, String(form.get("email") ?? ""), store?.origin ?? env.origin, store) };
  } catch (e) { return { ok: false, message: dbMessage(e) }; }
}
/** The button on the page that the link opens: a new sign-in email, or two accounts that become one. */
export async function emailConfirm(_prev: ActionState, form: FormData): Promise<ActionState> {
  if (!(await allowed("email_confirm", 10, "10 minutes"))) return { ok: false, message: "Too many tries. Wait ten minutes, then try again." };
  try { return { ok: true, message: await confirmEmailChange(String(form.get("t") ?? ""), (await cookies()).get(CUSTOMER_COOKIE)?.value ?? null) }; } catch (e) { return { ok: false, message: dbMessage(e) }; }
}

/** The review link holds the order's own token, so the token is the proof the person got our email. */
export async function reviewSubmit(_prev: ActionState, form: FormData): Promise<ActionState> {
  const token = String(form.get("token") ?? "");
  const rating = Number(form.get("rating"));
  if (!/^[0-9a-f]{48}$/.test(token)) return { ok: false, message: "This review link is not valid." };
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return { ok: false, message: "Choose 1 to 5 stars first." };
  try {
    await call("order_review_submit", token, rating, String(form.get("comment") ?? "").slice(0, 2000));
    revalidatePath(`/review/${token}`);
    return { ok: true, message: "Thank you. Your review is with our team." };
  } catch (e) { return { ok: false, message: dbMessage(e) }; }
}
