"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/** Staff send a proof file (PNG, JPEG or PDF) with a short note; the customer gets the sign link by email. */
export function ProofUpload({ orderId }: { orderId: string }) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  async function send(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget, data = new FormData(form);
    if (!(data.get("file") instanceof File) || (data.get("file") as File).size === 0) { setMsg({ ok: false, text: "Choose the proof file first." }); return; }
    setBusy(true); setMsg(null);
    try {
      const res = await fetch("/api/staff/proof", { method: "POST", body: data });
      const d = (await res.json().catch(() => ({}))) as { ok?: boolean; message?: string };
      setMsg({ ok: !!d.ok, text: d.message ?? "The proof could not be sent. Try again." });
      if (d.ok) { form.reset(); router.refresh(); }
    } catch { setMsg({ ok: false, text: "You seem to be offline. Check your connection and try again." }); }
    setBusy(false);
  }
  return (
    <form onSubmit={send} className="flex flex-col gap-3">
      <input type="hidden" name="order_id" value={orderId} />
      <label className="font-body text-sm">Proof file (PNG, JPEG or PDF, up to 25 MB)<br /><input type="file" name="file" accept="image/png,image/jpeg,application/pdf" className="mt-1 font-body text-sm" /></label>
      <label className="font-body text-sm">Note to the customer<br /><textarea name="note" maxLength={1000} className="h-20 w-full px-3 py-2 border border-brand-grey-dark font-body text-sm bg-white" /></label>
      <div><button data-bm="sm" disabled={busy} title={busy ? 'One moment: this is still working.' : undefined} className="h-11 px-4 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-xs disabled:opacity-60">{busy ? "Sending" : "Send proof"}</button></div>
      {msg && <p role={msg.ok ? "status" : "alert"} className={`font-body text-sm ${msg.ok ? "text-green-800" : "text-brand-red"}`}>{msg.text}</p>}
    </form>
  );
}
