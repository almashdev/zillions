"use client";

import { useState } from "react";

/** Sign an agreement (a print shop's, an investor's) by typing your name (an electronic signature of the exact text shown). */
export function SignAgreement({ token, content, signer, consentText, doneText = "Signed. Thank you. A signed copy is kept with your shop and we email you a confirmation." }: { token: string; content: string; signer: string; consentText: string; doneText?: string }) {
  const [name, setName] = useState("");
  const [consent, setConsent] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const missing = [...(name.trim() ? [] : ["your full name"]), ...(consent ? [] : ["the tick in the box"])];
  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (missing.length) { setMsg({ ok: false, text: `Add ${missing.join(" and ")} to continue.` }); return; }
    setBusy(true); setMsg(null);
    try {
      const res = await fetch("/api/sign", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, name, consent, content }) });
      const d = (await res.json().catch(() => ({}))) as { ok?: boolean; message?: string };
      setMsg(d.ok ? { ok: true, text: doneText } : { ok: false, text: d.message ?? "We could not send this. Try again in a minute." });
    } catch { setMsg({ ok: false, text: "You seem to be offline. Check your connection and try again." }); }
    setBusy(false);
  }
  if (msg?.ok) return <p className="font-body text-lg" role="status">{msg.text}</p>;
  const field = "w-full h-11 px-3 border border-brand-grey-dark font-body text-base bg-white";
  return (
    <form noValidate onSubmit={send} className="flex flex-col gap-4 border border-brand-grey-dark bg-white p-5" data-testid="sign-agreement">
      <label className="block"><span className="block label-red mb-1">Type your full name: {signer}</span><input className={field} name="name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} /></label>
      <label className="flex gap-3 items-start font-body text-sm"><input type="checkbox" className="mt-1 h-5 w-5" checked={consent} onChange={(e) => setConsent(e.target.checked)} /><span>{consentText}</span></label>
      {msg && !msg.ok && <p role="alert" className="font-body text-sm text-brand-red">{msg.text}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button data-bm="primary" type="submit" disabled={busy} title={busy ? 'One moment: this is still working.' : undefined} className="h-12 px-8 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm disabled:opacity-60">{busy ? "Sending" : "Sign the agreement"}</button>
        {missing.length > 0 && <p className="font-body text-sm text-brand-black/70">Still needed: {missing.join(", ")}.</p>}
      </div>
    </form>
  );
}
