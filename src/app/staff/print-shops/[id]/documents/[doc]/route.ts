import { currentStaff } from "@/server/session";
import { STAFF_FILES } from "@/server/staff-files";

// A document a print shop sent, for Admin, Production and Finance (src/server/staff-files.ts, shared with the native app).
export const dynamic = "force-dynamic";
export async function GET(_req: Request, ctx: { params: Promise<{ doc: string }> }) {
  const staff = await currentStaff();
  return staff ? STAFF_FILES.shop_document!(staff, { id: (await ctx.params).doc }) : new Response("Not found", { status: 404 });
}
