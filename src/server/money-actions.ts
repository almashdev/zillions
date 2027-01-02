"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { dbMessage } from "./db";
import { saveInvoice } from "./invoices";
import { attachReceipt, readReceipt } from "./receipts";
import { currentStaff, door } from "./session";
import { safeFields } from "@/lib/client-ip";
import { typedMoney } from "@/lib/typed-money";
import type { ActionState } from "./staff-actions";
import { channelKeyMakeCore, payoutImportCore } from "./staff-cores";

// Money writes that need the form read first: the card provider's payout file, and a reseller's channel key (made here,
// shown once, only its hash kept).
export async function payoutFileImport(_prev: ActionState, form: FormData): Promise<ActionState> {
  const staff = await currentStaff();
  if (!staff) redirect("/sso/start");
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, message: "Choose the payout report file (CSV) first." };
  if (file.size > 10_000_000) return { ok: false, message: "The file is larger than 10 MB. Download one month at a time." };
  const r = await payoutImportCore(staff, file.name, await file.text());
  if (r.ok) revalidatePath("/staff/money");
  return { ok: r.ok, message: r.message };
}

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

/** An expense with its receipt in one step: the file is checked first, so a file that is not taken leaves no half expense. */
export async function expenseAdd(_prev: ActionState, form: FormData): Promise<ActionState> {
  const staff = await currentStaff();
  if (!staff) redirect("/sso/start");
  const r = await readReceipt(form.get("file"));
  if (!r.ok) return r;
  const p = safeFields(form, 10_000) as Record<string, unknown>;
  for (const k of ["amount", "tax"]) p[k] = typedMoney(p[k]);
  try {
    const e = await door<{ id: string }>(staff, "staff_do", "expense_add", p);
    if (r.bytes) { const a = await attachReceipt(staff, e.id, r.bytes); if (!a.ok) { revalidatePath("/staff/money"); return { ok: false, message: `The expense is added, but not its receipt. ${a.message}` }; } }
  } catch (e) { return { ok: false, message: dbMessage(e) }; }
  revalidatePath("/staff/money");
  return { ok: true, message: r.bytes ? "Added with its receipt." : "Added." };
}
export async function expenseReceipt(_prev: ActionState, form: FormData): Promise<ActionState> {
  const staff = await currentStaff();
  if (!staff) redirect("/sso/start");
  const r = await readReceipt(form.get("file"));
  if (!r.ok) return r;
  if (!r.bytes) return { ok: false, message: "Choose the receipt first: a PDF, PNG or JPEG file." };
  const a = await attachReceipt(staff, String(form.get("id") ?? ""), r.bytes);
  if (a.ok) revalidatePath("/staff/money");
  return a;
}
