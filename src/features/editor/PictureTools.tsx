"use client";

import { useRef, useState } from "react";
import { Crop, Droplet, Eraser } from "lucide-react";
import { START_AMOUNT, type Edit } from "@/lib/artwork-pixels";
import type { Designer } from "./useDesigner";

/** The small buttons under the garment. */
export const TOOL = "inline-flex min-h-12 min-w-0 flex-col items-center justify-center gap-1 border border-brand-grey-dark bg-white px-1 py-1.5 font-subheading text-[11px] font-semibold uppercase leading-none sm:flex-row sm:gap-1.5 sm:text-xs sm:tracking-wide transition-colors hover:border-brand-red hover:text-brand-red disabled:opacity-40 disabled:hover:border-brand-grey-dark disabled:hover:text-inherit aria-pressed:border-brand-red aria-pressed:text-brand-red";
type Clear = NonNullable<Edit["clear"]>;
const PAUSE = 150;   // a slider or a colour field sends many values while it moves: the last one counts

/** Shown while an uploaded picture is picked: remove its background, cut its margins, print it in one colour. */
export function PictureTools({ designer, ink }: { designer: Designer; /** Black or white, whichever shows on the garment. */ ink: string }) {
  const { picked, editPicture, working, refused } = designer;
  const [colour, setColour] = useState<string | null>(null);
  // what the slider and the tick were just set to, until the picture shows it
  const [asked, setAsked] = useState<{ url: string; clear: Clear } | null>(null);
  const first = useRef<HTMLButtonElement>(null);   // a button that goes away hands the keyboard on
  if (!picked?.url || !picked.editable) return null;
  const { url } = picked, edit = picked.edit ?? {}, clear = asked?.url === url ? asked.clear : edit.clear;
  const paint = edit.ink ?? colour ?? ink;
  const removeBackground = () => { void editPicture((e) => ({ ...e, clear: { amount: START_AMOUNT, inside: !!e.ink } })); first.current?.focus(); };
  const setClear = (next: Clear, wait?: number) => { setAsked({ url, clear: next }); void editPicture((e) => ({ ...e, clear: next }), wait).then(() => setAsked((a) => (a?.clear === next ? null : a))); };

  return (
    <div role="group" aria-label="Picture tools" className="mx-auto flex w-full max-w-[640px] flex-col gap-2 border border-brand-grey-dark p-3">
      <p className="font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/60">Picture tools</p>
      {picked.lightBox && !clear && !edit.ink && (
        <div className="flex flex-wrap items-center gap-2 bg-brand-grey p-2">
          <p className="min-w-0 flex-1 basis-48 font-body text-sm">This picture has a white background, and it prints too.</p>
          <button type="button" data-bm="sm" onClick={removeBackground} className="min-h-11 bg-brand-black px-4 py-2 font-subheading text-xs font-semibold uppercase tracking-wide text-white transition-colors hover:bg-brand-red disabled:opacity-50">Remove the white background</button>
        </div>
      )}
      <div className="grid grid-cols-3 gap-1.5">
        <button ref={first} type="button" data-bm="sm" className={TOOL} aria-pressed={!!clear} onClick={() => (clear ? void editPicture((e) => ({ ...e, clear: undefined })) : removeBackground())}><Eraser className="h-4 w-4 shrink-0" aria-hidden />Remove background</button>
        <button type="button" data-bm="sm" className={TOOL} aria-pressed={!!edit.trim} onClick={() => void editPicture((e) => ({ ...e, trim: !e.trim }))}><Crop className="h-4 w-4 shrink-0" aria-hidden />Trim</button>
        <button type="button" data-bm="sm" className={TOOL} aria-pressed={!!edit.ink} onClick={() => void editPicture((e) => ({ ...e, ink: e.ink ? undefined : paint }))}><Droplet className="h-4 w-4 shrink-0" aria-hidden />One colour</button>
      </div>
      {clear && (
        <div className="flex flex-wrap items-center gap-x-4">
          <label className="flex min-h-11 min-w-0 flex-1 basis-56 items-center gap-3 font-body text-sm"><span className="shrink-0">How much</span>
            <input type="range" min={1} max={100} value={clear.amount} className="h-11 w-full min-w-0 accent-brand-red"
              onChange={(e) => setClear({ ...clear, amount: Number(e.target.value) }, PAUSE)} /></label>
          <label className="flex min-h-11 items-center gap-2 font-body text-sm"><input type="checkbox" className="h-5 w-5 shrink-0 accent-brand-red" checked={clear.inside}
            onChange={(e) => setClear({ ...clear, inside: e.target.checked })} />Also inside the letters</label>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="flex min-h-11 items-center gap-3 font-body text-sm">Ink colour
          <input type="color" value={paint} className="h-11 w-14 cursor-pointer border border-brand-grey-dark bg-white p-1"
            onChange={(e) => { setColour(e.target.value); if (edit.ink) { const v = e.target.value; void editPicture((was) => ({ ...was, ink: v }), PAUSE); }; }} /></label>
        {picked.edit && <button type="button" onClick={() => { void editPicture(() => ({})); first.current?.focus(); }} className="min-h-11 px-2 font-body text-sm underline hover:text-brand-red disabled:opacity-50">Use the original</button>}
      </div>
      <p role="status" className="min-h-5 font-body text-sm">{working ? "Working on your picture." : refused?.url === url ? refused.text : ""}</p>
    </div>
  );
}
