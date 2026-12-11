import { currentStaff } from "@/server/session";
import { STAFF_FILES } from "@/server/staff-files";

// One version of a company document, for an Admin only (src/server/staff-files.ts, shared with the native app).
export const dynamic = "force-dynamic";
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const staff = await currentStaff();
  return staff ? STAFF_FILES.company_document_file!(staff, { id: (await ctx.params).id }) : new Response("Not found", { status: 404 });
}
