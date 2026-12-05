"use server";

import { revalidatePath } from "next/cache";
import { call, dbMessage } from "./db";
import { currentCustomer } from "./session";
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
