"use client";

import { useState } from "react";
import { checkArtwork, isVector, type Verdict } from "@/lib/artwork-check";

const TONE: Record<Verdict, string> = { good: "border-green-700", ok: "border-amber-600", low: "border-brand-red", unknown: "border-brand-black" };
const WORD: Record<Verdict, string> = { good: "Good", ok: "Usable", low: "Too small", unknown: "Not checked" };

/** Reads the pixel size of a picture on the visitor's own device and says how large it prints. Nothing is uploaded. */
export function ArtworkCheck() {
  const [file, setFile] = useState<{ name: string; w: number | null; h: number | null } | null>(null);
  const [inches, setInches] = useState("10");
  const width = Math.min(30, Math.max(1, Number(inches) || 10));
  const read = async (f: File | undefined) => {
    if (!f) return;
    if (isVector(f.name)) { setFile({ name: f.name, w: null, h: null }); return; }
    try { const b = await createImageBitmap(f); setFile({ name: f.name, w: b.width, h: b.height }); b.close(); } catch { setFile({ name: f.name, w: null, h: null }); }
  };
  const r = file ? checkArtwork(file.name, file.w, file.h, width) : null;
  return (
    <section aria-labelledby="art-check" className="border border-brand-grey-dark border-t-4 border-t-brand-red p-4 sm:p-6" data-testid="artwork-check">
      <h2 id="art-check" className="text-2xl mb-1">Check your file</h2>
      <p className="font-body text-sm text-brand-black/70 mb-4">The file stays on your device. We read its size, nothing is sent.</p>
      <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_10rem] gap-4">
        <div className="min-w-0"><label htmlFor="ac-f" className="block font-subheading text-xs font-semibold uppercase tracking-widest mb-1">Artwork file</label>
          <input id="ac-f" type="file" accept="image/*,.svg,.pdf,.ai,.eps,.psd" onChange={(e) => void read(e.target.files?.[0])} className="block w-full min-h-11 font-body text-sm file:min-h-11 file:mr-3 file:px-4 file:border-0 file:bg-brand-black file:text-white" /></div>
        <div><label htmlFor="ac-w" className="block font-subheading text-xs font-semibold uppercase tracking-widest mb-1">Print width, inches</label>
          <input id="ac-w" inputMode="decimal" value={inches} onChange={(e) => setInches(e.target.value.replace(/[^\d.]/g, "").slice(0, 4))} className="min-h-11 w-full border border-brand-black px-3 text-base" /></div>
      </div>
      <div role="status" aria-live="polite" className="mt-4">
        {r ? <div className={`border-l-4 ${TONE[r.verdict]} bg-brand-grey p-4`}><p className="font-subheading text-lg font-semibold break-words">{WORD[r.verdict]}: {r.title}</p><p className="font-body text-sm mt-1">{r.detail}</p></div>
          : <p className="font-body text-sm text-brand-black/70">Pick a file to see how large it can print.</p>}
      </div>
    </section>
  );
}
