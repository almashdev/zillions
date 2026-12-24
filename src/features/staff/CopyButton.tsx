"use client";

import { useState } from "react";

/** Copies a text and says so; when the browser refuses, it says how to do it by hand. */
export function CopyButton({ text, label }: { text: string; label: string }) {
  const [said, setSaid] = useState("");
  const copy = async () => { try { await navigator.clipboard.writeText(text); setSaid("Copied"); } catch { setSaid("Open the text and copy it by hand"); } setTimeout(() => setSaid(""), 2500); };
  return <button type="button" onClick={copy} className="h-11 px-4 border border-brand-black font-subheading font-semibold uppercase tracking-widest text-xs hover:border-brand-red hover:text-brand-red"><span aria-live="polite">{said || label}</span></button>;
}
