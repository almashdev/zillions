import { currentStaff, door } from "@/server/session";
import { files } from "@/server/storage";

// One version of a company document, for an Admin only. Never inline: the file downloads under a sandboxing policy.
export const dynamic = "force-dynamic";
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const staff = await currentStaff();
  if (!staff || !/^[0-9a-f-]{36}$/.test((await ctx.params).id)) return new Response("Not found", { status: 404 });
  let f: { key: string; content_type: string; title: string; version: number };
  try { f = await door(staff, "admin_read", "company_document_file", { id: (await ctx.params).id }); } catch { return new Response("Not found", { status: 404 }); }
  const got = await files().get(f.key);
  if (!got) return new Response("Not found", { status: 404 });
  const ext = f.key.split(".").pop();
  const name = `${f.title.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "document"}-v${f.version}.${ext}`;
  return new Response(Buffer.from(got.body), { headers: { "content-type": f.content_type, "content-disposition": `attachment; filename="${name}"`, "cache-control": "private, no-store",
    "x-content-type-options": "nosniff", "content-security-policy": "default-src 'none'; sandbox", "x-robots-tag": "noindex" } });
}
