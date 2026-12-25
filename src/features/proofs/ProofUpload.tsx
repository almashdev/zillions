"use client";

import { useState } from "react";
import { useUploads } from "@almash/kit/uploads";
import { staffUploads } from "@/features/uploads/queue";

const MB = 25, TYPES = "image/png,image/jpeg,application/pdf";
/** Staff send a proof file (PNG, JPEG or PDF) with a short note; the customer gets the sign link by email. The file goes in the
 *  background: the line at the bottom of every staff page says when it is on its way, or what stopped it. */
export function ProofUpload({ orderId }: { orderId: string }) {
  const [msg, setMsg] = useState<string | null>(null);
  useUploads(staffUploads);
  const group = `proof:${orderId}`, going = staffUploads.group(group).length > 0;
  function send(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget, data = new FormData(form), file = data.get("file");
    if (!(file instanceof File) || file.size === 0) { setMsg("Choose the proof file first."); return; }
    if (file.size > MB * 1024 * 1024) { setMsg(`The proof is larger than ${MB} MB.`); return; }
    if (staffUploads.add({ group, file, name: file.name, sender: "proof", args: { order_id: orderId, note: String(data.get("note") ?? ""), name: file.name }, limit: { accept: TYPES, bytes: MB * 1024 * 1024 }, shrink: false, alone: true }) === null) { setMsg(staffUploads.words.signIn); return; }
    setMsg(null); form.reset();
  }
  return (
    <form onSubmit={send} className="flex flex-col gap-3">
      <label className="font-body text-sm">Proof file (PNG, JPEG or PDF, up to 25 MB)<br /><input type="file" name="file" accept={TYPES} className="mt-1 font-body text-sm" /></label>
      <label className="font-body text-sm">Note to the customer<br /><textarea name="note" maxLength={1000} className="h-20 w-full px-3 py-2 border border-brand-grey-dark font-body text-sm bg-white" /></label>
      <div><button data-bm="sm" disabled={going} title={going ? "One moment: a proof is on its way." : undefined} className="h-11 px-4 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-xs disabled:opacity-60">{going ? "Sending" : "Send proof"}</button></div>
      {going && <p role="status" className="font-body text-sm">The proof is on its way to the customer. You can carry on.</p>}
      {msg && <p role="alert" className="font-body text-sm text-brand-red">{msg}</p>}
    </form>
  );
}
