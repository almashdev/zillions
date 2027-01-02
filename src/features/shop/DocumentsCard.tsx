import { Act } from "@/features/staff/Act";
import { Badge, Card } from "@/features/staff/kit";
import { whenEnd } from "@/features/staff/need";
import { longDay } from "@/lib/clock";
import { DOCUMENT_KINDS, DOCUMENT_STAFF, DOCUMENT_TONE, type ShopDocument } from "./documents";

const input = "h-11 px-3 border border-brand-grey-dark font-body text-sm bg-white";

/** The documents of a print shop on its staff page: what waits to be checked first, then the rest, and a way to ask for one. */
export function ShopDocumentsCard({ shop, items }: { shop: { id: string; name: string; status: string }; items: ShopDocument[] }) {
  const old = items.filter((d) => d.status === "replaced"), now = items.filter((d) => d.status !== "replaced").sort((a, b) => Number(b.status === "review") - Number(a.status === "review"));
  const line = (d: ShopDocument) => <p>{d.file && <a className="underline" href={`/staff/print-shops/${shop.id}/documents/${d.id}`} target="_blank" rel="noopener">Open the file</a>}{d.sent_at ? ` Sent ${whenEnd(d.sent_at)}` : ` Asked for ${whenEnd(d.created_at)}`}{d.expires_on ? ` ${d.status === "ended" ? "Ended" : "Ends"} ${longDay(d.expires_on)}.` : ""}{d.decided_by ? ` ${d.decided_by} decided.` : ""}</p>;
  return (
    <Card title="Documents" id="documents">
      {now.length === 0 ? <p className="font-body text-sm mb-4">None yet.</p> : <ul className="font-body text-sm flex flex-col gap-4 mb-4" data-testid="shop-documents">{now.map((d) => (
        <li key={d.id} data-row={d.id} className="border-t border-brand-grey-dark pt-3 flex flex-col gap-2 break-words">
          <p className="flex flex-wrap items-center gap-3"><strong>{d.title}</strong><Badge s={DOCUMENT_TONE[d.status]}>{DOCUMENT_STAFF[d.status]}</Badge></p>
          {line(d)}
          {d.status === "returned" && <p>Why: {d.reason}</p>}
          {d.status === "review" && <div className="flex flex-col gap-3">
            <Act action="print_shop_document_act" label="Approve" fields={{ do: "approve", id: d.id }} done="Approved."><label>It ends on (as the file says)<br /><input type="date" name="expires_on" defaultValue={d.expires_on ?? ""} className={input} /></label></Act>
            <Act action="print_shop_document_act" label="Send it back" tone="plain" fields={{ do: "return", id: d.id }} done="Sent back."><label className="basis-full">What is wrong (the shop reads it)<br /><input name="reason" required minLength={5} maxLength={500} autoComplete="off" className={`${input} w-full`} /></label></Act>
          </div>}
          {d.status === "asked" && <Act action="print_shop_document_act" label="Do not ask any more" tone="plain" fields={{ do: "take_back", id: d.id }} done="Taken back." />}
        </li>))}</ul>}
      {["approved", "active", "paused"].includes(shop.status) && <details className="font-body text-sm"><summary className="underline cursor-pointer min-h-11 flex items-center">Ask for a document</summary>
        <Act action="print_shop_document_act" label="Ask by email" fields={{ do: "ask", shop_id: shop.id }} done="Asked.">
          <label>What you need<br /><select name="kind" className={input}>{Object.entries(DOCUMENT_KINDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
          <label>Its name (for another document)<br /><input name="title" maxLength={120} autoComplete="off" className={input} /></label>
          <label className="basis-full">What to look for (they read it, optional)<br /><input name="note" maxLength={500} autoComplete="off" className={`${input} w-full`} /></label>
        </Act></details>}
      {old.length > 0 && <details className="font-body text-sm mt-2"><summary className="underline cursor-pointer min-h-11 flex items-center">Older files ({old.length})</summary><ul className="flex flex-col gap-2">{old.map((d) => <li key={d.id}><strong>{d.title}</strong> {line(d)}</li>)}</ul></details>}
    </Card>
  );
}
