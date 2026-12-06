"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/** A form with files that posts to one API route and shows the answer beside its button (the server checks the bytes). */
export function PostForm({ to, label, busyLabel = "Sending", need, fields = {}, children, tone = "red" }:
  { to: string; label: string; busyLabel?: string; need?: string; fields?: Record<string, string>; children: React.ReactNode; tone?: "red" | "plain" }) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  async function send(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget, data = new FormData(form);
    if (need && !(data.get(need) instanceof File && (data.get(need) as File).size > 0)) { setMsg({ ok: false, text: "Choose the photo first." }); return; }
    setBusy(true); setMsg(null);
    try {
      const res = await fetch(to, { method: "POST", body: data });
      const d = (await res.json().catch(() => ({}))) as { ok?: boolean; message?: string };
      setMsg({ ok: !!d.ok, text: d.message ?? "That did not go through. Try again." });
      if (d.ok) { form.reset(); router.refresh(); }
    } catch { setMsg({ ok: false, text: "You seem to be offline. Check your connection and try again." }); }
    setBusy(false);
  }
  return (
    <form onSubmit={send} className="flex flex-wrap items-end gap-3">
      {Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {children}
      <button data-bm="sm" disabled={busy} title={busy ? 'One moment: this is still working.' : undefined} className={`h-11 px-4 font-subheading font-semibold uppercase tracking-widest text-xs disabled:opacity-60 ${tone === "red" ? "bg-brand-red text-white hover:bg-brand-red-dark" : "border border-brand-black hover:border-brand-red hover:text-brand-red"}`}>{busy ? busyLabel : label}</button>
      {msg && <p role={msg.ok ? "status" : "alert"} className={`font-body text-sm basis-full ${msg.ok ? "text-green-800" : "text-brand-red"}`}>{msg.text}</p>}
    </form>
  );
}
