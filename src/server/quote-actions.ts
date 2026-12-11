"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { dbMessage } from "./db";
import { currentStaff, door } from "./session";
import type { ActionState } from "./staff-actions";
import { quotePayload } from "./quote-payload";

// Save a quote draft from the staff form (new for a lead, or a change to a draft), then open it. The lines arrive as
// JSON in one field; money is typed in dollars and sent in cents. The database checks every line and says what is wrong.
export async function saveQuote(_prev: ActionState, form: FormData): Promise<ActionState> {
  const staff = await currentStaff();
  if (!staff) redirect("/sso/start");
  const q = quotePayload((k) => { const v = form.get(k); return v === null ? null : String(v); });
  if (!q.ok) return { ok: false, message: q.message };
  const p = q.p;
  let id: string;
  try { id = (await door<{ id: string }>(staff, "staff_do", "quote_save", p)).id; }
  catch (e) { return { ok: false, message: dbMessage(e) }; }
  revalidatePath("/staff", "layout");
  redirect(`/staff/quotes/${id}`);
}
