"use server";

import { revalidatePath } from "next/cache";
import { allowed } from "./session";
import { settlePay, testPay } from "./plans";

const BUSY = { ok: false, message: "Too many tries. Wait a while." };
const FAILED = { ok: false, message: "The payment could not be confirmed. Nothing was charged twice; try again." };

/** The card window said yes: the server reads the payment again (src/server/plans.ts). */
export async function settlePayLinkAction(token: string): Promise<{ ok: boolean; message?: string }> {
  if (!(await allowed("pay-settle", 60, "1 hour"))) return BUSY;
  try { return await settlePay(String(token)); } catch { return FAILED; }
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
