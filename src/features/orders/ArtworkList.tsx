"use client";

import { useEffect, useState } from "react";
import type { OrderItem } from "@/types/database";
import { useUploads } from "@almash/kit/uploads";
import { OrderTray } from "@/features/uploads/Trays";
import { orderUploads } from "@/features/uploads/queue";

const TYPES = ".png,.jpg,.jpeg,.pdf,.ai,.eps,.svg,.psd", MB = 50;
/** What we still need to print: one row per item, with the artwork we have or a button to add it. Files go in the background, one an item. */
export function ArtworkList({ token, items, open }: { token: string; items: OrderItem[]; open: boolean }) {
  const [note, setNote] = useState<{ id: string; text: string } | null>(null);
  useUploads(orderUploads);
  const missing = items.filter((i) => !i.has_design).length;
  const groups = open ? items.map((i) => `art:${i.id}`).join() : "";
  useEffect(() => { const off = groups ? groups.split(",").map((g) => orderUploads.show(g)) : []; return () => off.forEach((f) => f()); }, [groups]);
  if (!open) return <OrderTray />;
  function add(i: OrderItem, file: File | undefined) {
    if (!file) return;
    const group = `art:${i.id}`;
    orderUploads.clear(group);   // a refused file gives way to the new one
    const id = orderUploads.add({ group, file, name: file.name, sender: "artwork", args: { token, item: i.id }, limit: { accept: TYPES, bytes: MB * 1024 * 1024 }, shrink: false, alone: true });
    setNote(id === null ? { id: i.id, text: "This page has been open for a long time. Reload it, then add the file." } : null);
  }
  return (
    <section aria-labelledby="art-h" data-testid="artwork" className="mb-10 border border-brand-grey-dark p-5 font-body">
      <h2 id="art-h" className="font-display text-2xl tracking-widest mb-1">Your artwork</h2>
      <p className="text-sm text-brand-black/70 mb-3">{missing ? `${missing === items.length ? "We need" : "We still need"} your artwork for ${missing === 1 ? "1 item" : `${missing} items`}. We make your proof from it.` : "We have artwork for every item. You can swap a file until we send your proof."}</p>
      <ul className="divide-y divide-brand-grey-dark">
        {items.map((i) => {
          const job = orderUploads.group(`art:${i.id}`)[0], going = !!job && job.state !== "refused";
          return (
          <li key={i.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
            <span className="min-w-0 flex-1 basis-56"><span className="font-semibold">{i.product_name}</span><span className="block text-sm">{i.has_design ? "✓ Artwork received" : "Artwork missing"}</span></span>
            <label className={`relative h-11 px-4 inline-flex items-center border border-brand-black font-subheading font-semibold uppercase tracking-widest text-xs cursor-pointer hover:border-brand-red hover:text-brand-red focus-within:outline focus-within:outline-2 focus-within:outline-brand-red ${going ? "opacity-60" : ""}`}>
              {going ? "Uploading" : i.has_design ? "Swap the file" : "Add artwork"}<span className="sr-only"> for {i.product_name}</span>
              <input type="file" disabled={going} accept={TYPES} className="absolute inset-0 opacity-0 cursor-pointer w-full" onChange={(e) => { const f = e.currentTarget.files?.[0]; e.currentTarget.value = ""; add(i, f); }} />
            </label>
            {going && <p role="status" className="basis-full text-sm">{job.name}{job.progress ? `, ${job.progress}%` : ""}. You can carry on.</p>}
            {job?.state === "refused" && <p role="alert" className="basis-full text-sm text-brand-red">{job.error} <button type="button" className="underline min-h-11 px-2" onClick={() => orderUploads.retry(job.id)}>Try again</button></p>}
            {note?.id === i.id && <p role="alert" className="basis-full text-sm text-brand-red">{note.text}</p>}
          </li>
          );
        })}
      </ul>
      <details className="mt-2 text-sm"><summary className="cursor-pointer py-3 underline">What makes a good file</summary>
        <ul className="list-disc pl-5 space-y-1 pb-2"><li>Best: AI, EPS, SVG or PDF made of shapes, not a photo of the logo.</li><li>A PNG works when it is 300 DPI at the printed size, with no background.</li><li>Fonts turned into outlines, so your lettering stays the same.</li><li>Up to 50 MB for each file.</li></ul></details>
      <OrderTray />
    </section>
  );
}
