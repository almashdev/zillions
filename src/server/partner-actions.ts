"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { dbMessage } from "./db";
import { portalKey } from "./partners";
import { currentStaff, door } from "./session";
import type { ActionState } from "./staff-actions";

// Finance and Admin add a referral partner or change one. A new partner (or "send a new private link") gets a fresh
// portal key: the raw key goes in the welcome email only, the database keeps its hash and checks the role.
export async function partnerSaveAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const staff = await currentStaff();
  if (!staff) redirect("/sso/start");
  const id = String(form.get("id") ?? "");
  const p: Record<string, unknown> = {};
  for (const k of ["name", "email", "code", "kind", "notes", "status"]) { const v = form.get(k); if (typeof v === "string" && v.trim()) p[k] = v.trim().slice(0, 2000); }
  const pct = String(form.get("commission_pct") ?? "").trim();
  if (pct) p.commission_pct = Number(pct);
  if (id) p.id = id;
  if (!id || form.get("new_key") === "on") { const k = portalKey(); p.portal_sha256 = k.hash; p.portal_token = k.token; }
  if (!id) {
    const missing = [!p.name && "the name", !p.email && "the email", !p.code && "the link code"].filter(Boolean);
    if (missing.length) return { ok: false, message: `Add ${missing.join(", ")}.` };
  }
  try { await door(staff, "staff_do", "partner_save", p); }
  catch (e) { return { ok: false, message: dbMessage(e) }; }
  revalidatePath("/staff/partners", "layout");
  return { ok: true, message: id ? (p.portal_token ? "Saved. A new private link is on its way to the partner." : "Saved.") : "Partner added. Their link and private page are on their way by email." };
}
