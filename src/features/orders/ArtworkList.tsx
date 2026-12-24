"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { OrderItem } from "@/types/database";
import { post } from "./order-call";

/** What we still need to print: one row per item, with the artwork we have or a button to add it. */
export function ArtworkList({ token, items, open }: { token: string; items: OrderItem[]; open: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [said, setSaid] = useState<{ id: string; ok: boolean; text: string } | null>(null);
  const missing = items.filter((i) => !i.has_design).length;
  if (!open) return null;
  async function add(i: OrderItem, file: File | undefined) {
    if (!file) return;
    setBusy(i.id); setSaid(null);
    let answer: { ok: boolean; message?: string };
    if (file.size > 50 * 1024 * 1024) answer = { ok: false, message: "The file is larger than 50 MB. Send a smaller one, or write to us." };
    else try {
      const f = new FormData(); f.set("file", file); f.set("kind", "design");
      const up = (await (await fetch("/api/upload", { method: "POST", body: f })).json()) as { ok: boolean; url?: string; message?: string };
      answer = up.ok && up.url ? await post("/api/order/artwork", { token, item: i.id, url: up.url, name: file.name }) : up;
    } catch { answer = { ok: false, message: "The upload stopped. Check your connection and try again." }; }
    setBusy(null); setSaid({ id: i.id, ok: answer.ok, text: answer.message ?? "The upload did not go through. Try again." });
    if (answer.ok) router.refresh();
  }
  return (
    <section aria-labelledby="art-h" data-testid="artwork" className="mb-10 border border-brand-grey-dark p-5 font-body">
      <h2 id="art-h" className="font-display text-2xl tracking-widest mb-1">Your artwork</h2>
      <p className="text-sm text-brand-black/70 mb-3">{missing ? `${missing === items.length ? "We need" : "We still need"} your artwork for ${missing === 1 ? "1 item" : `${missing} items`}. We make your proof from it.` : "We have artwork for every item. You can swap a file until we send your proof."}</p>
      <ul className="divide-y divide-brand-grey-dark">
        {items.map((i) => (
          <li key={i.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
            <span className="min-w-0 flex-1 basis-56"><span className="font-semibold">{i.product_name}</span><span className="block text-sm">{i.has_design ? "✓ Artwork received" : "Artwork missing"}</span></span>
            <label className={`relative h-11 px-4 inline-flex items-center border border-brand-black font-subheading font-semibold uppercase tracking-widest text-xs cursor-pointer hover:border-brand-red hover:text-brand-red focus-within:outline focus-within:outline-2 focus-within:outline-brand-red ${busy ? "opacity-60" : ""}`}>
              {busy === i.id ? "Uploading" : i.has_design ? "Swap the file" : "Add artwork"}<span className="sr-only"> for {i.product_name}</span>
              <input type="file" disabled={!!busy} accept=".png,.jpg,.jpeg,.pdf,.ai,.eps,.svg,.psd" className="absolute inset-0 opacity-0 cursor-pointer w-full" onChange={(e) => { const f = e.currentTarget.files?.[0]; e.currentTarget.value = ""; void add(i, f); }} />
            </label>
            {said?.id === i.id && <p role={said.ok ? "status" : "alert"} className={`basis-full text-sm ${said.ok ? "text-green-800" : "text-brand-red"}`}>{said.text}</p>}
          </li>
        ))}
      </ul>
      <details className="mt-2 text-sm"><summary className="cursor-pointer py-3 underline">What makes a good file</summary>
        <ul className="list-disc pl-5 space-y-1 pb-2"><li>Best: AI, EPS, SVG or PDF made of shapes, not a photo of the logo.</li><li>A PNG works when it is 300 DPI at the printed size, with no background.</li><li>Fonts turned into outlines, so your lettering stays the same.</li><li>Up to 50 MB for each file.</li></ul></details>
    </section>
  );
}
