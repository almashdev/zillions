"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { storageKey } from "@almash/kit/security";
import { dbMessage } from "./db";
import { currentStaff, door } from "./session";
import { files } from "./storage";
import type { ActionState } from "./staff-actions";

// Admin > Company documents: the file is checked here (size, and what it is read from its bytes), stored under a key the
// server makes, then the database records it as the document's next version.
const MAX = 20 * 1024 * 1024;
function sniff(b: Uint8Array): { ext: "pdf" | "png" | "jpg"; type: string } | null {
  if (Buffer.from(b.subarray(0, 5)).toString("latin1") === "%PDF-") return { ext: "pdf", type: "application/pdf" };
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return { ext: "png", type: "image/png" };
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { ext: "jpg", type: "image/jpeg" };
  return null;
}

export async function companyDocumentFile(_prev: ActionState, form: FormData): Promise<ActionState> {
  const staff = await currentStaff();
  if (!staff) redirect("/sso/start");
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, message: "Choose a PDF, PNG or JPEG file first." };
  if (file.size > MAX) return { ok: false, message: "The file is larger than 20 MB." };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = sniff(bytes);
  if (!kind) return { ok: false, message: "Upload a PDF, PNG or JPEG file." };
  const key = storageKey("company-documents", kind.ext);
  try {
    // the database refuses a non-Admin before anything is stored
    await door(staff, "admin_read", "company_documents", {});
    await files().put(key, bytes, kind.type);
    await door(staff, "admin_do", "company_document_file_add", { document: String(form.get("document") ?? ""), key, content_type: kind.type, size: bytes.length,
      sha256: createHash("sha256").update(bytes).digest("hex"), note: String(form.get("note") ?? "").slice(0, 500) });
  } catch (e) { return { ok: false, message: dbMessage(e) }; }
  revalidatePath("/admin/company-documents");
  return { ok: true, message: "Saved as the new version." };
}
