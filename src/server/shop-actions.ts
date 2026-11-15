"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { call, clearCache, dbMessage } from "./db";
import { saveDesign, sniffDesign } from "./storage";
import { allowed, currentCustomer } from "./session";
import { currentShop, purchaseOrderAct, shopPayoutSetup, startShopAgreement } from "./fulfilment";
import type { ActionState } from "./staff-actions";
import { shopFields } from "@/features/shop/fields";

// The print shop portal's writes and the provider's purchase order page. A shop member is a signed-in customer whose
// email is on the shop's member list; the database checks that on every call (app.shop_of).
const STEPS = ["blanks_received", "printing", "printed", "shipped", "delivered", "issue"] as const;

async function origin(): Promise<string> {
  const h = await headers();
  return `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host") ?? "zillions.ink"}`;
}

export async function shopJobAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const me = await currentCustomer();
  if (!me) redirect("/account/login?next=/shop");
  if (!(await allowed("shop_act", 30))) return { ok: false, message: "Too many tries. Wait a minute and try again." };
  const step = String(form.get("_do") ?? "");
  if (!(STEPS as readonly string[]).includes(step)) return { ok: false, message: "That action is not available." };
  const p: Record<string, string> = {};
  for (const k of ["carrier", "tracking", "kind", "note"]) { const v = form.get(k); if (typeof v === "string") p[k] = v.slice(0, 2000); }
  const checks = form.getAll("checks").filter((v): v is string => typeof v === "string").slice(0, 20);
  try { await call("shop_job_act", me.id, String(form.get("id") ?? ""), step, { ...p, checks }); }
  catch (e) { return { ok: false, message: dbMessage(e) }; }
  revalidatePath("/shop", "layout");
  return { ok: true, message: step === "issue" ? "Sent. Our production team has it and will reply." : "Saved." };
}

export async function shopProfileAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const me = await currentCustomer();
  if (!me) redirect("/account/login?next=/shop/profile");
  try { await call("shop_profile_save", me.id, shopFields(form)); }
  catch (e) { return { ok: false, message: dbMessage(e) }; }
  revalidatePath("/shop", "layout");
  return { ok: true, message: "Profile saved." };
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

/** The shop owner's store: name, colours, logo (PNG or JPEG, read from the bytes), markup, contact, own domain. */
export async function shopStoreAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const me = await currentCustomer();
  if (!me) redirect("/account/login?next=/shop/store");
  if (!(await allowed("shop_store", 20))) return { ok: false, message: "Too many tries. Wait a minute and try again." };
  const p: Record<string, unknown> = {};
  for (const k of ["slug", "name", "tagline", "primary", "secondary", "contact_email", "contact_phone", "custom_domain"]) { const v = form.get(k); if (typeof v === "string") p[k] = v.trim().slice(0, 200); }
  const markup = String(form.get("markup_pct") ?? "").trim();
  if (markup) { const n = Number(markup); if (!Number.isFinite(n)) return { ok: false, message: "Enter the markup as a number, like 25." }; p.markup_pct = n; }
  const logo = form.get("logo");
  if (logo instanceof File && logo.size > 0) {
    if (logo.size > 2_000_000) return { ok: false, message: "The logo is larger than 2 MB. Save a smaller PNG or JPEG." };
    const bytes = new Uint8Array(await logo.arrayBuffer());
    const kind = sniffDesign(bytes);
    if (!kind || !["png", "jpg"].includes(kind.ext)) return { ok: false, message: "Upload the logo as a PNG or JPEG." };
    const saved = await saveDesign(bytes, "designs");
    if (!saved.ok) return { ok: false, message: saved.message };
    p.logo_url = `/files/${saved.key}`;
  }
  try { await call("shop_store_save", me.id, p); }
  catch (e) { return { ok: false, message: dbMessage(e) }; }
  clearCache("tenant_map");
  revalidatePath("/shop/store");
  return { ok: true, message: "Store saved. Changes show on your store within a minute." };
}

