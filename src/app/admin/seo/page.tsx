import { longDay } from "@/lib/clock";
import { Act } from "@/features/staff/Act";
import { Badge, Card, Kv, PageHead, Tiles } from "@/features/staff/kit";
import { needStaff, read, when } from "@/features/staff/need";
import { Listed } from "@/features/staff/Listed";
import { rewriteReasonText } from "@almash/kit/seo";
import { env } from "@/server/env";

export const metadata = { title: "Search" };
interface Seo {
  link: { status: string; account_email: string | null; property: string | null; last_sync_at: string | null; last_error: string | null; window_start: string | null; window_end: string | null;
    clicks: number; impressions: number; ctr: number | null; position: number | null; sitemap_at: string | null; sitemap_error: string | null };
  pages: Array<{ path: string; clicks: number; impressions: number; ctr: number | null; position: number | null }>; queries: Array<{ query: string; clicks: number; impressions: number }>;
  index: Record<string, number>; rewrite: Array<{ path: string; reason: string; impressions: number; position: number | null }>;
}
const WHY: Record<string, string> = { connected: "Google Search Console is connected. The first figures arrive within a day.", refused: "Google did not give access to Search Console. Connect again and leave the Search Console box ticked.", keys: "The Google app keys are not set on the server yet (docs/handoff/OWNER_STEPS.md)." };
const n1 = (v: number | null) => (v === null ? "" : v.toFixed(1));

export default async function AdminSeo({ searchParams }: { searchParams: Promise<{ why?: string }> }) {
  const staff = await needStaff();
  const d = await read<Seo>(staff, "admin_read", "seo");
  if (!d) return <p className="adm-empty">This page is for administrators.</p>;
  const l = d.link, why = WHY[(await searchParams).why ?? ""];
  const canConnect = env.gscFake || (!!env.google.clientId && !!env.google.clientSecret);
  return (
    <>
      <PageHead title="Search" kicker="Admin" purpose="What Google shows and what people click, read once a day.">
        {l.status === "not_connected" ? (canConnect ? <a data-bm="sm" href="/admin/seo/connect" className="h-11 px-4 inline-flex items-center bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-xs">Connect Google Search Console</a> : null)
          : <Act action="gsc_disconnect" label="Disconnect" tone="plain" done="Disconnected." />}
      </PageHead>
      {why && <p role="status" className="adm-empty mb-4">{why}</p>}
      {!canConnect && l.status === "not_connected" && <p className="adm-empty mb-4">{WHY.keys}</p>}
      <Card title="Connection" aside={<Badge s={l.status} />} tone={l.status === "error" ? "warn" : undefined}>
        <Kv rows={[["Google account", l.account_email], ["Property", l.property], ["Last read", l.last_sync_at ? when(l.last_sync_at) : null], ["Days covered", l.window_start ? `${longDay(l.window_start)} to ${longDay(l.window_end!)}` : null],
          ["Sitemap sent", l.sitemap_at ? when(l.sitemap_at) : null], ["Sitemap problem", l.sitemap_error], ["Last problem", l.last_error]]} />
      </Card>
      {l.last_sync_at && <Tiles items={[{ k: "Clicks", v: String(l.clicks) }, { k: "Times shown", v: String(l.impressions) }, { k: "Click rate", v: l.ctr === null ? "" : `${(l.ctr * 100).toFixed(1)}%` }, { k: "Average position", v: n1(l.position) }]} />}
      <Card title="Pages">
        {d.pages.length === 0 ? <p className="small muted">No figures yet.</p> : (
          <Listed id="seo-pages"><div className="adm-scroll" tabIndex={0}><table className="adm-table"><thead><tr><th>Page</th><th className="num">Clicks</th><th className="num">Shown</th><th className="num">Position</th></tr></thead>
            <tbody>{d.pages.map((p) => <tr key={p.path}><td data-l="Page">{p.path}</td><td data-l="Clicks" className="num">{p.clicks}</td><td data-l="Shown" className="num">{p.impressions}</td><td data-l="Position" className="num">{n1(p.position)}</td></tr>)}</tbody></table></div></Listed>
        )}
      </Card>
      <Card title="Searches">
        {d.queries.length === 0 ? <p className="small muted">No figures yet.</p> : (
          <Listed id="seo-searches"><div className="adm-scroll" tabIndex={0}><table className="adm-table"><thead><tr><th>Search</th><th className="num">Clicks</th><th className="num">Shown</th></tr></thead>
            <tbody>{d.queries.map((q) => <tr key={q.query}><td data-l="Search">{q.query}</td><td data-l="Clicks" className="num">{q.clicks}</td><td data-l="Shown" className="num">{q.impressions}</td></tr>)}</tbody></table></div></Listed>
        )}
      </Card>
      <Card title="Pages worth rewriting" aside={<span className="small muted">Position 8 to 20, or shown 50 times with under 1% clicks</span>}>
        {d.rewrite.length === 0 ? <p className="small muted">None right now.</p> : <Kv rows={d.rewrite.map((r) => [r.path, `${rewriteReasonText(r.reason)}, shown ${r.impressions} times, position ${n1(r.position)}`])} />}
      </Card>
      <Card title="Index state of inspected pages">
        {Object.keys(d.index).length === 0 ? <p className="small muted">No page inspected yet.</p> : <Kv rows={Object.entries(d.index).map(([k, v]) => [k, String(v)])} />}
      </Card>
    </>
  );
}
