"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { printShopSaveCore } from "./staff-cores";
import { dbMessage } from "./db";
import { catalogueImport, formFile, importProblem } from "./csv-imports";
import { currentStaff } from "./session";
import type { ActionState } from "./staff-actions";

// Admin writes of the fulfilment chain that need the form read first: a print shop's profile and rates, a provider's
// catalogue file. Everything else goes through doorAction.
export async function printShopSave(_prev: ActionState, form: FormData): Promise<ActionState> {
  const staff = await currentStaff();
  if (!staff) redirect("/sso/start");
  const r = await printShopSaveCore(staff, form);
  if (!r.ok) return { ok: false, message: r.message };
  revalidatePath("/staff/print-shops", "layout");
  if (!form.get("id")) redirect(`/staff/print-shops/${r.id}`);
  return { ok: true, message: "Saved." };
}

export async function skusImport(_prev: ActionState, form: FormData): Promise<ActionState> {
  const staff = await currentStaff();
  if (!staff) redirect("/sso/start");
  try {
    const message = await catalogueImport(staff, { provider_id: String(form.get("provider_id") ?? ""), replace: form.get("replace") === "on", bytes: await formFile(form), rows: String(form.get("rows") ?? "") });
    revalidatePath("/staff/blanks");
    return { ok: true, message };
  } catch (e) { return { ok: false, message: importProblem(e, dbMessage) }; }
}
