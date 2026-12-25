"use server";

import { revalidatePath } from "next/cache";
import { allowed } from "./session";
import { payTrouble, settlePay, testPay } from "./plans";

const BUSY = { ok: false, message: "Too many tries. Wait a while." };
const FAILED = { ok: false, message: "The payment could not be confirmed. Nothing was charged twice; try again." };

/** The card window said yes: the server reads the payment again (src/server/plans.ts). */
export async function settlePayLinkAction(token: string): Promise<{ ok: boolean; message?: string }> {
  if (!(await allowed("pay-settle", 60, "1 hour"))) return BUSY;
  try { return await settlePay(String(token)); } catch { return FAILED; }
}
/** The card window did not open for the shop owner: staff are told. The page goes on whatever happens here. */
export async function payLinkTroubleAction(token: string, what: string): Promise<void> {
  if (!(await allowed("card-trouble", 10, "1 hour"))) return;
  await payTrouble(String(token), String(what));
}
/** Pay or Decline of the test adapter. */
export async function testPayAction(prev: { ok: boolean; message?: string }, form: FormData): Promise<{ ok: boolean; message?: string }> {
  if (!(await allowed("pay-settle", 60, "1 hour"))) return BUSY;
  try {
    const token = String(form.get("token") ?? ""), r = await testPay(token, form.get("outcome") === "pay");
    if (r.ok) revalidatePath(`/pay/${token}`);
    return { ...prev, ...r };
  } catch { return FAILED; }
}
