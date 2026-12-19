"use client";

import { AppleRelayNote } from "@almash/kit/forms/relay-note"
import { useState } from "react";
import { Problems, type LeadResult } from "@/features/forms/lead";

export function SignInForm({ next }: { next?: string }) {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [result, setResult] = useState<LeadResult | null>(null);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setResult(null);
    try {
      const res = await fetch("/api/account/signin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, next }) });
      const d = (await res.json()) as LeadResult;
      if (res.ok && d.ok) setSent(true); else setResult({ ...d, ok: false });
    } catch { setResult({ ok: false, message: "You seem to be offline. Check your connection and try again." }); }
    setBusy(false);
  }

  if (sent) return <p role="status" className="border-l-4 border-brand-black bg-brand-grey px-4 py-3 font-body">Check your inbox. If {email} can sign in, a link is on its way. It works once, for 15 minutes.</p>;
  return (
    <form noValidate onSubmit={send} className="flex flex-col gap-4">
      <label className="block"><span className="block label-red mb-1.5">Email</span>
        <input id="rl-signinform" name="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full h-11 px-3 border border-brand-grey-dark font-body text-base focus:outline-none focus:border-brand-black" /></label><AppleRelayNote inputId="rl-signinform" className="font-body text-xs text-brand-grey-dark" />
      <Problems result={result} />
      <button data-bm="primary" type="submit" disabled={busy} title={busy ? 'One moment: this is still working.' : undefined} className="h-12 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red-dark disabled:opacity-60">{busy ? "Sending" : "Email me a sign-in link"}</button>
    </form>
  );
}
