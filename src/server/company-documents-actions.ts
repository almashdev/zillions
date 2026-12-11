"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { companyDocumentAdd, MAX_COMPANY_DOCUMENT_BYTES } from "./company-documents";
import { currentStaff } from "./session";
import type { ActionState } from "./staff-actions";

// Admin > Company documents: the form's file goes to the shared save (src/server/company-documents.ts).
export async function companyDocumentFile(_prev: ActionState, form: FormData): Promise<ActionState> {
  const staff = await currentStaff();
  if (!staff) redirect("/sso/start");
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, message: "Choose a PDF, PNG or JPEG file first." };
  if (file.size > MAX_COMPANY_DOCUMENT_BYTES) return { ok: false, message: "The file is larger than 20 MB." };
  const r = await companyDocumentAdd(staff, String(form.get("document") ?? ""), String(form.get("note") ?? ""), new Uint8Array(await file.arrayBuffer()));
  if (r.ok) revalidatePath("/admin/company-documents");
  return r;
}
