"use client";

import { useState } from "react";
import { Type, Shapes, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { CLIPART, FONTS, fontStack } from "@/lib/editor/assets";
import type { Designer } from "./useDesigner";

const LABEL = "font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/60";
const FIELD = "w-full min-h-11 px-3 border border-brand-grey-dark font-body text-base hover:border-brand-red focus:border-brand-red focus:outline-none transition-colors";

interface DesignToolsProps {
  designer: Designer;
  /** Black or white, whichever shows on the garment: the colour until one is chosen. */
  ink: string;
}

/** Text and clipart. The fields work on the picked text or clipart; with nothing picked they set up the next one. */
export function DesignTools({ designer, ink }: DesignToolsProps) {
  const { picked, addText, addClip, update } = designer;
  const [next, setNext] = useState<{ text: string; font: string; colour: string | null; clip: string | null }>({ text: "", font: "Impact", colour: null, clip: null });
  const [fontOpen, setFontOpen] = useState(false);
  const onText = picked?.kind === "text", onClip = picked?.kind === "clip";
  const text = onText ? picked.text ?? "" : next.text, font = (onText && picked.font) || next.font;
  const textColour = (onText && picked.colour) || next.colour || ink, clipColour = (onClip && picked.colour) || next.clip || ink;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <label htmlFor="design-text" className={LABEL}>{onText ? "Text you picked" : "Text"}</label>
        <input id="design-text" className={FIELD} value={text} maxLength={80} placeholder="Type your words"
          onChange={(e) => (onText ? void update({ text: e.target.value }) : setNext((n) => ({ ...n, text: e.target.value })))} />

        <div className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <button type="button" onClick={() => setFontOpen(!fontOpen)} aria-expanded={fontOpen} aria-label={`Font: ${font}`} className={cn(FIELD, "flex items-center justify-between gap-2 text-left")} style={{ fontFamily: fontStack(font) }}>
              <span className="truncate">{font}</span>
              <ChevronDown className="w-3.5 h-3.5 flex-shrink-0" aria-hidden />
            </button>
            {fontOpen && (
              <div className="absolute z-20 top-full left-0 right-0 bg-white border border-brand-grey-dark shadow-lg max-h-72 overflow-y-auto">
                {FONTS.map((f) => (
                  <button key={f} type="button" aria-pressed={font === f}
                    onClick={() => { setNext((n) => ({ ...n, font: f })); setFontOpen(false); if (onText) void update({ font: f }); }}
                    className={cn("block min-h-11 w-full text-left px-3 text-base hover:bg-brand-grey hover:text-brand-red transition-colors", font === f && "bg-brand-grey text-brand-red")}
                    style={{ fontFamily: fontStack(f) }}>
                    {f}
                  </button>
                ))}
              </div>
            )}
          </div>
          <input type="color" aria-label="Text colour" value={textColour} className="h-11 w-14 cursor-pointer border border-brand-grey-dark bg-white p-1"
            onChange={(e) => { setNext((n) => ({ ...n, colour: e.target.value })); if (onText) void update({ colour: e.target.value }); }} />
        </div>

        <button type="button" data-bm="sm"
          onClick={() => { void addText(next.text.trim() || "Your Text Here", font, next.colour); setNext((n) => ({ ...n, text: "" })); }}
          className="flex min-h-11 items-center justify-center gap-2 w-full px-4 bg-brand-black text-white font-subheading text-xs font-semibold uppercase tracking-wide hover:bg-brand-red transition-colors">
          <Type className="w-4 h-4" aria-hidden />
          {onText ? "Add more text" : "Add Text"}
        </button>
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <p className={cn(LABEL, "flex items-center gap-1.5")}><Shapes className="w-3.5 h-3.5" aria-hidden />Clipart</p>
          <input type="color" aria-label="Clipart colour" value={clipColour} className="h-11 w-14 cursor-pointer border border-brand-grey-dark bg-white p-1"
            onChange={(e) => { setNext((n) => ({ ...n, clip: e.target.value })); if (onClip) void update({ colour: e.target.value }); }} />
        </div>
        <div className="grid max-h-60 grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] gap-1.5 overflow-y-auto">
          {CLIPART.map((clip) => (
            <button key={clip.id} type="button" title={clip.label} aria-label={`Add ${clip.label}`} onClick={() => void addClip(clip, next.clip)}
              className="flex aspect-square min-h-11 items-center justify-center border border-brand-grey-dark p-2 text-brand-black transition-colors hover:border-brand-red hover:bg-brand-grey">
              <svg viewBox="-1 -1 26 26" className="h-6 w-6" aria-hidden>
                <path d={clip.path} {...(clip.line ? { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" } : { fill: "currentColor" })} />
              </svg>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
