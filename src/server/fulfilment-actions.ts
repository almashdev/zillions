"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { skusFromCsv } from "@/lib/csv";
import { shopFields } from "@/features/shop/fields";
import { dbMessage } from "./db";
import { currentStaff, door } from "./session";
import type { ActionState } from "./staff-actions";

// Admin writes of the fulfilment chain that need the form read first: a print shop's profile and rates, a provider's
// catalogue file. Everything else goes through doorAction.
export async function printShopSave(_prev: ActionState, form: FormData): Promise<ActionState> {
  const staff = await currentStaff();
  if (!staff) redirect("/sso/start");
  const p: Record<string, unknown> = { ...shopFields(form), id: String(form.get("id") ?? "") || undefined };
  if (!p.id) { p.slug = String(form.get("slug") ?? ""); p.email = String(form.get("email") ?? ""); p.name = String(form.get("name") ?? ""); }
  if (p.id && form.get("members") !== null) p.is_test = form.get("is_test") === "on";
  if (form.get("members") !== null) p.members = String(form.get("members")).split(/[\s,;]+/).filter((x) => x.includes("@"));
  let id: string;
  try { id = (await door<{ id: string }>(staff, "admin_do", "print_shop_save", p)).id; }
  catch (e) { return { ok: false, message: dbMessage(e) }; }
  revalidatePath("/staff/print-shops", "layout");
  if (!form.get("id")) redirect(`/staff/print-shops/${id}`);
  return { ok: true, message: "Saved." };
}

export async function skusImport(_prev: ActionState, form: FormData): Promise<ActionState> {
  const staff = await currentStaff();
  if (!staff) redirect("/sso/start");
  const file = form.get("file");
  let text = String(form.get("rows") ?? "");
  if (file instanceof File && file.size > 0) {
    if (file.size > 5_000_000) return { ok: false, message: "The file is larger than 5 MB. Split it and import the parts." };
    text = await file.text();
  }
  if (!text.trim()) return { ok: false, message: "Choose the provider's CSV file or paste the rows first." };
  const parsed = skusFromCsv(text);
  if (parsed.problem) return { ok: false, message: parsed.problem };
  try {
    const r = await door<{ saved: number; skipped_count: number; skipped_rows: number[]; turned_off: number }>(staff, "admin_do", "skus_import",
      { provider_id: String(form.get("provider_id") ?? ""), rows: parsed.rows, replace: form.get("replace") === "on" });
    revalidatePath("/staff/blanks");
    const skipped = r.skipped_count ? ` ${r.skipped_count} skipped (rows ${r.skipped_rows.map((n) => n + 1).join(", ")}${r.skipped_count > r.skipped_rows.length ? " and more" : ""}).` : "";
    return { ok: true, message: `${r.saved} items saved.${skipped}${r.turned_off ? ` ${r.turned_off} not in the file are now off.` : ""}` };
  } catch (e) { return { ok: false, message: dbMessage(e) }; }
}
