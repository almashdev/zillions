"use client";

import { useState } from "react";

/** Approve a proof by typing your name (an electronic signature of the exact text shown), or ask for changes. */
export function SignProof({ token, content, signer, consentText }: { token: string; content: string; signer: string; consentText: string }) {
  const [name, setName] = useState("");
  const [consent, setConsent] = useState(false);
  const [note, setNote] = useState("");
  const [mode, setMode] = useState<"sign" | "changes">("sign");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const missing = mode === "sign" ? [...(name.trim() ? [] : ["your full name"]), ...(consent ? [] : ["the tick in the box"])] : note.trim().length < 3 ? ["what to change"] : [];

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (missing.length) { setMsg({ ok: false, text: `Add ${missing.join(" and ")} to continue.` }); return; }
    setBusy(true); setMsg(null);
    try {
      const res = await fetch(mode === "sign" ? "/api/sign" : "/api/sign/changes", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(mode === "sign" ? { token, name, consent, content } : { token, note }) });
      const d = (await res.json().catch(() => ({}))) as { ok?: boolean; message?: string };
      if (d.ok) { setMsg({ ok: true, text: mode === "sign" ? "Thank you. The proof is approved and your order goes into production. A signed copy is kept with your order." : "Thank you. We will send a new proof soon." }); setBusy(false); return; }
      setMsg({ ok: false, text: d.message ?? "We could not send this. Try again in a minute." });
    } catch { setMsg({ ok: false, text: "You seem to be offline. Check your connection and try again." }); }
    setBusy(false);
  }
  const field = "w-full h-11 px-3 border border-brand-grey-dark font-body text-base text-brand-black bg-white";
  const primary = "h-12 px-8 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm disabled:opacity-60";
  if (msg?.ok) return <p className="font-body text-lg" role="status">{msg.text}</p>;
  return (
    <form noValidate onSubmit={send} className="flex flex-col gap-4 border border-brand-grey-dark bg-white p-5">
      <div className="flex gap-2" role="group" aria-label="Your answer">
        <button type="button" aria-pressed={mode === "sign"} onClick={() => setMode("sign")} className={`h-11 px-4 font-subheading text-xs uppercase tracking-widest border ${mode === "sign" ? "bg-brand-black text-white border-brand-black" : "border-brand-black"}`}>Approve</button>
        <button type="button" aria-pressed={mode === "changes"} onClick={() => setMode("changes")} className={`h-11 px-4 font-subheading text-xs uppercase tracking-widest border ${mode === "changes" ? "bg-brand-black text-white border-brand-black" : "border-brand-black"}`}>Ask for changes</button>
      </div>
      {mode === "sign" ? (
        <>
          <label className="block"><span className="block label-red mb-1">Type your full name: {signer}</span><input className={field} name="name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} /></label>
          <label className="flex gap-3 items-start font-body text-sm"><input type="checkbox" className="mt-1 h-5 w-5" checked={consent} onChange={(e) => setConsent(e.target.checked)} /><span>{consentText}</span></label>
        </>
      ) : (
        <label className="block"><span className="block label-red mb-1">What should we change?</span><textarea className={`${field} h-32 py-2`} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} /></label>
      )}
      {msg && !msg.ok && <p role="alert" className="font-body text-sm text-brand-red">{msg.text}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy} title={busy ? 'One moment: this is still working.' : undefined} className={primary}>{busy ? "Sending" : mode === "sign" ? "Approve and sign" : "Send the changes"}</button>
        {missing.length > 0 && <p className="font-body text-sm text-brand-black/70">Still needed: {missing.join(", ")}.</p>}
      </div>
    </form>
  );
}
