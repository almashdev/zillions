import { currentStaff } from "@/server/session";
import { STAFF_FILES } from "@/server/staff-files";

// The agreement a print shop signed, for Admin, Production and Finance (src/server/staff-files.ts, shared with the native app).
export const dynamic = "force-dynamic";
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const staff = await currentStaff();
  return staff ? STAFF_FILES.shop_agreement!(staff, { id: (await ctx.params).id }) : new Response("Not found", { status: 404 });
}
