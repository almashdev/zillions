import { calendarFeed, type FeedEvent } from "@/lib/calendar";
import { call } from "@/server/db";
import { originOf } from "@/server/http";
import { allowed } from "@/server/session";

const gone = (status = 404) => new Response(null, { status, headers: { "cache-control": "no-store", "x-robots-tag": "noindex" } });
// One staff member's private calendar (0248): the address is the key. A new address, or a person who left, closes the old one.
export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const token = (await params).token.replace(/\.ics$/, "");
  if (!/^[0-9a-f]{64}$/.test(token)) return gone();
  if (!(await allowed("calendar_feed", 120, "1 hour"))) return gone(429);
  const f = await call<{ name: string; events: FeedEvent[] } | null>("calendar_feed", token);
  if (!f) return gone();
  return new Response(calendarFeed(f.name, f.events, originOf(req)), { headers: { "content-type": "text/calendar; charset=utf-8", "cache-control": "private, no-store", "x-robots-tag": "noindex", "content-disposition": 'inline; filename="zillions.ics"' } });
}
