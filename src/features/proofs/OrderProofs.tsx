import { call } from "@/server/db";
import { day } from "@/features/orders/OrderSummary";

interface Proof { id: string; version: number; status: string; note: string | null; changes_note: string | null; sent_at: string | null; decided_at: string | null; document_id: string; filename: string | null; signed_document_id: string | null; signed_at: string | null }
const STATE: Record<string, string> = { sent: "Waiting for your approval", approved: "Approved", changes: "You asked for changes", replaced: "Replaced by a newer proof" };

/** The customer's proofs on the order page (by the order's token): review and sign the open one, download each file
 *  and the signed approval. */
export async function OrderProofs({ token }: { token: string }) {
  const proofs = await call<Proof[]>("order_proofs_public", token);
  if (proofs.length === 0) return null;
  return (
    <section aria-labelledby="proofs" className="mt-10">
      <h2 id="proofs" className="text-2xl mb-4">Artwork proofs</h2>
      <ol className="flex flex-col gap-3">
        {proofs.map((p) => (
          <li key={p.id} className="border border-brand-grey-dark bg-white p-4 font-body text-sm">
            <p className="font-semibold">Proof {p.version}: {STATE[p.status] ?? p.status}{p.decided_at ? `, ${day(p.decided_at)}` : ""}</p>
            {p.note && <p className="mt-1 whitespace-pre-line">{p.note}</p>}
            {p.changes_note && <p className="mt-1 text-brand-black/70">Your changes: {p.changes_note}</p>}
            <p className="mt-2 flex flex-wrap gap-4">
              <a className="underline" href={`/order/${token}/files/${p.document_id}`} target="_blank" rel="noopener">See proof {p.version}</a>
              {p.signed_document_id && <a className="underline" href={`/order/${token}/files/${p.signed_document_id}`} target="_blank" rel="noopener">Signed approval (PDF)</a>}
            </p>
            {p.status === "sent" && (
              <form method="post" action={`/order/${token}/proof`} className="mt-3">
                <button data-bm="sm" className="h-11 px-6 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-xs">Review and approve</button>
              </form>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
