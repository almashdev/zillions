"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { printShopSaveCore } from "./staff-cores";
import { currentStaff } from "./session";
import type { ActionState } from "./staff-actions";

// Admin writes of the fulfilment chain that need the form read first: a print shop's profile and rates. A provider's
// catalogue file is in file-forms.ts. Everything else goes through doorAction.
export async function printShopSave(_prev: ActionState, form: FormData): Promise<ActionState> {
  const staff = await currentStaff();
  if (!staff) redirect("/sso/start");
  const r = await printShopSaveCore(staff, form);
  if (!r.ok) return { ok: false, message: r.message };
  revalidatePath("/staff/print-shops", "layout");
  if (!form.get("id")) redirect(`/staff/print-shops/${r.id}`);
  return { ok: true, message: "Saved." };
}
