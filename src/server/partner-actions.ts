"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { currentStaff } from "./session";
import { partnerSaveCore } from "./staff-cores";
import type { ActionState } from "./staff-actions";

// Finance and Admin add a referral partner or change one. A new partner (or "send a new private link") gets a fresh
// portal key: the raw key goes in the welcome email only, the database keeps its hash and checks the role.
export async function partnerSaveAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const staff = await currentStaff();
  if (!staff) redirect("/sso/start");
  const r = await partnerSaveCore(staff, form);
  if (r.ok) revalidatePath("/staff/partners", "layout");
  return { ok: r.ok, message: r.message };
}
