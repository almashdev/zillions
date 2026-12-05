import { currentStaff } from "@/server/session";
import { staffNav } from "@/features/staff/nav";

// The portal's pages for the signed-in role. Signed out: an empty list (no sign-in details leak).
export const dynamic = "force-dynamic";
export async function GET() {
  const staff = await currentStaff();
  const items = staff ? staffNav(staff.role).map(([h, t]) => ({ t, s: h, h, g: "desks" })) : [];
  return Response.json({ items }, { headers: { "cache-control": "private, no-store" } });
}
