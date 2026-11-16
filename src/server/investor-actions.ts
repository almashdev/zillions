"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createSignRequest } from "@almash/kit/esign";
import { INPUT_FIELDS } from "@/features/investors/model";
import { dbMessage } from "./db";
import { portalKey } from "./partners";
import { esign } from "./proofs";
import { currentStaff, door } from "./session";
import type { ActionState } from "./staff-actions";

// Investor writes that need the server first: a private page key (raw key in the email only, the hash in the
// database), the agreement sign link (kit e-sign), and the model assumptions read from the form.
async function staffOrSignIn() { const s = await currentStaff(); if (!s) redirect("/sso/start"); return s; }

export async function investorSaveAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const staff = await staffOrSignIn();
  const id = String(form.get("id") ?? "");
  const p: Record<string, unknown> = {};
  for (const k of ["name", "email", "phone", "notes", "status"]) { const v = form.get(k); if (typeof v === "string" && v.trim()) p[k] = v.trim().slice(0, 1000); }
  if (id) p.id = id;
  if (!id) { const missing = [!p.name && "the name", !p.email && "the email"].filter(Boolean); if (missing.length) return { ok: false, message: `Add ${missing.join(" and ")}.` }; }
  if (!id || form.get("new_key") === "on") { const k = portalKey(); p.portal_sha256 = k.hash; p.portal_token = k.token; }
  try { await door(staff, "admin_do", "investor_save", p); } catch (e) { return { ok: false, message: dbMessage(e) }; }
  revalidatePath("/staff/investors", "layout");
  return { ok: true, message: id ? (p.portal_token ? "Saved. A new private link is on its way." : "Saved.") : "Investor added. Their private page link is on its way by email." };
}

export async function investmentSendAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const staff = await staffOrSignIn();
  const id = String(form.get("id") ?? "");
  try {
    const f = await door<{ investment_id: string; investor_id: string; signer_name: string; signer_email: string; fields: Record<string, string> }>(staff, "admin_read", "investment_agreement_fields", { id });
    const r = await createSignRequest(esign, { staffId: staff.id, kind: "investment_agreement", subject: `investment:${f.investment_id}`, partyId: f.investor_id, signerName: f.signer_name,
      signerEmail: f.signer_email, fields: f.fields, expiresIn: "30 days" });
    await door(staff, "admin_do", "investment_agreement_link", { id, sign_request_id: r.id, token: r.token });
  } catch (e) { return { ok: false, message: dbMessage(e) }; }
  revalidatePath("/staff/investors", "layout");
  return { ok: true, message: "The agreement is on its way to the investor to sign." };
}

export async function modelSaveAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const staff = await staffOrSignIn();
  const inputs: Record<string, unknown> = {};
  for (const f of INPUT_FIELDS) {
    const v = String(form.get(f.key) ?? "").trim();
    if (f.key === "launchMonth") { if (!/^\d{4}-\d{2}$/.test(v)) return { ok: false, message: "Write the first month as YYYY-MM." }; inputs[f.key] = v; continue; }
    if (v === "") { if (f.nullable) inputs[f.key] = null; continue; }
    const n = Number(v);
    if (!Number.isFinite(n)) return { ok: false, message: `${f.label}: write a number.` };
    inputs[f.key] = n;
  }
  for (const k of ["hires", "raises", "oneTime"]) {
    const v = String(form.get(k) ?? "").trim();
    if (!v) { inputs[k] = []; continue; }
    try { const x = JSON.parse(v); if (!Array.isArray(x)) throw new Error("list"); inputs[k] = x.slice(0, 50); }
    catch { return { ok: false, message: `${k}: write a list in brackets, like [{"month":"2027-03","amount":25000}].` }; }
  }
  try { await door(staff, "admin_do", "finance_model_save", { inputs }); } catch (e) { return { ok: false, message: dbMessage(e) }; }
  revalidatePath("/staff/money/model");
  return { ok: true, message: "Saved. The sheets below use the new assumptions." };
}
