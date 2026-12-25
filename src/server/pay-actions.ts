"use server";

import { allowed } from "./session";
import { orderCardTrouble, settleOrderCard } from "./airwallex";

/** The card window said yes: the server reads the Airwallex payment again and settles the order (never the browser's word). */
export async function settleOrderPayment(token: string): Promise<{ ok: boolean; message?: string }> {
  if (!(await allowed("pay-settle", 60, "1 hour"))) return { ok: false, message: "Too many tries. Wait a while." };
  try { return await settleOrderCard(String(token)); }
  catch { return { ok: false, message: "The payment could not be confirmed. Nothing was charged twice; try again." }; }
}

/** The card window did not open for the customer: staff are told. The customer's page goes on whatever happens here. */
export async function cardFormTrouble(token: string, what: string): Promise<void> {
  if (!(await allowed("card-trouble", 10, "1 hour"))) return;
  try { await orderCardTrouble(String(token), String(what)); } catch { console.error("a card window that did not open could not be told"); }
}
