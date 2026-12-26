"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { dbMessage } from "./db";
import { currentStaff, door } from "./session";
import type { ActionState } from "./staff-actions";
import { quotePayload, savedAs } from "./quote-payload";
import { checkCardForms } from "./airwallex";

// Save a quote from the staff form (new for a lead, a change to a draft, or the next version of one that went out), then open it. The lines arrive as
// JSON in one field; money is typed in dollars and sent in cents. The database checks every line and says what is wrong.
export async function saveQuote(_prev: ActionState, form: FormData): Promise<ActionState> {
  const staff = await currentStaff();
  if (!staff) redirect("/sso/start");
  const q = quotePayload((k) => { const v = form.get(k); return v === null ? null : String(v); });
  if (!q.ok) return { ok: false, message: q.message };
  const p = q.p;
  let r: { id: string; message?: string; version?: number; order_id?: string | null };
  try { r = await door<typeof r>(staff, "staff_do", "quote_save", p); }
  catch (e) { return { ok: false, message: dbMessage(e) }; }
  // its order costs something else now: a card form of the old amount closes at once
  if (r.order_id) await checkCardForms(r.order_id).catch(() => {});
  revalidatePath("/staff", "layout");
  redirect(`/staff/quotes/${r.id}${p.id ? `?said=${savedAs(r, p.tell !== "off")}` : ""}`);
}
