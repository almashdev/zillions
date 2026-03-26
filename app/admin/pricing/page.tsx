"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { ArrowLeft, RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";
import toast from "react-hot-toast";
import Image from "next/image";
import {
  SCREEN_PRINT_RATES,
  EMBROIDERY_RATES,
  DTF_RATES_BY_SIZE,
  DTG_RATES_BY_SIZE,
} from "@/lib/pricing/matrices";

type PrintMethod = "screen_print" | "embroidery" | "dtf" | "dtg";

const METHODS: { value: PrintMethod; label: string }[] = [
  { value: "screen_print", label: "Screen Print" },
  { value: "embroidery", label: "Embroidery" },
  { value: "dtf", label: "DTF" },
  { value: "dtg", label: "DTG" },
];

const SP_QTY_TIERS = SCREEN_PRINT_RATES.map((r) => ({ min: r.minQty, max: r.maxQty }));
const SP_COLORS = [1, 2, 3, 4, 5, 6];
const EMB_QTY_TIERS = EMBROIDERY_RATES.map((r) => ({ min: r.minQty, max: r.maxQty }));
const EMB_STITCHES = [5000, 6000, 7000, 8000, 9000, 10000];

function tierLabel(min: number, max: number | null) {
  return max == null ? `${min}+` : `${min}–${max}`;
}

function spKey(min: number, colors: number) { return `sp_${min}_${colors}`; }
function embKey(min: number, stitches: number) { return `emb_${min}_${stitches}`; }

type CellMap = Record<string, string>; // key -> display value
type OverrideIdMap = Record<string, string>; // key -> DB row id

export default function AdminPricingPage() {
  const [activeMethod, setActiveMethod] = useState<PrintMethod>("screen_print");
  const [cells, setCells] = useState<CellMap>({});
  const [overrideIds, setOverrideIds] = useState<OverrideIdMap>({});
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);

  // Build base rate map for screen print
  const spBase: CellMap = {};
  for (const tier of SCREEN_PRINT_RATES) {
    for (const c of SP_COLORS) {
      spBase[spKey(tier.minQty, c)] = (tier.byColors[c] ?? 0).toFixed(2);
    }
  }

  // Build base rate map for embroidery
  const embBase: CellMap = {};
  for (const tier of EMBROIDERY_RATES) {
    for (const s of EMB_STITCHES) {
      const val = (tier.byStitches as Record<number, number>)[s];
      embBase[embKey(tier.minQty, s)] = val != null ? val.toFixed(2) : "";
    }
  }

  const baseMap = activeMethod === "screen_print" ? spBase : activeMethod === "embroidery" ? embBase : {};

  const loadPricing = useCallback(async () => {
    setLoading(true);
    try {
      const d = await fetch("/api/admin/pricing").then((r) => r.json());
      const rows: { id: string; method: string; qty_tier_min: number; color_count: number | null; stitch_count: number | null; price_per_piece: number }[] = d.rows ?? [];

      const newCells: CellMap = {};
      const newIds: OverrideIdMap = {};

      for (const row of rows) {
        let key: string | null = null;
        if (row.method === "screen_print" && row.color_count != null) {
          key = spKey(row.qty_tier_min, row.color_count);
        } else if (row.method === "embroidery" && row.stitch_count != null) {
          key = embKey(row.qty_tier_min, row.stitch_count);
        }
        if (key) {
          newCells[key] = Number(row.price_per_piece).toFixed(2);
          newIds[key] = row.id;
        }
      }

      setCells(newCells);
      setOverrideIds(newIds);
    } catch {
      toast.error("Failed to load pricing");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadPricing(); }, [loadPricing]);

  function effectiveValue(key: string): string {
    return cells[key] ?? baseMap[key] ?? "";
  }

  function isModified(key: string): boolean {
    const override = cells[key];
    if (override == null) return false;
    const base = baseMap[key];
    return base == null || parseFloat(override) !== parseFloat(base);
  }

  function handleChange(key: string, val: string) {
    setCells((prev) => ({ ...prev, [key]: val }));
  }

  async function handleReset(key: string) {
    const id = overrideIds[key];
    if (id) {
      await fetch("/api/admin/pricing", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      setOverrideIds((prev) => { const n = { ...prev }; delete n[key]; return n; });
    }
    setCells((prev) => { const n = { ...prev }; delete n[key]; return n; });
  }

  async function handleSave() {
    setSaving(true);
    try {
      const saves: Promise<unknown>[] = [];

      for (const [key, val] of Object.entries(cells)) {
        const price = parseFloat(val);
        if (isNaN(price)) continue;
        const base = baseMap[key];
        if (base != null && parseFloat(base) === price) continue; // unchanged

        let body: Record<string, unknown> = { price_per_piece: price, setup_fee: 0 };

        if (key.startsWith("sp_")) {
          const [, minStr, colorStr] = key.split("_");
          const min = parseInt(minStr);
          const tier = SCREEN_PRINT_RATES.find((r) => r.minQty === min);
          body = { ...body, method: "screen_print", qty_tier_min: min, qty_tier_max: tier?.maxQty ?? null, color_count: parseInt(colorStr) };
        } else if (key.startsWith("emb_")) {
          const [, minStr, stitchStr] = key.split("_");
          const min = parseInt(minStr);
          const tier = EMBROIDERY_RATES.find((r) => r.minQty === min);
          body = { ...body, method: "embroidery", qty_tier_min: min, qty_tier_max: tier?.maxQty ?? null, stitch_count: parseInt(stitchStr) };
        }

        saves.push(
          fetch("/api/admin/pricing", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          })
        );
      }

      await Promise.all(saves);
      await loadPricing();
      toast.success("Pricing saved");
    } catch {
      toast.error("Failed to save");
    } finally {
      setSaving(false);
    }
  }

  const hasChanges = Object.entries(cells).some(([key]) => isModified(key));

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
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="font-display text-4xl tracking-widest mb-1">Pricing</h1>
            <p className="font-body text-sm text-brand-black/60">Edit cells directly. Highlighted cells differ from built-in defaults.</p>
          </div>
          {hasChanges && (
            <button
              onClick={handleSave}
              disabled={saving}
              className="px-6 py-2.5 bg-brand-red text-white font-subheading text-sm font-semibold uppercase tracking-wide hover:bg-brand-red-dark disabled:opacity-50 transition-colors"
            >
              {saving ? "Saving..." : "Save Changes"}
            </button>
          )}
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

        {loading ? (
          <p className="font-body text-sm text-brand-black/40">Loading...</p>
        ) : (
          <div className="bg-white border border-brand-grey-dark p-6 overflow-x-auto">

            {activeMethod === "screen_print" && (
              <>
                <p className="font-body text-xs text-brand-black/40 mb-4">Setup fee: $100 per colour per location (fixed). Edit price per piece below.</p>
                <table className="border-collapse text-sm w-full">
                  <thead>
                    <tr className="bg-brand-grey">
                      <th className="text-left px-3 py-2 font-subheading text-xs uppercase tracking-wide border border-brand-grey-dark">Qty</th>
                      {SP_COLORS.map((c) => (
                        <th key={c} className="px-3 py-2 font-subheading text-xs uppercase tracking-wide border border-brand-grey-dark text-center">
                          {c} colour{c > 1 ? "s" : ""}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {SP_QTY_TIERS.map((tier) => (
                      <tr key={tier.min}>
                        <td className="px-3 py-2 font-subheading text-xs font-semibold border border-brand-grey-dark bg-brand-grey/50">
                          {tierLabel(tier.min, tier.max)}
                        </td>
                        {SP_COLORS.map((c) => {
                          const key = spKey(tier.min, c);
                          const modified = isModified(key);
                          return (
                            <td key={c} className={cn("border border-brand-grey-dark p-0", modified && "bg-yellow-50")}>
                              <div className="flex items-center">
                                <span className="pl-2 text-brand-black/40 text-xs">$</span>
                                <input
                                  type="number"
                                  step="0.01"
                                  min="0"
                                  className="w-full h-9 px-1 font-body text-sm text-center focus:outline-none bg-transparent"
                                  value={effectiveValue(key)}
                                  onChange={(e) => handleChange(key, e.target.value)}
                                />
                                {modified && (
                                  <button onClick={() => handleReset(key)} className="pr-1 text-brand-black/20 hover:text-brand-red transition-colors" title="Reset to default">
                                    <RotateCcw className="w-3 h-3" />
                                  </button>
                                )}
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}

            {activeMethod === "embroidery" && (
              <>
                <p className="font-body text-xs text-brand-black/40 mb-4">Digitizing fee: $180 base + $14/1k stitches above 8k (fixed). Edit price per piece below.</p>
                <table className="border-collapse text-sm w-full">
                  <thead>
                    <tr className="bg-brand-grey">
                      <th className="text-left px-3 py-2 font-subheading text-xs uppercase tracking-wide border border-brand-grey-dark">Qty</th>
                      {EMB_STITCHES.map((s) => (
                        <th key={s} className="px-3 py-2 font-subheading text-xs uppercase tracking-wide border border-brand-grey-dark text-center">
                          {s / 1000}k stitches
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {EMB_QTY_TIERS.map((tier) => (
                      <tr key={tier.min}>
                        <td className="px-3 py-2 font-subheading text-xs font-semibold border border-brand-grey-dark bg-brand-grey/50">
                          {tierLabel(tier.min, tier.max)}
                        </td>
                        {EMB_STITCHES.map((s) => {
                          const key = embKey(tier.min, s);
                          const val = effectiveValue(key);
                          if (!val) return <td key={s} className="border border-brand-grey-dark px-3 py-2 text-center text-brand-black/20">—</td>;
                          const modified = isModified(key);
                          return (
                            <td key={s} className={cn("border border-brand-grey-dark p-0", modified && "bg-yellow-50")}>
                              <div className="flex items-center">
                                <span className="pl-2 text-brand-black/40 text-xs">$</span>
                                <input
                                  type="number"
                                  step="0.01"
                                  min="0"
                                  className="w-full h-9 px-1 font-body text-sm text-center focus:outline-none bg-transparent"
                                  value={val}
                                  onChange={(e) => handleChange(key, e.target.value)}
                                />
                                {modified && (
                                  <button onClick={() => handleReset(key)} className="pr-1 text-brand-black/20 hover:text-brand-red transition-colors" title="Reset to default">
                                    <RotateCcw className="w-3 h-3" />
                                  </button>
                                )}
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}

            {activeMethod === "dtf" && (
              <>
                <p className="font-body text-xs text-brand-black/40 mb-4">DTF rates (read-only reference). Per-size customization is not yet supported.</p>
                <table className="border-collapse text-xs w-full">
                  <thead>
                    <tr className="bg-brand-grey">
                      <th className="text-left px-3 py-2 font-subheading uppercase tracking-wide border border-brand-grey-dark">Qty</th>
                      <th className="px-3 py-2 font-subheading uppercase tracking-wide border border-brand-grey-dark text-center">Small (&le;5&quot;)</th>
                      <th className="px-3 py-2 font-subheading uppercase tracking-wide border border-brand-grey-dark text-center">Medium (5–10&quot;)</th>
                      <th className="px-3 py-2 font-subheading uppercase tracking-wide border border-brand-grey-dark text-center">Large (10–14&quot;)</th>
                      <th className="px-3 py-2 font-subheading uppercase tracking-wide border border-brand-grey-dark text-center">XL (14+&quot;)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {DTF_RATES_BY_SIZE.map((tier) => (
                      <tr key={tier.minQty}>
                        <td className="px-3 py-2 font-semibold border border-brand-grey-dark bg-brand-grey/50">{tierLabel(tier.minQty, tier.maxQty)}</td>
                        {(["small", "medium", "large", "xl"] as const).map((sz) => (
                          <td key={sz} className="px-3 py-2 border border-brand-grey-dark text-center text-brand-black/70">
                            ${tier.bySize[sz].toFixed(2)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}

            {activeMethod === "dtg" && (
              <div className="flex flex-col gap-6">
                <p className="font-body text-xs text-brand-black/40">DTG rates (read-only reference). Per-size customization is not yet supported.</p>
                {(["light", "colored"] as const).map((type) => (
                  <div key={type}>
                    <p className="font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/50 mb-2">
                      {type === "light" ? "Light Garments" : "Dark / Coloured Garments"}
                    </p>
                    <table className="border-collapse text-xs w-full">
                      <thead>
                        <tr className="bg-brand-grey">
                          <th className="text-left px-3 py-2 font-subheading uppercase tracking-wide border border-brand-grey-dark">Qty</th>
                          {(["small", "medium", "large", "xl"] as const).map((sz) => (
                            <th key={sz} className="px-3 py-2 font-subheading uppercase tracking-wide border border-brand-grey-dark text-center capitalize">{sz}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {DTG_RATES_BY_SIZE[type].map((tier) => (
                          <tr key={tier.minQty}>
                            <td className="px-3 py-2 font-semibold border border-brand-grey-dark bg-brand-grey/50">{tierLabel(tier.minQty, tier.maxQty)}</td>
                            {(["small", "medium", "large", "xl"] as const).map((sz) => (
                              <td key={sz} className="px-3 py-2 border border-brand-grey-dark text-center text-brand-black/70">
                                ${tier.bySize[sz].toFixed(2)}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ))}
              </div>
            )}

          </div>
        )}
      </div>
    </div>
  );
}
