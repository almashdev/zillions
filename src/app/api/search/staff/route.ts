import { currentStaff, door } from "@/server/session";
import { staffNav } from "@/features/staff/nav";
import { matchPages, type FoundGroup } from "@/features/search/staff-pages";

// ?q= answers the portal pages and the records (orders, leads, quotes, customers, jobs, shops) the signed-in person may open.
// Signed out: nothing, and no sign that anything exists.
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const headers = { "cache-control": "private, no-store" }, q = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 80);
  const staff = await currentStaff();
  if (!staff) return Response.json({ items: [], q, groups: [], signedIn: false }, { headers });
  if (q.length < 2) return Response.json({ items: [], q, groups: [], signedIn: true }, { headers });
  const pages = matchPages(staffNav(staff.role), q);
  const found = await door<FoundGroup[]>(staff, "staff_read", "search", { q }).catch(() => null);
  return Response.json({ items: [], q, signedIn: true, groups: [...pages, ...(found ?? [])].filter((g) => g.rows.length), ...(found ? {} : { message: "Records could not be searched. Try again." }) }, { headers });
}
