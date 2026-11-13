"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { dbMessage } from "./db";
import { currentStaff, door } from "./session";
import type { ActionState } from "./staff-actions";

// Save a quote draft from the staff form (new for a lead, or a change to a draft), then open it. The lines arrive as
// JSON in one field; money is typed in dollars and sent in cents. The database checks every line and says what is wrong.
export async function saveQuote(_prev: ActionState, form: FormData): Promise<ActionState> {
  const staff = await currentStaff();
  if (!staff) redirect("/sso/start");
  let lines: unknown;
  try { lines = JSON.parse(String(form.get("lines") ?? "[]")); } catch { return { ok: false, message: "The lines could not be read. Reload the page." }; }
  const cents = (v: FormDataEntryValue | null) => { const n = Math.round(Number(String(v ?? "0").replace(/[$,\s]/g, "")) * 100); return Number.isFinite(n) && n >= 0 ? n : -1; };
  const discount = cents(form.get("discount"));
  if (discount < 0) return { ok: false, message: "The discount is an amount of 0 or more." };
  const p = { id: String(form.get("id") ?? "") || null, lead: String(form.get("lead") ?? "") || null, name: String(form.get("customer_name") ?? ""), email: String(form.get("customer_email") ?? ""), phone: String(form.get("customer_phone") ?? ""), lines, discount_cents: discount,
    valid_days: String(form.get("valid_days") ?? "") || null, speed_tier: String(form.get("speed_tier") ?? "standard"), note: String(form.get("note") ?? "") };
  let id: string;
  try { id = (await door<{ id: string }>(staff, "staff_do", "quote_save", p)).id; }
  catch (e) { return { ok: false, message: dbMessage(e) }; }
  revalidatePath("/staff", "layout");
  redirect(`/staff/quotes/${id}`);
}
