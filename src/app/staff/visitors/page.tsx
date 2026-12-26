import "@almash/kit/lens/lens.css";
import "@almash/kit/live-map/live-map.css";
import { SOUTHERN_ONTARIO } from "@almash/kit/live-map";
import { LiveMap } from "@almash/kit/live-map/LiveMap";
import { LensPanel } from "@/features/staff/ClientPanels";
import { Live } from "@/features/staff/Live";
import { PageHead } from "@/features/staff/kit";
import { needStaff, read, when } from "@/features/staff/need";
import { Listed } from "@almash/kit/list/listed";
import { liveMap } from "@/server/live-map";

export const metadata = { title: "Visitors" };
interface V { visitor: string; pages: number; last_path: string; last_at: string; score: number; place: string | null; source: string | null }

// The Live map (kit live-map), then the visitors of the last 30 minutes with an intent score (page 1, product 3, cart 8, quote form 10, checkout 15).
// Every staff role sees this page. No visitor is identified: the key is a salted daily hash, shortened.
export default async function Visitors() {
  const staff = await needStaff();
  const [got, now] = await Promise.all([read<V[]>(staff, "staff_read", "visitors"), liveMap.first(staff)]), rows = got ?? [];
  return (
    <>
      <Live topics={["visitors"]} />
      <PageHead title="Visitors" purpose="Who is on the site and how likely each is to order." />
      <LiveMap endpoint="/api/staff/live-map" initial={now} home={SOUTHERN_ONTARIO} theme="light" words={{ area: "Ontario", order: "Order", leads: "Leads and orders" }} />
      <h2 className="font-heading text-xl mt-8 mb-3">Last 30 minutes, by intent</h2>
      <Listed id="visitors" filters={["Place", "Came from"]}><div role="region" aria-label="Visitors" tabIndex={0} className="overflow-x-auto bg-white border border-brand-grey-dark">
        <table className="w-full font-body text-sm">
          <caption className="sr-only">Visitors in the last 30 minutes, most recent first</caption>
          <thead><tr className="text-left bg-brand-grey"><th scope="col" className="p-3">Visitor</th><th scope="col" className="p-3">Looking at</th><th scope="col" className="p-3 text-right">Pages</th><th scope="col" className="p-3 text-right">Intent</th><th scope="col" className="p-3">Place</th><th scope="col" className="p-3">Came from</th><th scope="col" className="p-3">Last seen</th></tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={7} className="p-6 text-center">Nobody is on the site right now.</td></tr>}
            {rows.map((v) => <tr key={v.visitor} className="border-t border-brand-grey-dark"><th data-l="Visitor" scope="row" className="p-3 text-left font-mono">{v.visitor}</th><td data-l="Looking at" className="p-3">{v.last_path}</td><td data-l="Pages" className="p-3 text-right">{v.pages}</td>
              <td data-l="Intent" className={`p-3 text-right font-semibold ${v.score >= 15 ? "text-brand-red" : ""}`}>{v.score}</td><td data-l="Place" className="p-3">{v.place ?? ""}</td><td data-l="Came from" className="p-3">{v.source ?? "Direct"}</td><td data-l="Last seen" className="p-3">{when(v.last_at)}</td></tr>)}
          </tbody>
        </table>
      </div></Listed>
      {(staff.role === "admin" || staff.role === "sales") && <section aria-labelledby="lens-h" className="mt-8"><h2 id="lens-h" className="font-heading text-xl mb-3">Lens</h2><LensPanel admin={staff.role === "admin"} /></section>}
    </>
  );
}
