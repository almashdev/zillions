// What app.staff_today answers (0093): the queues with work in them, the person's To-dos and the hottest leads. The site's Today
// and the app's Today draw the same thing.
export interface Todo { id: string; title: string; detail: string | null; priority: number; due: string | null; late: boolean | null; may_done: boolean; url: string | null; created_at: string; role: string | null }
export interface Heat { score: number; level: "hot" | "warm" | "cool" | "closed"; why: string[] }
export interface HotLead { id: string; name: string; heat: Heat; value_cents: number | null; owner_name: string | null }
export interface Dash { orders_open: number; orders_today: number; paid_today_cents: number; leads_new: number; leads_unassigned: number; emails_queued: number; emails_failed: number;
  alerts: Array<{ id: string; title: string; body: string | null; url: string; tier: string; created_at: string }>;
  queues: Array<{ k: string; n: number; url: string; now: boolean }>; todos: Todo[]; hot: HotLead[] }
export const NO_DASH: Dash = { orders_open: 0, orders_today: 0, paid_today_cents: 0, leads_new: 0, leads_unassigned: 0, emails_queued: 0, emails_failed: 0, alerts: [], queues: [], todos: [], hot: [] };
export const HEAT_WORD: Record<Heat["level"], string> = { hot: "Hot", warm: "Warm", cool: "Cool", closed: "" };
/** The newest alerts, one line per kind: five leads that wait are one line with the number, not five lines. */
export function topAlerts(alerts: Dash["alerts"], max = 4): Array<Dash["alerts"][number] & { n: number }> {
  const by = new Map<string, Dash["alerts"][number] & { n: number }>();
  for (const a of alerts) { const g = by.get(a.title); if (g) g.n++; else by.set(a.title, { ...a, n: 1 }); }
  return [...by.values()].slice(0, max);
}
