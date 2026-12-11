"use client";

import { useState, useCallback, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { useCurrency } from "@/lib/currency/context";
import { calculatePriceRange } from "@/lib/pricing/engine";
import type { PrintMethod, PrintLocation, SpeedTier } from "@/types/database";
import type { DecorationConfig, PrintSize } from "@/lib/pricing/types";
import { pill } from "@almash/kit/ui/pill";
import { sendLead, Problems, type LeadResult } from "@/features/forms/lead";
import { CheckCircle, Plus, Trash2 } from "lucide-react";

// Bundle pre-fill configs matching bundles page IDs
const BUNDLE_PREFILLS: Record<string, Array<Partial<QuoteItem>>> = {
  "starter-team": [
    { productType: "t-shirt", productStyle: "25 T-Shirts", quantity: 25, method: "screen_print", colorCount: 2, locations: ["front"] },
    { productType: "hat-snapback", productStyle: "25 Hats", quantity: 25, method: "embroidery", stitchCount: 8000, threadColors: 2, locations: ["left_chest"] },
  ],
  "full-team": [
    { productType: "t-shirt", productStyle: "25 T-Shirts", quantity: 25, method: "screen_print", colorCount: 2, locations: ["front"] },
    { productType: "hat-snapback", productStyle: "25 Hats", quantity: 25, method: "embroidery", stitchCount: 8000, threadColors: 2, locations: ["left_chest"] },
    { productType: "hoodie", productStyle: "25 Hoodies", quantity: 25, method: "embroidery", stitchCount: 8000, threadColors: 2, locations: ["left_chest"] },
  ],
  "event-pack": [
    { productType: "t-shirt", productStyle: "50 T-Shirts", quantity: 50, method: "screen_print", colorCount: 1, locations: ["front"] },
    { productType: "hat-snapback", productStyle: "50 Hats", quantity: 50, method: "embroidery", stitchCount: 5000, threadColors: 1, locations: ["front"] },
  ],
  "merch-drop": [
    { productType: "t-shirt", productStyle: "50 T-Shirts", quantity: 50, method: "screen_print", colorCount: 3, locations: ["front"] },
    { productType: "hoodie", productStyle: "25 Hoodies", quantity: 25, method: "screen_print", colorCount: 3, locations: ["front"] },
    { productType: "hat-snapback", productStyle: "25 Hats", quantity: 25, method: "embroidery", stitchCount: 8000, threadColors: 3, locations: ["front"] },
  ],
  "corporate-gift": [
    { productType: "polo", productStyle: "25 Polo Shirts", quantity: 25, method: "embroidery", stitchCount: 8000, threadColors: 2, locations: ["left_chest"] },
    { productType: "hat-snapback", productStyle: "25 Hats", quantity: 25, method: "embroidery", stitchCount: 8000, threadColors: 2, locations: ["left_chest"] },
  ],
  "all-in": [
    { productType: "t-shirt", productStyle: "50 T-Shirts", quantity: 50, method: "screen_print", colorCount: 2, locations: ["front"] },
    { productType: "hoodie", productStyle: "50 Hoodies", quantity: 50, method: "screen_print", colorCount: 2, locations: ["front"] },
    { productType: "hat-snapback", productStyle: "50 Hats", quantity: 50, method: "embroidery", stitchCount: 8000, threadColors: 2, locations: ["left_chest"] },
  ],
};

const PRODUCT_TYPES = [
  { value: "t-shirt", label: "T-Shirt" },
  { value: "hoodie", label: "Hoodie" },
  { value: "crewneck", label: "Crewneck" },
  { value: "hat-snapback", label: "Hat (Snapback)" },
  { value: "hat-fitted", label: "Hat (Fitted)" },
  { value: "hat-dad", label: "Hat (Dad Hat)" },
  { value: "tote-bag", label: "Tote Bag" },
  { value: "long-sleeve", label: "Long Sleeve" },
  { value: "polo", label: "Polo" },
  { value: "jacket", label: "Jacket" },
  { value: "promo", label: "Promo Product" },
];

const LOCATIONS: { value: PrintLocation; label: string }[] = [
  { value: "front", label: "Front" },
  { value: "back", label: "Back" },
  { value: "left_chest", label: "Left Chest" },
  { value: "right_chest", label: "Right Chest" },
  { value: "left_sleeve", label: "Left Sleeve" },
  { value: "right_sleeve", label: "Right Sleeve" },
];

interface QuoteItem {
  id: string;
  productType: string;
  productStyle: string;
  quantity: number;
  method: PrintMethod;
  locations: PrintLocation[];
  colorCount: number;
  stitchCount: number;
  threadColors: number;
  printSize: PrintSize;
  speedTier: SpeedTier;
  notes: string;
}

function makeItem(): QuoteItem {
  return {
    id: Math.random().toString(36).slice(2),
    productType: "t-shirt",
    productStyle: "",
    quantity: 50,
    method: "screen_print",
    locations: ["front"],
    colorCount: 1,
    stitchCount: 8000,
    threadColors: 2,
    printSize: "large",
    speedTier: "economy",
    notes: "",
  };
}

function itemEstimate(item: QuoteItem): { low: number; high: number } | null {
  try {
    const base = { locations: item.locations, printSize: item.printSize, quantity: item.quantity };
    let config: DecorationConfig;
    if (item.method === "screen_print") config = { ...base, method: "screen_print", colorCount: item.colorCount };
    else if (item.method === "embroidery") config = { ...base, method: "embroidery", stitchCount: item.stitchCount };
    else if (item.method === "dtf") config = { ...base, method: "dtf" };
    else config = { ...base, method: "dtg" };
    return calculatePriceRange(item.productType as Parameters<typeof calculatePriceRange>[0], config, item.speedTier);
  } catch {
    return null;
  }
}

function ItemForm({
  item,
  index,
  onChange,
  onRemove,
  canRemove,
}: {
  item: QuoteItem;
  index: number;
  onChange: (updated: QuoteItem) => void;
  onRemove: () => void;
  canRemove: boolean;
}) {
  const { formatPrice } = useCurrency();
  const set = (patch: Partial<QuoteItem>) => onChange({ ...item, ...patch });

  const toggleLocation = (loc: PrintLocation) => {
    set({
      locations: item.locations.includes(loc)
        ? item.locations.filter((l) => l !== loc)
        : [...item.locations, loc],
    });
  };

  const est = itemEstimate(item);

  return (
    <div className="border border-brand-grey-dark p-6 flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <p className="font-subheading text-sm font-semibold uppercase tracking-widest">
          Item {index + 1}
        </p>
        {canRemove && (
          <button type="button" onClick={onRemove} aria-label={`Remove item ${index + 1}`} className="text-brand-black/60 hover:text-brand-red transition-colors">
            <Trash2 className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Product + Qty */}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor={`q${index}-product-type`} className="block label-red mb-1">Product Type</label>
          <select id={`q${index}-product-type`} className="w-full h-10 px-3 border border-brand-grey-dark font-body text-sm bg-white focus:outline-none focus:border-brand-black"
            value={item.productType} onChange={(e) => set({ productType: e.target.value })}>
            {PRODUCT_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor={`q${index}-quantity`} className="block label-red mb-1">Quantity</label>
          <input id={`q${index}-quantity`} type="number" min={1} required
            className="w-full h-10 px-3 border border-brand-grey-dark font-body text-sm focus:outline-none focus:border-brand-black"
            value={item.quantity} onChange={(e) => set({ quantity: parseInt(e.target.value) || 1 })} />
        </div>
      </div>
      <div>
        <label htmlFor={`q${index}-brand-style`} className="block label-red mb-1">Brand / Style (optional)</label>
        <input id={`q${index}-brand-style`} type="text"
          className="w-full h-10 px-3 border border-brand-grey-dark font-body text-sm focus:outline-none focus:border-brand-black"
          placeholder="e.g. Gildan 18500 Heavy Blend Hoodie, Black"
          value={item.productStyle} onChange={(e) => set({ productStyle: e.target.value })} />
      </div>

      {/* Method */}
      <div>
        <label className="block label-red mb-1">Print Method</label>
        <div className="grid grid-cols-4 gap-1.5">
          {(["screen_print", "embroidery", "dtf", "dtg"] as PrintMethod[]).map((m) => (
            <button key={m} type="button" onClick={() => set({ method: m })}
              className={`py-2 font-subheading text-xs font-semibold uppercase tracking-wide border transition-colors ${item.method === m ? "bg-brand-black text-white border-brand-black" : "border-brand-grey-dark hover:border-brand-red"}`}>
              {m.replace("_", " ")}
            </button>
          ))}
        </div>
      </div>

      {/* Locations */}
      <div>
        <label className="block label-red mb-1">Print Locations</label>
        <div className="flex flex-wrap gap-1.5">
          {LOCATIONS.map((l) => (
            <button data-bm="sm" key={l.value} type="button" onClick={() => toggleLocation(l.value)}
              className={`px-3 py-1.5 font-subheading text-xs font-semibold uppercase tracking-wide border transition-colors ${item.locations.includes(l.value) ? "bg-brand-red text-white border-brand-red" : "border-brand-grey-dark hover:border-brand-red"}`}>
              {l.label}
            </button>
          ))}
        </div>
      </div>

      {/* Method-specific */}
      {item.method === "screen_print" && (
        <div>
          <label className="block label-red mb-1">Ink Colors: {item.colorCount}</label>
          <div className="flex gap-1.5">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <button key={n} type="button" onClick={() => set({ colorCount: n })}
                className={`w-9 h-9 font-subheading text-sm font-semibold border transition-colors ${item.colorCount === n ? "bg-brand-black text-white border-brand-black" : "border-brand-grey-dark hover:border-brand-red"}`}>
                {n}
              </button>
            ))}
          </div>
        </div>
      )}

      {item.method === "embroidery" && (
        <>
          <div>
            <label className="block label-red mb-1">Stitch Count</label>
            <div className="grid grid-cols-6 gap-1.5">
              {[5000, 6000, 7000, 8000, 9000, 10000].map((s) => (
                <button key={s} type="button" onClick={() => set({ stitchCount: s })}
                  className={`py-2 font-subheading text-xs font-semibold border transition-colors ${item.stitchCount === s ? "bg-brand-black text-white border-brand-black" : "border-brand-grey-dark hover:border-brand-red"}`}>
                  {(s / 1000).toFixed(0)}k
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="block label-red mb-1">Thread Colors: {item.threadColors}</label>
            <div className="flex gap-1.5">
              {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                <button key={n} type="button" onClick={() => set({ threadColors: n })}
                  className={`w-9 h-9 font-subheading text-sm font-semibold border transition-colors ${item.threadColors === n ? "bg-brand-black text-white border-brand-black" : "border-brand-grey-dark hover:border-brand-red"}`}>
                  {n}
                </button>
              ))}
            </div>
            <p className="font-body text-xs text-brand-black/60 mt-1">Number of thread colors in your design</p>
          </div>
        </>
      )}

      {/* Speed */}
      <div>
        <label className="block label-red mb-1">Production Speed</label>
        <div className="grid grid-cols-3 gap-1.5">
          {(["economy", "standard", "rush"] as SpeedTier[]).map((s) => (
            <button key={s} type="button" onClick={() => set({ speedTier: s })}
              className={`py-2 font-subheading text-xs font-semibold uppercase tracking-wide border transition-colors ${item.speedTier === s ? "bg-brand-black text-white border-brand-black" : "border-brand-grey-dark hover:border-brand-red"}`}>
              {s === "economy" ? "Economy (−5%)" : s === "rush" ? "Rush (+20%)" : "Standard"}
            </button>
          ))}
        </div>
      </div>

      {/* Item notes */}
      <div>
        <label htmlFor={`q${index}-notes-for-this-item`} className="block label-red mb-1">Notes for this item (optional)</label>
        <textarea id={`q${index}-notes-for-this-item`} rows={2}
          className="w-full px-3 py-2 border border-brand-grey-dark font-body text-sm focus:outline-none focus:border-brand-black resize-none"
          placeholder="Colors, artwork details, special requirements..."
          value={item.notes} onChange={(e) => set({ notes: e.target.value })} />
      </div>

      {/* Item estimate */}
      {est && (
        <div className="bg-brand-grey px-4 py-2.5 flex items-center justify-between">
          <span className="font-subheading text-xs uppercase tracking-wide text-brand-black/60">Est. for this item</span>
          <span className="font-display text-lg tracking-widest text-brand-red">
            {formatPrice(est.low)} to {formatPrice(est.high)}
          </span>
        </div>
      )}
    </div>
  );
}

export default function QuotePage() {
  const { formatPrice } = useCurrency();
  const searchParams = useSearchParams();
  const [submitted, setSubmitted] = useState(false);
  const [result, setResult] = useState<LeadResult | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [items, setItems] = useState<QuoteItem[]>([makeItem()]);
  const [contact, setContact] = useState({ name: "", email: "", phone: "", notes: "" });

  // Pre-fill from bundle param
  useEffect(() => {
    const bundleId = searchParams.get("bundle");
    if (bundleId && BUNDLE_PREFILLS[bundleId]) {
      const prefilled = BUNDLE_PREFILLS[bundleId].map((patch) => ({ ...makeItem(), ...patch }));
      setItems(prefilled);
    }
  }, [searchParams]);

  const updateItem = useCallback((id: string, updated: QuoteItem) => {
    setItems((prev) => prev.map((it) => (it.id === id ? updated : it)));
  }, []);

  const removeItem = useCallback((id: string) => {
    setItems((prev) => prev.filter((it) => it.id !== id));
  }, []);

  const totalEstimate = items.reduce(
    (acc, item) => {
      const est = itemEstimate(item);
      return { low: acc.low + (est?.low ?? 0), high: acc.high + (est?.high ?? 0) };
    },
    { low: 0, high: 0 }
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (items.some((it) => it.locations.length === 0)) {
      pill.error("Each item needs at least one print location.");
      return;
    }
    setSubmitting(true);
    try {
      const itemSummaries = items.map((it, i) => {
        const methodLabel = it.method.replace("_", " ");
        const locs = it.locations.join(", ");
        const productDesc = it.productStyle ? `${it.productType} (${it.productStyle})` : it.productType;
        const methodDetail = it.method === "screen_print"
          ? `${methodLabel}, ${it.colorCount} color(s)`
          : it.method === "embroidery"
          ? `${methodLabel}, ${(it.stitchCount / 1000).toFixed(0)}k stitches, ${it.threadColors} thread color(s)`
          : methodLabel;
        return `Item ${i + 1}: ${it.quantity}x ${productDesc} / ${methodDetail} / locations: ${locs} / ${it.speedTier} speed${it.notes ? ` / notes: ${it.notes}` : ""}`;
      });

      const r = await sendLead({
        kind: "quote", name: contact.name, email: contact.email, phone: contact.phone,
        message: [...itemSummaries, contact.notes].filter(Boolean).join("\n"),
        detail: {
          product_type: items[0]?.productType, quantity: items[0]?.quantity, method: items[0]?.method,
          items: items.map((it) => ({ product_type: it.productType, quantity: it.quantity, method: it.method, color_count: it.colorCount, stitch_count: it.stitchCount, locations: it.locations, speed_tier: it.speedTier })),
        },
      });
      setResult(r);
      if (r.ok) setSubmitted(true);
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <StorefrontLayout>
        <div className="max-w-2xl mx-auto px-4 py-24 text-center">
          <CheckCircle className="w-16 h-16 text-green-600 mx-auto mb-6" />
          <h1 className="font-display text-5xl tracking-widest mb-4">Quote Sent!</h1>
          <p className="font-body text-brand-black/60">
            We&apos;ll follow up within 24 hours with a confirmed quote for all your items.
          </p>
        </div>
      </StorefrontLayout>
    );
  }

  return (
    <StorefrontLayout>
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="mb-8">
          <p className="label-red mb-2">No Commitment</p>
          <h1 className="font-display text-5xl md:text-6xl tracking-widest">Get a Quote</h1>
          <p className="font-body text-brand-black/60 mt-3 max-w-xl">
            Add as many products and decoration types as you need. Price updates live. Submit when ready. No account required.
          </p>
        </div>

        <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-6">
          {/* Contact info */}
          <div className="border border-brand-grey-dark p-6">
            <p className="font-subheading text-sm font-semibold uppercase tracking-widest mb-4">Your Info</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="quote-name" className="block label-red mb-1.5">Name *</label>
                <input id="quote-name" required className="w-full h-11 px-3 border border-brand-grey-dark font-body text-sm focus:outline-none focus:border-brand-black"
                  value={contact.name} onChange={(e) => setContact({ ...contact, name: e.target.value })} />
              </div>
              <div>
                <label htmlFor="quote-email" className="block label-red mb-1.5">Email *</label>
                <input id="quote-email" required type="email" className="w-full h-11 px-3 border border-brand-grey-dark font-body text-sm focus:outline-none focus:border-brand-black"
                  value={contact.email} onChange={(e) => setContact({ ...contact, email: e.target.value })} />
              </div>
              <div>
                <label htmlFor="quote-phone" className="block label-red mb-1.5">Phone</label>
                <input id="quote-phone" type="tel" className="w-full h-11 px-3 border border-brand-grey-dark font-body text-sm focus:outline-none focus:border-brand-black"
                  value={contact.phone} onChange={(e) => setContact({ ...contact, phone: e.target.value })} />
              </div>
            </div>
          </div>

          {/* Items */}
          {items.map((item, i) => (
            <ItemForm
              key={item.id}
              item={item}
              index={i}
              onChange={(updated) => updateItem(item.id, updated)}
              onRemove={() => removeItem(item.id)}
              canRemove={items.length > 1}
            />
          ))}

          {/* Add item */}
          <button type="button" onClick={() => setItems((prev) => [...prev, makeItem()])}
            className="flex items-center justify-center gap-2 w-full py-3 border border-dashed border-brand-grey-dark font-subheading text-sm font-semibold uppercase tracking-widest hover:border-brand-red hover:text-brand-red transition-colors">
            <Plus className="w-4 h-4" />
            Add Another Product
          </button>

          {/* General notes */}
          <div>
            <label htmlFor="quote-general-notes" className="block label-red mb-1.5">General Notes (optional)</label>
            <textarea id="quote-general-notes" rows={3}
              className="w-full px-3 py-2.5 border border-brand-grey-dark font-body text-sm focus:outline-none focus:border-brand-black resize-none"
              placeholder="Overall artwork notes, deadline, or anything else..."
              value={contact.notes} onChange={(e) => setContact({ ...contact, notes: e.target.value })} />
          </div>

          {/* Total estimate + submit */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4 border border-brand-grey-dark p-5">
            <div className="flex-1">
              <p className="label-red mb-1">Total Estimate ({items.length} item{items.length > 1 ? "s" : ""})</p>
              <p className="font-display text-3xl tracking-widest text-brand-red">
                {totalEstimate.low > 0
                  ? `${formatPrice(totalEstimate.low)} to ${formatPrice(totalEstimate.high)}`
                  : "-"}
              </p>
              <p className="font-body text-xs text-brand-black/60 mt-0.5">±15% of final quote</p>
            </div>
            <Problems result={result} />
            <button data-bm="primary" type="submit" disabled={submitting} title={submitting ? 'One moment: this is still working.' : undefined}
              className="sm:w-auto w-full px-8 py-4 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red-dark transition-colors disabled:opacity-50">
              {submitting ? "Submitting..." : "Submit Quote Request"}
            </button>
          </div>
        </form>
      </div>
    </StorefrontLayout>
  );
}
