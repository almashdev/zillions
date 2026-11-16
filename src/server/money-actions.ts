"use server";

import { createHash, randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { payoutLinesFromCsv } from "@/lib/csv";
import { dbMessage } from "./db";
import { currentStaff, door } from "./session";
import type { ActionState } from "./staff-actions";

// Money writes that need the form read first: the card provider's payout file, and a reseller's channel key (made here,
// shown once, only its hash kept).
export async function payoutFileImport(_prev: ActionState, form: FormData): Promise<ActionState> {
  const staff = await currentStaff();
  if (!staff) redirect("/sso/start");
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, message: "Choose the payout report file (CSV) first." };
  if (file.size > 10_000_000) return { ok: false, message: "The file is larger than 10 MB. Download one month at a time." };
  const parsed = payoutLinesFromCsv(await file.text());
  if (parsed.problem) return { ok: false, message: parsed.problem };
  try {
    const r = await door<{ saved: number; already_in: number; skipped: number }>(staff, "staff_do", "payout_file_import", { name: file.name.slice(0, 200), rows: parsed.rows });
    revalidatePath("/staff/money");
    return { ok: true, message: `${r.saved} lines saved.${r.already_in ? ` ${r.already_in} were already in.` : ""}${r.skipped ? ` ${r.skipped} could not be read.` : ""}` };
  } catch (e) { return { ok: false, message: dbMessage(e) }; }
}

export type KeyState = ActionState & { key?: string };
export async function channelKeyMake(_prev: KeyState, form: FormData): Promise<KeyState> {
  const staff = await currentStaff();
  if (!staff) redirect("/sso/start");
  const key = `zch_${randomBytes(24).toString("base64url")}`;
  try {
    await door(staff, "staff_do", "channel_key_make", { partner_id: String(form.get("partner_id") ?? ""), label: String(form.get("label") ?? ""),
      key_sha256: createHash("sha256").update(key).digest("hex"), key_hint: key.slice(-4).replace(/-/g, "_") });
  } catch (e) { return { ok: false, message: dbMessage(e) }; }
  revalidatePath("/staff/partners", "layout");
  return { ok: true, message: "Key made. Copy it now: it is shown only once.", key };
}
