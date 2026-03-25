"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import type { TenantPricing, PrintMethod } from "@/types/database";
import { Plus, Trash2, ArrowLeft } from "lucide-react";
import { cn } from "@/lib/utils";
import toast from "react-hot-toast";
import Image from "next/image";
import {
  SCREEN_PRINT_RATES,
  EMBROIDERY_RATES,
  DTF_RATES_BY_SIZE,
  DTG_RATES_BY_SIZE,
} from "@/lib/pricing/matrices";

const METHODS: { value: PrintMethod; label: string }[] = [
  { value: "screen_print", label: "Screen Print" },
  { value: "embroidery", label: "Embroidery" },
  { value: "dtf", label: "DTF" },
  { value: "dtg", label: "DTG" },
];

const QTY_TIERS = [
  { min: 1, max: 23 },
  { min: 24, max: 49 },
  { min: 50, max: 99 },
  { min: 100, max: 249 },
  { min: 250, max: 499 },
  { min: 500, max: null },
];

function tierLabel(min: number, max: number | null) {
  return max == null ? `${min}+` : `${min}-${max}`;
}

export default function AdminPricingPage() {
  const [rows, setRows] = useState<TenantPricing[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeMethod, setActiveMethod] = useState<PrintMethod>("screen_print");
  const [adding, setAdding] = useState(false);
  const [newRow, setNewRow] = useState({
    qty_tier_min: 1, qty_tier_max: 23, color_count: 1, stitch_count: 5000,
    price_per_piece: "", setup_fee: "",
  });

  useEffect(() => {
    fetch("/api/admin/pricing")
      .then((r) => r.json())
      .then((d) => setRows(d.rows ?? []))
      .catch(() => toast.error("Failed to load pricing"))
      .finally(() => setLoading(false));
  }, []);

  const methodRows = rows.filter((r) => r.method === activeMethod);

  const handleAdd = async () => {
    if (!newRow.price_per_piece) return toast.error("Enter a price");
    try {
      const body: Record<string, unknown> = {
        method: activeMethod,
        qty_tier_min: newRow.qty_tier_min,
        qty_tier_max: newRow.qty_tier_max,
        price_per_piece: parseFloat(newRow.price_per_piece),
        setup_fee: parseFloat(newRow.setup_fee || "0"),
      };
      if (activeMethod === "screen_print") body.color_count = newRow.color_count;
      if (activeMethod === "embroidery") body.stitch_count = newRow.stitch_count;

      const res = await fetch("/api/admin/pricing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error("Failed");
      const updated = await fetch("/api/admin/pricing").then((r) => r.json());
      setRows(updated.rows ?? []);
      setAdding(false);
      toast.success("Pricing saved");
    } catch {
      toast.error("Failed to save");
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await fetch("/api/admin/pricing", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      setRows((prev) => prev.filter((r) => r.id !== id));
      toast.success("Removed. Base rate now applies.");
    } catch {
      toast.error("Failed to remove");
    }
  };

  return (
    <div className="min-h-screen bg-brand-grey">
      <div className="bg-brand-black text-white px-6 py-4 flex items-center gap-4">
        <Link href="/admin" className="text-white/40 hover:text-white transition-colors">
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <Image src="/zillions logo white.png" alt="Zillions" width={120} height={32} className="h-8 w-auto" />
        <span className="font-subheading text-sm text-white/40 uppercase tracking-widest">Pricing Matrix</span>
      </div>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8">
        <div className="mb-6">
          <h1 className="font-display text-4xl tracking-widest mb-2">Base Pricing</h1>
          <p className="font-body text-sm text-brand-black/60">
            These are the live customer-facing rates from the pricing engine. Use overrides below to replace specific tiers for the Zillions storefront.
          </p>
        </div>

        {/* Method tabs */}
        <div className="flex gap-1 mb-6 border-b border-brand-grey-dark bg-white">
          {METHODS.map((m) => (
            <button key={m.value} onClick={() => setActiveMethod(m.value)}
              className={cn("px-5 py-3 font-subheading text-xs font-semibold uppercase tracking-wide border-b-2 transition-colors -mb-px",
                activeMethod === m.value ? "border-brand-red text-brand-red" : "border-transparent text-brand-black/50 hover:text-brand-black"
              )}>
              {m.label}
            </button>
          ))}
        </div>

        <div className="bg-white border border-brand-grey-dark p-6">
          {/* Live base rate reference from matrices.ts */}
          <div className="mb-6">
            <p className="font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/40 mb-3">
              Live Base Rates (from pricing engine)
            </p>

            {activeMethod === "screen_print" && (
              <div className="overflow-x-auto">
                <table className="text-xs border-collapse w-full">
                  <thead>
                    <tr className="bg-brand-grey">
                      <th className="text-left px-3 py-1.5 font-subheading uppercase tracking-wide">Qty</th>
                      {[1, 2, 3, 4, 5, 6].map((c) => (
                        <th key={c} className="px-3 py-1.5 font-subheading uppercase tracking-wide">{c} colour{c > 1 ? "s" : ""}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {SCREEN_PRINT_RATES.map((tier) => (
                      <tr key={tier.minQty} className="border-t border-brand-grey-dark">
                        <td className="px-3 py-1.5 font-semibold">{tierLabel(tier.minQty, tier.maxQty)}</td>
                        {[1, 2, 3, 4, 5, 6].map((c) => (
                          <td key={c} className="px-3 py-1.5 text-center text-brand-black/60">
                            ${(tier.byColors[c] ?? 0).toFixed(2)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="mt-2 font-body text-xs text-brand-black/40">Setup fee: $100 per colour per location</p>
              </div>
            )}

            {activeMethod === "embroidery" && (
              <div className="overflow-x-auto">
                <table className="text-xs border-collapse w-full">
                  <thead>
                    <tr className="bg-brand-grey">
                      <th className="text-left px-3 py-1.5 font-subheading uppercase tracking-wide">Qty</th>
                      {[5000, 6000, 7000, 8000, 9000, 10000].map((s) => (
                        <th key={s} className="px-3 py-1.5 font-subheading uppercase tracking-wide">{s / 1000}k stitches</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {EMBROIDERY_RATES.map((tier) => (
                      <tr key={tier.minQty} className="border-t border-brand-grey-dark">
                        <td className="px-3 py-1.5 font-semibold">{tierLabel(tier.minQty, tier.maxQty)}</td>
                        {[5000, 6000, 7000, 8000, 9000, 10000].map((s) => (
                          <td key={s} className="px-3 py-1.5 text-center text-brand-black/60">
                            ${(tier.byStitches[s] ?? 0).toFixed(2)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="mt-2 font-body text-xs text-brand-black/40">Digitizing fee: $180 base + $14/1k stitches above 8k</p>
              </div>
            )}

            {activeMethod === "dtf" && (
              <div className="overflow-x-auto">
                <table className="text-xs border-collapse w-full">
                  <thead>
                    <tr className="bg-brand-grey">
                      <th className="text-left px-3 py-1.5 font-subheading uppercase tracking-wide">Qty</th>
                      <th className="px-3 py-1.5 font-subheading uppercase tracking-wide">Small (&le;5x5)</th>
                      <th className="px-3 py-1.5 font-subheading uppercase tracking-wide">Medium (5-10)</th>
                      <th className="px-3 py-1.5 font-subheading uppercase tracking-wide">Large (10-14)</th>
                      <th className="px-3 py-1.5 font-subheading uppercase tracking-wide">XL (14+)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {DTF_RATES_BY_SIZE.map((tier) => (
                      <tr key={tier.minQty} className="border-t border-brand-grey-dark">
                        <td className="px-3 py-1.5 font-semibold">{tierLabel(tier.minQty, tier.maxQty)}</td>
                        {(["small", "medium", "large", "xl"] as const).map((sz) => (
                          <td key={sz} className="px-3 py-1.5 text-center text-brand-black/60">
                            ${tier.bySize[sz].toFixed(2)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {activeMethod === "dtg" && (
              <div className="flex flex-col gap-4">
                {(["light", "colored"] as const).map((type) => (
                  <div key={type}>
                    <p className="font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/50 mb-2">
                      {type === "light" ? "Light Garments" : "Dark / Coloured Garments"}
                    </p>
                    <div className="overflow-x-auto">
                      <table className="text-xs border-collapse w-full">
                        <thead>
                          <tr className="bg-brand-grey">
                            <th className="text-left px-3 py-1.5 font-subheading uppercase tracking-wide">Qty</th>
                            <th className="px-3 py-1.5 font-subheading uppercase tracking-wide">Small</th>
                            <th className="px-3 py-1.5 font-subheading uppercase tracking-wide">Medium</th>
                            <th className="px-3 py-1.5 font-subheading uppercase tracking-wide">Large</th>
                            <th className="px-3 py-1.5 font-subheading uppercase tracking-wide">XL</th>
                          </tr>
                        </thead>
                        <tbody>
                          {DTG_RATES_BY_SIZE[type].map((tier) => (
                            <tr key={tier.minQty} className="border-t border-brand-grey-dark">
                              <td className="px-3 py-1.5 font-semibold">{tierLabel(tier.minQty, tier.maxQty)}</td>
                              {(["small", "medium", "large", "xl"] as const).map((sz) => (
                                <td key={sz} className="px-3 py-1.5 text-center text-brand-black/60">
                                  ${tier.bySize[sz].toFixed(2)}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Custom overrides */}
          <div>
            <p className="font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/40 mb-3">
              Active Overrides (stored in DB, take priority over base)
            </p>

            {loading ? (
              <p className="font-body text-sm text-brand-black/40 py-4">Loading...</p>
            ) : methodRows.length > 0 ? (
              <div className="overflow-x-auto mb-4">
                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr className="bg-brand-grey">
                      <th className="text-left px-3 py-2 font-subheading text-xs uppercase tracking-wide">Qty Range</th>
                      {activeMethod === "screen_print" && <th className="px-3 py-2 font-subheading text-xs uppercase tracking-wide">Colours</th>}
                      {activeMethod === "embroidery" && <th className="px-3 py-2 font-subheading text-xs uppercase tracking-wide">Stitches</th>}
                      <th className="px-3 py-2 font-subheading text-xs uppercase tracking-wide">$/Piece</th>
                      <th className="px-3 py-2 font-subheading text-xs uppercase tracking-wide">Setup Fee</th>
                      <th className="px-3 py-2" />
                    </tr>
                  </thead>
                  <tbody>
                    {methodRows.map((row) => (
                      <tr key={row.id} className="border-t border-brand-grey-dark">
                        <td className="px-3 py-2 font-body">{row.qty_tier_min}-{row.qty_tier_max ?? "+"}</td>
                        {activeMethod === "screen_print" && <td className="px-3 py-2 font-body text-center">{row.color_count}</td>}
                        {activeMethod === "embroidery" && <td className="px-3 py-2 font-body text-center">{row.stitch_count?.toLocaleString()}</td>}
                        <td className="px-3 py-2 font-body text-center font-semibold text-brand-red">${row.price_per_piece.toFixed(2)}</td>
                        <td className="px-3 py-2 font-body text-center">${row.setup_fee.toFixed(2)}</td>
                        <td className="px-3 py-2 text-right">
                          <button onClick={() => handleDelete(row.id)} className="text-brand-black/30 hover:text-brand-red transition-colors">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="font-body text-sm text-brand-black/40 py-2 mb-4">No overrides. Live base rates apply.</p>
            )}

            {adding ? (
              <div className="border border-brand-grey-dark p-4 flex flex-col gap-3">
                <p className="font-subheading text-xs font-semibold uppercase tracking-widest">Add Override</p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div>
                    <label className="block label-red mb-1">Qty Range</label>
                    <select className="w-full h-9 px-2 border border-brand-grey-dark font-body text-xs bg-white"
                      value={newRow.qty_tier_min}
                      onChange={(e) => {
                        const tier = QTY_TIERS.find((t) => t.min === parseInt(e.target.value));
                        setNewRow({ ...newRow, qty_tier_min: tier?.min ?? 1, qty_tier_max: tier?.max ?? 23 });
                      }}>
                      {QTY_TIERS.map((t) => (
                        <option key={t.min} value={t.min}>{tierLabel(t.min, t.max)}</option>
                      ))}
                    </select>
                  </div>
                  {activeMethod === "screen_print" && (
                    <div>
                      <label className="block label-red mb-1">Colours</label>
                      <select className="w-full h-9 px-2 border border-brand-grey-dark font-body text-xs bg-white"
                        value={newRow.color_count}
                        onChange={(e) => setNewRow({ ...newRow, color_count: parseInt(e.target.value) })}>
                        {[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n}</option>)}
                      </select>
                    </div>
                  )}
                  {activeMethod === "embroidery" && (
                    <div>
                      <label className="block label-red mb-1">Stitches</label>
                      <select className="w-full h-9 px-2 border border-brand-grey-dark font-body text-xs bg-white"
                        value={newRow.stitch_count}
                        onChange={(e) => setNewRow({ ...newRow, stitch_count: parseInt(e.target.value) })}>
                        {[5000, 6000, 7000, 8000, 9000, 10000].map((s) => <option key={s} value={s}>{s.toLocaleString()}</option>)}
                      </select>
                    </div>
                  )}
                  <div>
                    <label className="block label-red mb-1">$/Piece</label>
                    <input type="number" step="0.01" min="0" placeholder="0.00"
                      className="w-full h-9 px-2 border border-brand-grey-dark font-body text-xs focus:outline-none"
                      value={newRow.price_per_piece}
                      onChange={(e) => setNewRow({ ...newRow, price_per_piece: e.target.value })} />
                  </div>
                  <div>
                    <label className="block label-red mb-1">Setup Fee</label>
                    <input type="number" step="0.01" min="0" placeholder="0.00"
                      className="w-full h-9 px-2 border border-brand-grey-dark font-body text-xs focus:outline-none"
                      value={newRow.setup_fee}
                      onChange={(e) => setNewRow({ ...newRow, setup_fee: e.target.value })} />
                  </div>
                </div>
                <div className="flex gap-2">
                  <button onClick={handleAdd}
                    className="px-4 py-2 bg-brand-red text-white font-subheading text-xs font-semibold uppercase tracking-wide hover:bg-brand-red-dark transition-colors">
                    Save Override
                  </button>
                  <button onClick={() => setAdding(false)}
                    className="px-4 py-2 border border-brand-grey-dark font-subheading text-xs font-semibold uppercase tracking-wide hover:border-brand-red hover:text-brand-red transition-colors">
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <button onClick={() => setAdding(true)}
                className="flex items-center gap-2 px-4 py-2 border border-dashed border-brand-grey-dark font-subheading text-xs font-semibold uppercase tracking-wide hover:border-brand-red hover:text-brand-red transition-colors">
                <Plus className="w-3.5 h-3.5" /> Add Override
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
