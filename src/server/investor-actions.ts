"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { currentStaff } from "./session";
import { investmentSendCore, investorSaveCore, modelSaveCore } from "./staff-cores";
import type { ActionState } from "./staff-actions";

// Investor writes that need the server first: a private page key (raw key in the email only, the hash in the
// database), the agreement sign link (kit e-sign), and the model assumptions read from the form.
async function staffOrSignIn() { const s = await currentStaff(); if (!s) redirect("/sso/start"); return s; }

export async function investorSaveAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const staff = await staffOrSignIn();
  const r = await investorSaveCore(staff, form);
  if (r.ok) revalidatePath("/staff/investors", "layout");
  return { ok: r.ok, message: r.message };
}

export async function investmentSendAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const staff = await staffOrSignIn();
  const r = await investmentSendCore(staff, form);
  if (r.ok) revalidatePath("/staff/investors", "layout");
  return { ok: r.ok, message: r.message };
}

export async function modelSaveAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const staff = await staffOrSignIn();
  const r = await modelSaveCore(staff, form);
  if (r.ok) revalidatePath("/staff/money/model");
  return { ok: r.ok, message: r.message };
}
