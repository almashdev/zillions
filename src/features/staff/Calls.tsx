import { Suspense } from "react";
import { callLines, type PhoneOf } from "@/server/calls";
import type { Staff } from "@/server/session";

async function Lines({ staff, of }: { staff: Staff; of: PhoneOf }) {
  const r = await callLines(staff, of);
  if ("message" in r) return <p className="font-body text-sm">{r.message}</p>;
  if (!r.lines.length) return <p className="font-body text-sm">No call or text on the shared line yet.</p>;
  return <ol className="font-body text-sm">{r.lines.map((l) => <li key={l.id} className="border-t border-brand-grey-dark py-2 break-words"><strong>{l.what}</strong> <span className="text-brand-black/70">{l.at}</span>{l.words && <span className="block whitespace-pre-line">{l.words}</span>}</li>)}</ol>;
}
/** The calls and texts of the shared line with one person. The rest of the page never waits for the hub. */
export const Calls = ({ staff, of }: { staff: Staff; of: PhoneOf }) => (
  <section className="bg-white border border-brand-grey-dark p-5" data-testid="calls-texts">
    <h2 className="text-xl mb-3">Calls and texts</h2>
    <Suspense fallback={<p role="status" className="font-body text-sm">Loading.</p>}><Lines staff={staff} of={of} /></Suspense>
  </section>
);
