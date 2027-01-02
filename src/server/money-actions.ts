"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { dbMessage } from "./db";
import { saveInvoice } from "./invoices";
import { currentStaff, door } from "./session";
import { safeFields } from "@/lib/client-ip";
import type { ActionState } from "./staff-actions";
import { channelKeyMakeCore } from "./staff-cores";

// Money writes that need the form read first: a reseller's channel key (made here, shown once, only its hash kept) and an invoice. Forms with a
// file are in file-forms.ts.
export type KeyState = ActionState & { key?: string };
export async function channelKeyMake(_prev: KeyState, form: FormData): Promise<KeyState> {
  const staff = await currentStaff();
  if (!staff) redirect("/sso/start");
  const r = await channelKeyMakeCore(staff, form);
  if (r.ok) revalidatePath("/staff/partners", "layout");
  return r.ok ? { ok: true, message: r.message, key: r.key } : { ok: false, message: r.message };
}

/** A draft invoice: saved, then its own page opens. */
export async function invoiceSave(_prev: ActionState, form: FormData): Promise<ActionState> {
  const staff = await currentStaff();
  if (!staff) redirect("/sso/start");
  let r: { id: string };
  try { r = await saveInvoice(staff, safeFields(form, 100_000) as Record<string, string>); } catch (e) { return { ok: false, message: dbMessage(e) }; }
  revalidatePath("/staff/invoices", "layout");
  redirect(`/staff/invoices/${r.id}`);
}
/** A copy, or a draft thrown away: another page opens after it. */
export async function invoiceMove(_prev: ActionState, form: FormData): Promise<ActionState> {
  const staff = await currentStaff();
  if (!staff) redirect("/sso/start");
  const what = String(form.get("do") ?? "");
  if (what !== "copy" && what !== "discard") return { ok: false, message: "That action is not available." };
  let r: { url?: string };
  try { r = await door(staff, "staff_do", "invoice_act", { id: String(form.get("id") ?? ""), do: what }); } catch (e) { return { ok: false, message: dbMessage(e) }; }
  revalidatePath("/staff/invoices", "layout");
  redirect(r.url ?? "/staff/invoices");
}
