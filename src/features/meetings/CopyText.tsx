"use client";

import { useState } from "react";

/** A long address to copy: it shows whole, and one button copies it. */
export function CopyText({ text, label }: { text: string; label: string }) {
  const [said, setSaid] = useState("");
  return (
    <div className="flex flex-col gap-2 items-start">
      <code className="block w-full border border-brand-grey-dark bg-brand-grey p-3 text-xs break-all select-all">{text}</code>
      <button type="button" onClick={() => void navigator.clipboard.writeText(text).then(() => setSaid("Copied."), () => setSaid("Select the address above and copy it."))} className="h-11 px-4 border border-brand-black font-subheading font-semibold uppercase tracking-widest text-xs">{label}</button>
      <p role="status" className="font-body text-sm">{said}</p>
    </div>
  );
}
