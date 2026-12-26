"use client";

import { AppleRelayNote } from "@almash/kit/forms/relay-note"
import { useKept } from "@almash/kit/forms/keep"
import { useKnownContact, withKnown } from "@/features/forms/known";
import { CaptureForm } from "@almash/kit/leads/capture";
import { useState } from "react";
import { sendLead, Problems, type LeadResult } from "@/features/forms/lead";

const input = "w-full h-11 px-3 border border-brand-grey-dark font-body text-base bg-white";

/** The partner application: a lead for Finance. A refusal lists what is missing beside Send and keeps what was typed. */
export function PartnerApply() {
  const [f, setF, forget] = useKept("partner", { name: "", email: "", phone: "", organisation: "", audience: "", website: "" }, ["website"]);
  useKnownContact((k) => setF((x) => withKnown(x, k)));
  const [result, setResult] = useState<LeadResult | null>(null);
  const [sending, setSending] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  if (result?.ok) return <p role="status" className="font-body border-l-4 border-green-700 bg-white px-4 py-3">Thanks, your application is in. We reply by email within two business days.</p>;
  return (
    <form data-app-tool="partner-form" className="grid grid-cols-1 sm:grid-cols-2 gap-4 not-prose" onSubmit={async (e) => {
      e.preventDefault(); setSending(true);
      const r = await sendLead({ kind: "partner", name: f.name, email: f.email, phone: f.phone, website: f.website, message: f.audience, detail: { organisation: f.organisation, audience: f.audience } });
      if (r.ok) forget();
      setResult(r);
      setSending(false);
    }}>
      <CaptureForm form="partner" />
      <label className="font-body text-sm">Your name<input name="name" value={f.name} onChange={set("name")} autoComplete="name" className={input} /></label>
      <label className="font-body text-sm">Email<input id="rl-partnerapply" name="email" type="email" value={f.email} onChange={set("email")} autoComplete="email" className={input} /></label><AppleRelayNote inputId="rl-partnerapply" className="font-body text-xs text-brand-grey-dark" />
      <label className="font-body text-sm">Phone (optional)<input name="phone" type="tel" value={f.phone} onChange={set("phone")} autoComplete="tel" className={input} /></label>
      <label className="font-body text-sm">Club, school or company (optional)<input value={f.organisation} onChange={set("organisation")} autoComplete="organization" className={input} /></label>
      <label className="font-body text-sm sm:col-span-2">Who would you send to us, and roughly how many people?<textarea value={f.audience} onChange={set("audience")} rows={4} className="w-full px-3 py-2 border border-brand-grey-dark font-body text-base bg-white" /></label>
      <label className="sr-only" aria-hidden="true">Leave empty<input tabIndex={-1} value={f.website} onChange={set("website")} autoComplete="off" /></label>
      <div className="sm:col-span-2 flex flex-col gap-3">
        <Problems result={result} />
        <button data-bm="primary" disabled={sending} title={sending ? 'One moment: this is still working.' : undefined} className="h-12 px-6 self-start bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm disabled:opacity-60">{sending ? "Sending" : "Send my application"}</button>
      </div>
    </form>
  );
}
