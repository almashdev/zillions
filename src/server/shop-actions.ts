"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { dbMessage } from "./db";
import { shopPlanDo } from "./plans";
import { shopBankSave, shopJobStep, shopProfileSave, shopStoreSave } from "./shop-core";
import { allowed, currentCustomer } from "./session";
import { MAX_SHOP_DOCUMENT_BYTES, shopDocumentAdd } from "./shop-documents";
import { currentShop, purchaseOrderAct, shopPayoutSetup, startShopAgreement } from "./fulfilment";
import type { ActionState } from "./staff-actions";

// The print shop portal's writes and the provider's purchase order page. A shop member is a signed-in customer whose
// email is on the shop's member list; the database checks that on every call (app.shop_of).

async function origin(): Promise<string> {
  const h = await headers();
  return `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host") ?? "zillions.ink"}`;
}

export async function shopJobAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const me = await currentCustomer();
  if (!me) redirect("/account/login?next=/shop");
  const r = await shopJobStep(me.id, form);
  if (r.ok) revalidatePath("/shop", "layout");
  return r;
}

export async function shopProfileAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const me = await currentCustomer();
  if (!me) redirect("/account/login?next=/shop/profile");
  const r = await shopProfileSave(me.id, form);
  if (r.ok) revalidatePath("/shop", "layout");
  return r;
}

/** The shop's bank account for payouts (REQ-088): see shop-core.ts. */
export async function shopBankAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const me = await currentCustomer();
  if (!me) redirect("/account/login?next=/shop/payouts");
  const r = await shopBankSave(me.id, form);
  if (r.ok) revalidatePath("/shop", "layout");
  return r;
}

export async function shopAgreementAction(): Promise<void> {
  const me = await currentCustomer();
  if (!me) redirect("/account/login?next=/shop/agreement");
  let token: string;
  try { token = await startShopAgreement(me.id); } catch (e) { console.error(`shop agreement link: ${e instanceof Error ? e.message : "error"}`); redirect("/shop?agreement=unavailable"); }
  redirect(`/shop/agreement/${token}`);
}

export async function shopPayoutAction(): Promise<void> {
  const { home } = await currentShop();
  if (!home) redirect("/account/login?next=/shop/payouts");
  if (home.shop.role !== "owner") redirect("/shop/payouts?owner=1");
  let url: string;
  try { url = await shopPayoutSetup(home, await origin()); } catch { redirect("/shop/payouts?unavailable=1"); }
  redirect(url);
}

/** The provider's answer on its purchase order page (no sign-in: the link is the key). */
export async function purchaseOrderAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  if (!(await allowed("po_act", 10))) return { ok: false, message: "Too many tries. Wait a minute and try again." };
  const action = String(form.get("_do") ?? "");
  if (action !== "confirm" && action !== "shipped" && action !== "problem") return { ok: false, message: "That action is not available." };
  const p: Record<string, string> = {};
  for (const k of ["expected_on", "provider_ref", "carrier", "tracking", "note"]) { const v = form.get(k); if (typeof v === "string") p[k] = v.slice(0, 2000); }
  const token = String(form.get("token") ?? "");
  try { await purchaseOrderAct(token, action, p); }
  catch (e) { return { ok: false, message: dbMessage(e) }; }
  revalidatePath(`/po/${token}`);
  return { ok: true, message: action === "problem" ? "Thank you. Our production team will contact you." : "Thank you. Saved." };
}

/** The shop owner's store: see shop-core.ts. */
export async function shopStoreAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const me = await currentCustomer();
  if (!me) redirect("/account/login?next=/shop/store");
  const r = await shopStoreSave(me.id, form);
  if (r.ok) revalidatePath("/shop/store");
  return r;
}

/** The owner's plan, Free or Pro (src/server/plans.ts): a payment opens the pay page, anything else answers in place. */
export async function shopPlanAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const me = await currentCustomer();
  if (!me) redirect("/account/login?next=/shop/store");
  const { path, ...r } = await shopPlanDo(me.id, String(form.get("do") ?? ""));
  if (path) redirect(path);
  if (r.ok) revalidatePath("/shop/store");
  return r;
}

/** A document of the shop: see shop-documents.ts. */
export async function shopDocumentAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const me = await currentCustomer();
  if (!me) redirect("/account/login?next=/shop/documents");
  const file = form.get("file"), text = (k: string) => String(form.get(k) ?? "").slice(0, 200);
  if (!(file instanceof File) || file.size === 0) return { ok: false, message: "Choose a PDF, PNG or JPEG file first." };
  if (file.size > MAX_SHOP_DOCUMENT_BYTES) return { ok: false, message: "The file is larger than 20 MB." };
  const r = await shopDocumentAdd(me.id, { kind: text("kind"), title: text("title"), expires_on: text("expires_on") }, file.name, new Uint8Array(await file.arrayBuffer()));
  if (r.ok) revalidatePath("/shop", "layout");
  return r;
}
