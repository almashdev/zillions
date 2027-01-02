import { FileForm } from "@/features/staff/FileForm";
import { Badge, Card, PageHead } from "@/features/staff/kit";
import { Live } from "@/features/staff/Live";
import { DOCUMENT_ACCEPT, DOCUMENT_KINDS, DOCUMENT_STATUS, DOCUMENT_TONE, type ShopDocument } from "@/features/shop/documents";
import { NotMember } from "@/features/shop/NotMember";
import { longDay } from "@/lib/clock";
import { currentCustomer } from "@/server/session";
import { shopDocumentAction } from "@/server/shop-actions";
import { shopDocuments } from "@/server/shop-documents";

export const metadata = { title: "Documents" };
export const dynamic = "force-dynamic";
const input = "h-11 px-3 border border-brand-grey-dark font-body text-sm bg-white";
const waits = (d: ShopDocument) => d.status === "asked" || d.status === "returned" || d.status === "ended";

const End = ({ need }: { need: boolean }) => <label>Ends on{need ? "" : " (if it has an end)"}<br /><input type="date" name="expires_on" required={need} className={`mt-1 ${input}`} /></label>;

// The papers of the shop: what we asked for, what we are checking, and what is approved until when.
export default async function ShopDocumentsPage() {
  const me = await currentCustomer(), v = me && (await shopDocuments(me.id));
  if (!v) return <NotMember email={me?.email ?? ""} />;
  return (
    <>
      <Live topics={["fulfilment"]} />
      <PageHead title="Documents" purpose="Insurance, tax form and other papers. Only your shop and our team see them." />
      <ul className="flex flex-col gap-3 mb-8" data-testid="shop-documents">
        {v.items.length === 0 && <li className="adm-empty">Nothing here yet. We email you when we need a document. You can also send one below.</li>}
        {v.items.map((d) => (
          <li key={d.id} data-row={d.id} className={`bg-white border border-brand-grey-dark p-4 font-body text-sm flex flex-col gap-2 ${waits(d) ? "border-l-4 border-l-brand-red" : ""}`}>
            <p className="flex flex-wrap items-center gap-3"><strong className="text-base">{d.title}</strong><Badge s={DOCUMENT_TONE[d.status]}>{DOCUMENT_STATUS[d.status]}</Badge></p>
            {d.note && d.status === "asked" && <p className="break-words">{d.note}</p>}
            {d.status === "returned" && <p className="break-words"><strong>What to change:</strong> {d.reason}</p>}
            {d.expires_on && <p>{d.status === "ended" ? "Ended" : "Ends"} on {longDay(d.expires_on)}.</p>}
            {d.file && <p><a className="underline inline-flex items-center min-h-11" href={`/shop/documents/file/${d.id}`} target="_blank" rel="noopener">See the file</a></p>}
            {waits(d) && v.owner && <FileForm run={shopDocumentAction} label="Send it" accept={DOCUMENT_ACCEPT} fields={{ kind: d.kind, title: d.title }}><End need={d.kind === "insurance"} /></FileForm>}
          </li>))}
      </ul>
      {v.owner ? <Card title="Send a document">
        <FileForm run={shopDocumentAction} label="Send" accept={DOCUMENT_ACCEPT}>
          <label>What it is<br /><select name="kind" className={`mt-1 ${input}`}>{Object.entries(DOCUMENT_KINDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
          <label>Its name (for another document)<br /><input name="title" maxLength={120} className={`mt-1 ${input}`} /></label>
          <End need={false} />
        </FileForm>
        <p className="font-body text-sm text-brand-black/70 mt-3">PDF, PNG or JPEG, 20 MB at most. Insurance needs the day it ends.</p>
      </Card> : <p className="font-body text-sm">The owner of the shop sends documents.</p>}
    </>
  );
}
