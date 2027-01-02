import { longDay } from "@/lib/clock";
import { Live } from "@/features/staff/Live";
import { Badge, Card, Kv, PageHead } from "@/features/staff/kit";
import { needStaff, read, when, whenEnd } from "@/features/staff/need";
import { cad } from "@/features/orders/OrderSummary";

export const metadata = { title: "Server" };
interface Ops {
  heartbeats: Array<{ name: string; at: string; ok: boolean; detail: Record<string, unknown> }>; problems: Array<{ code: string; message: string; since: string }>;
  site: { problem: string | null; since: string | null } | null; schema: number;
  usage: Array<{ day: string; db_bytes: number; orders: number; paid_cents: number; leads: number; emails_sent: number; texts_sent: number; visitors: number }>;
  pages: { limit_ms: number; openings: number; rows: Array<{ route: string; openings: number; usual_ms: number; slow_ms: number; slow: boolean }> };
  jobs: Array<{ name: string; at: string; ok: boolean; ms: number; error: string | null }>;
}
const NAME: Record<string, string> = { backup: "Nightly backup", backup_offsite: "Copy of the backup off the server", restore_test: "Weekly restore test", disk: "Disk space", deploy: "Last deploy", watchdog: "Watchdog" };
const seconds = (ms: number) => `${(ms / 1000).toFixed(ms < 1000 ? 2 : 1)} s`;
const mb = (b: number) => `${(b / 1048576).toFixed(1)} MB`;

export default async function AdminOps() {
  const staff = await needStaff();
  const d = await read<Ops>(staff, "admin_read", "ops");
  if (!d) return <p className="adm-empty">This page is for administrators.</p>;
  const problems = [...d.problems.map((p) => ({ message: p.message, since: p.since })), ...(d.site?.problem ? [{ message: d.site.problem, since: d.site.since ?? "" }] : [])];
  return (
    <>
      <Live topics={["alerts"]} />
      <PageHead title="Server" kicker="Admin" purpose="A missing or failed report emails the team." />
      <Card title="Problems now" tone={problems.length ? "warn" : undefined}>
        {problems.length === 0 ? <p className="small muted">Nothing is wrong right now.</p> : <ul className="small">{problems.map((p) => <li key={p.message}>{p.message} Since {whenEnd(p.since)}</li>)}</ul>}
      </Card>
      <Card title="Reports from the server" aside={<span className="small muted">Database schema {String(d.schema).padStart(4, "0")}</span>}>
        {d.heartbeats.length === 0 ? <p className="small muted">No report yet. The server sends them once it is set up (docs/hosting).</p> : (
          <div className="adm-scroll" tabIndex={0}><table className="adm-table"><thead><tr><th>Report</th><th>State</th><th>Last</th><th>Detail</th></tr></thead>
            <tbody>{d.heartbeats.map((h) => <tr key={h.name}><td data-l="Report">{NAME[h.name] ?? h.name}</td><td data-l="State"><Badge s={h.ok ? "ok" : "failed"} /></td><td data-l="Last">{when(h.at)}</td>
              <td data-l="Detail">{Object.entries(h.detail).map(([k, v]) => `${k.replace(/_/g, " ")}: ${String(v)}`).join(", ")}</td></tr>)}</tbody></table></div>
        )}
      </Card>
      <div id="pages" className="scroll-mt-24"><Card title="How fast pages open" aside={<span className="small muted">Last 7 days, slowest first</span>} tone={d.pages.rows.some((p) => p.slow) ? "warn" : undefined}>
        <p className="small muted mb-2">The time our server takes for each page of staff, customers, print shops, partners and investors. A page is slow when a quarter of its openings take longer than {d.pages.limit_ms / 1000} s, with at least {d.pages.openings} openings in a day. Then an Admin gets one To do. The limit is in Settings.</p>
        {d.pages.rows.length === 0 ? <p className="small muted">No page was opened yet. The times are written each minute.</p> : (
          <div className="adm-scroll" tabIndex={0}><table className="adm-table"><thead><tr><th>Page</th><th>State</th><th className="num">Opened</th><th className="num">Usual</th><th className="num">Slowest quarter from</th></tr></thead>
            <tbody>{d.pages.rows.map((p) => <tr key={p.route}><td data-l="Page" className="break-all">{p.route}</td><td data-l="State"><Badge s={p.slow ? "late" : "ok"}>{p.slow ? "Slow" : "Fast"}</Badge></td><td data-l="Opened" className="num">{p.openings}</td><td data-l="Usual" className="num">{seconds(p.usual_ms)}</td><td data-l="Slowest quarter from" className="num">{seconds(p.slow_ms)}</td></tr>)}</tbody></table></div>
        )}
      </Card></div>
      <Card title="Usage by day">
        {d.usage.length === 0 ? <p className="small muted">The first day is recorded tonight.</p> : (
          <div className="adm-scroll" tabIndex={0}><table className="adm-table"><thead><tr><th>Day</th><th className="num">Orders</th><th className="num">Paid</th><th className="num">Leads</th><th className="num">Visitors</th><th className="num">Emails</th><th className="num">Texts</th><th className="num">Database</th></tr></thead>
            <tbody>{d.usage.map((u) => <tr key={u.day}><td data-l="Day">{longDay(u.day)}</td><td data-l="Orders" className="num">{u.orders}</td><td data-l="Paid" className="num">{cad(u.paid_cents)}</td><td data-l="Leads" className="num">{u.leads}</td><td data-l="Visitors" className="num">{u.visitors}</td><td data-l="Emails" className="num">{u.emails_sent}</td><td data-l="Texts" className="num">{u.texts_sent}</td><td data-l="Database" className="num">{mb(u.db_bytes)}</td></tr>)}</tbody></table></div>
        )}
      </Card>
      <Card title="Timed jobs: failures and the daily run">
        {d.jobs.length === 0 ? <p className="small muted">No failure recorded in the last 30 days.</p> : <Kv rows={d.jobs.map((j, i) => [`${when(j.at)} ${j.name} (${i + 1})`, j.ok ? `ok, ${j.ms} ms` : `failed: ${j.error ?? "error"}`])} />}
      </Card>
    </>
  );
}
