"use server";

import { allowed } from "./session";
import { settleOrderCard } from "./airwallex";

/** The card window said yes: the server reads the Airwallex payment again and settles the order (never the browser's word). */
export async function settleOrderPayment(token: string): Promise<{ ok: boolean; message?: string }> {
  if (!(await allowed("pay-settle", 60, "1 hour"))) return { ok: false, message: "Too many tries. Wait a while." };
  try { return await settleOrderCard(String(token)); }
  catch { return { ok: false, message: "The payment could not be confirmed. Nothing was charged twice; try again." }; }
}
