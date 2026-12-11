"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { currentStaff } from "./session";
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
