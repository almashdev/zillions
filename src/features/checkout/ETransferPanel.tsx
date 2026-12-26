"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CopyLine } from "@/features/ui/CopyLine";
import { post } from "@/features/orders/order-call";
import { dayClock } from "@/lib/clock";

const cad = (cents: number) => new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" }).format(cents / 100);

/** How to pay an order by Interac e-Transfer: the three things to type in the bank app, each with a copy button, what
 *  happens next, and the buyer's own answer (sent it, or cancel). */
export function ETransferPanel({ token, number, cents, email, answer, contact, partPaid, sentAt, canCancel, balance = false }: { token: string; number: string; cents: number; email: string | null; answer: string | null; contact: string | null; partPaid: boolean; sentAt: string | null; canCancel: boolean; /** the rest of an order that was paid before */ balance?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState<"sent" | "cancel" | null>(null), [asking, setAsking] = useState(false);
  const [own, setOwn] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  async function go(what: "sent" | "cancel") {
    setBusy(what); setMsg(null);
    const r = await post(`/api/order/${what}`, { token, ...(what === "sent" && own.trim() ? { answer: own.trim() } : {}) });
    setBusy(null); setAsking(false); setMsg({ ok: r.ok, text: r.message ?? "That did not go through. Try again." });
    if (r.ok) router.refresh();
  }
  return (
    <section className="mb-10 border-2 border-brand-black p-4 sm:p-6 font-body" data-testid="etransfer" aria-labelledby="etransfer-h" translate="no">
      <h2 id="etransfer-h" className="font-display text-3xl tracking-widest mb-2">Pay by Interac <span className="whitespace-nowrap">e-Transfer</span></h2>
      {email ? (<>
        <p className="mb-2">Open your bank app, choose Interac e-Transfer and copy these details in.</p>
        <dl className="divide-y divide-brand-grey-dark border-y border-brand-grey-dark mb-5">
          <CopyLine label="Amount (CAD)" value={cad(cents)} copy={(cents / 100).toFixed(2)} testid="et-amount" />
          <CopyLine label="Send to" value={email} testid="et-email" />
          <CopyLine label="Message" value={number} testid="et-message" />
          {answer && <CopyLine label="Security question" value="Zillions order code" testid="et-question" />}
          {answer && <CopyLine label="Security answer" value={answer} testid="et-answer" />}
        </dl>
        {answer && <p className="mb-5">Your bank asks for a security question and its answer. We need that answer to accept your payment. Keep it out of the message.</p>}
        <h3 className="font-subheading font-semibold uppercase tracking-wide mb-2">What happens next</h3>
        <ol className="list-decimal pl-5 space-y-1 mb-5">
          <li>Send the exact amount, with <strong>{number}</strong> in the message so we can match it to you.</li>
          <li>Press the button below once it is sent. We accept it by hand, then you get a receipt by email.</li>
          {!balance && <li>We email you a proof of your artwork. We print once you approve it.</li>}
        </ol>
      </>) : <p className="mb-5">Write to {contact ? <a href={`mailto:${contact}?subject=${encodeURIComponent(`Pay for order ${number}`)}`} className="underline break-all hover:text-brand-red">{contact}</a> : "us"} with order {number} and we will send you a way to pay {cad(cents)}.{partPaid ? "" : " Nothing has been charged."}</p>}
      {email && answer && !sentAt && <label className="block font-body text-sm mb-4 max-w-md">Did your bank keep another security answer? Type it here.<input value={own} onChange={(e) => setOwn(e.target.value)} maxLength={60} autoComplete="off" autoCapitalize="none" className="mt-1 w-full h-12 px-3 border border-brand-grey-dark bg-white text-base" data-testid="et-own-answer" /></label>}
      <div className="flex flex-wrap items-center gap-3">
        {email && (sentAt ? <p role="status" className="basis-full font-semibold">You told us it was sent ({dayClock(sentAt)}). We email your receipt when it arrives.</p>
          : <button type="button" data-bm="primary" disabled={!!busy} title={busy ? "One moment: this is still working." : undefined} onClick={() => void go("sent")} className="h-12 px-6 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red-dark disabled:opacity-60">{busy === "sent" ? "Saving" : "I sent the e-Transfer"}</button>)}
        <a href={`/order/${token}/invoice`} download className="h-12 px-3 inline-flex items-center underline hover:text-brand-red">Invoice (PDF)</a>
        {canCancel && !sentAt && !asking && <button type="button" onClick={() => setAsking(true)} className="h-12 px-3 underline hover:text-brand-red">Cancel this order</button>}
      </div>
      {asking && <div role="group" aria-label="Cancel this order" className="mt-4 border border-brand-grey-dark p-4"><p className="mb-3">Cancel order {number}? Nothing has been charged. Do not cancel if you have already sent the money.</p>
        <div className="flex flex-wrap gap-3"><button type="button" data-bm="sm" disabled={!!busy} title={busy ? "One moment: this is still working." : undefined} onClick={() => void go("cancel")} className="h-11 px-4 border border-brand-red text-brand-red font-subheading font-semibold uppercase tracking-widest text-xs disabled:opacity-60">{busy === "cancel" ? "Cancelling" : "Yes, cancel it"}</button>
          <button type="button" onClick={() => setAsking(false)} className="h-11 px-4 underline">Keep my order</button></div></div>}
      {msg && <p role={msg.ok ? "status" : "alert"} className={`mt-3 text-sm ${msg.ok ? "text-green-800" : "text-brand-red"}`}>{msg.text}</p>}
    </section>
  );
}
