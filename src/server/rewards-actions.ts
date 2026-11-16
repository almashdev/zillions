"use server";

import { revalidatePath } from "next/cache";
import { call, dbMessage, type Arg } from "./db";
import { currentCustomer } from "./session";
import type { ActionState } from "./staff-actions";

// Zillions Rewards for the signed-in customer: points to a code, a code given back, the birthday set once. The database
// checks every rule; its refusal is shown in plain words.
async function run(fn: Parameters<typeof call>[0], args: Arg[], done: (r: Record<string, unknown>) => string): Promise<ActionState> {
  const me = await currentCustomer();
  if (!me) return { ok: false, message: "Please sign in again." };
  try { const r = await call<Record<string, unknown>>(fn, me.id, ...args); revalidatePath("/account/rewards"); return { ok: true, message: done(r) }; }
  catch (e) { return { ok: false, message: dbMessage(e) }; }
}

export async function rewardsRedeem(_prev: ActionState, form: FormData): Promise<ActionState> {
  const points = Number(String(form.get("points") ?? "").replace(/[,\s]/g, ""));
  if (!Number.isInteger(points) || points <= 0) return { ok: false, message: "Give the points to use, like 500." };
  return run("customer_rewards_redeem", [points], (r) => `Your code is ${String(r.code)}. Enter it at checkout.`);
}

export async function rewardsCancel(_prev: ActionState, form: FormData): Promise<ActionState> {
  return run("customer_rewards_cancel", [String(form.get("code") ?? "")], (r) => `Done. ${String(r.points)} points are back.`);
}

export async function rewardsBirthday(_prev: ActionState, form: FormData): Promise<ActionState> {
  const d = String(form.get("birthday") ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return { ok: false, message: "Give your date of birth." };
  return run("customer_birthday_set", [d], () => "Saved. Happy early birthday.");
}
