"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCartStore, type CartItem } from "@/lib/cart/cartStore";
import { bySize } from "@/lib/sizes";
import { post } from "@/features/orders/order-call";

const act = "min-h-11 px-1 py-2 underline hover:text-brand-red font-body text-sm";

/** Change the pieces of a cart line by size, or let the team fill in their own sizes by link. */
export function LineTools({ item, offered }: { item: CartItem; offered: string[] }) {
  const router = useRouter();
  const setSizes = useCartStore((s) => s.setSizes), setSizeList = useCartStore((s) => s.setSizeList);
  const [open, setOpen] = useState(false), [draft, setDraft] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState("");
  const sizes = [...new Set([...offered, ...Object.keys(item.sizeBreakdown)])].sort(bySize);
  const total = sizes.reduce((n, z) => n + (Number(draft[z]) || 0), 0);

  function edit() { setDraft(Object.fromEntries(sizes.map((z) => [z, item.sizeBreakdown[z] ? String(item.sizeBreakdown[z]) : ""]))); setMsg(""); setOpen(true); }
  function save(e: React.FormEvent) {
    e.preventDefault();
    if (total === 0) { setMsg("Enter at least one piece, or remove the item."); return; }
    setSizes(item.id, Object.fromEntries(sizes.map((z) => [z, Number(draft[z]) || 0]))); setOpen(false);
  }
  async function collect() {
    setBusy(true); setMsg("");
    const r = await post<{ manage_token: string }>("/api/sizes/make", { title: item.productName, color: item.color, sizes, cart_line: item });
    if (r.ok && r.manage_token) { setSizeList(item.id, r.manage_token); router.push(`/sizes/manage/${r.manage_token}`); return; }
    setBusy(false); setMsg(r.message ?? "That did not go through. Try again.");
  }
  return (
    <div className="mt-2">
      {!open && <div className="flex flex-wrap items-center gap-x-4">
        <button type="button" onClick={edit} className={act}>Change sizes<span className="sr-only"> of {item.productName}</span></button>
        {item.sizeList ? <Link href={`/sizes/manage/${item.sizeList}`} className={`${act} inline-flex items-center`}>Open the team size list</Link>
          : sizes.length > 1 && <button type="button" disabled={busy} title={busy ? "One moment: this is still working." : undefined} onClick={() => void collect()} className={`${act} disabled:opacity-60`}>{busy ? "Making the link" : "Collect team sizes"}<span className="sr-only"> for {item.productName}</span></button>}
      </div>}
      {open && (
        <form onSubmit={save} noValidate className="mt-1 border border-brand-grey-dark p-3 bg-brand-grey">
          <fieldset><legend className="font-body text-sm mb-2">Pieces in each size</legend>
            <div className="flex flex-wrap gap-2">{sizes.map((z) => <label key={z} className="font-subheading text-xs font-semibold uppercase flex flex-col gap-1">{z}
              <input inputMode="numeric" value={draft[z] ?? ""} onChange={(e) => setDraft({ ...draft, [z]: e.target.value.replace(/\D/g, "").slice(0, 5) })} className="h-11 w-16 px-2 border border-brand-grey-dark bg-white font-body text-base text-center" /></label>)}</div>
          </fieldset>
          <div className="flex flex-wrap items-center gap-3 mt-3"><button data-bm="sm" className="h-11 px-5 bg-brand-black text-white font-subheading font-semibold uppercase tracking-widest text-xs hover:bg-brand-red">Save {total} {total === 1 ? "piece" : "pieces"}</button>
            <button type="button" onClick={() => setOpen(false)} className={act}>Keep it as it was</button></div>
        </form>
      )}
      {msg && <p role="alert" className="font-body text-sm text-brand-red mt-1">{msg}</p>}
    </div>
  );
}
