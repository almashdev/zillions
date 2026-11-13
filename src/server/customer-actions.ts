"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { customersFromCsv } from "@/lib/csv";
import { dbMessage } from "./db";
import { currentStaff, door } from "./session";
import type { ActionState } from "./staff-actions";

// The customer import (Admin): a CSV file or pasted rows, read on the server, written through the door. An imported
// person is a customer record only; no marketing consent is written for them.
export async function importCustomers(_prev: ActionState, form: FormData): Promise<ActionState> {
  const staff = await currentStaff();
  if (!staff) redirect("/sso/start");
  const file = form.get("file");
  let text = String(form.get("rows") ?? "");
  if (file instanceof File && file.size > 0) {
    if (file.size > 1_000_000) return { ok: false, message: "The file is larger than 1 MB. Split it and import the parts." };
    text = await file.text();
  }
  if (!text.trim()) return { ok: false, message: "Choose a CSV file or paste the rows first." };
  const parsed = customersFromCsv(text);
  if (parsed.problem) return { ok: false, message: parsed.problem };
  try {
    const r = await door<{ created: number; updated: number; skipped_count: number; skipped: Array<{ row: number; reason: string }> }>(staff, "admin_do", "customers_import", { rows: parsed.rows });
    revalidatePath("/staff/customers");
    const skipped = r.skipped_count ? ` ${r.skipped_count} skipped (no valid email): row ${r.skipped.map((s) => s.row + 1).join(", ")}${r.skipped_count > r.skipped.length ? " and more" : ""}.` : "";
    return { ok: true, message: `${r.created} new, ${r.updated} already known.${skipped} Nobody was added to marketing.` };
  } catch (e) { return { ok: false, message: dbMessage(e) }; }
}
