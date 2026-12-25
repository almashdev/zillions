"use client";

import { useState } from "react";

const small = "h-11 min-w-20 px-4 border border-brand-black font-subheading font-semibold uppercase tracking-widest text-xs hover:border-brand-red hover:text-brand-red";

/** Copy a text to the clipboard. An older browser without the clipboard gets the text selected in a prompt. */
export function CopyButton({ value, what, label = "Copy" }: { value: string; what: string; label?: string }) {
  const [done, setDone] = useState(false);
  async function copy() {
    try { await navigator.clipboard.writeText(value); setDone(true); setTimeout(() => setDone(false), 2500); }
    catch { window.prompt(`Copy ${what}:`, value); }
  }
  return <button type="button" data-bm="sm" onClick={() => void copy()} className={small} aria-label={done ? `${what} copied` : `${label} ${what}`}><span aria-live="polite">{done ? "Copied" : label}</span></button>;
}

/** One labelled fact with its copy button, for use inside a <dl>. The button sits in the <dd>: a list row holds only dt and dd. */
export function CopyLine({ label, value, copy, testid }: { label: string; value: string; copy?: string; testid?: string }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 py-3">
      <dt className="font-body text-sm text-brand-black/70">{label}</dt>
      <dd className="col-start-1 font-body text-lg font-semibold break-all" data-testid={testid}>{value}</dd>
      <dd className="col-start-2 row-start-1 row-span-2"><CopyButton value={copy ?? value} what={label.toLowerCase()} /></dd>
    </div>
  );
}

/** A link to send to people: the address, a copy button, and the phone's own share sheet when it has one. */
export function ShareLink({ url, title, label }: { url: string; title: string; label: string }) {
  const share = () => { if (navigator.share) void navigator.share({ title, url }).catch(() => {}); else window.location.assign(`mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(url)}`); };
  return (
    <div className="flex flex-wrap items-end gap-3">
      <label className="font-body text-sm flex-1 min-w-0 basis-64">{label}<input readOnly value={url} onFocus={(e) => e.currentTarget.select()} className="mt-1 w-full h-11 px-3 border border-brand-grey-dark bg-white text-base" /></label>
      <CopyButton value={url} what="the link" label="Copy" />
      <button type="button" data-bm="sm" onClick={share} className={small}>Send</button>
    </div>
  );
}
