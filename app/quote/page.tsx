"use client";

import { useState, useEffect } from "react";
import { StorefrontLayout } from "@/components/layout/StorefrontLayout";
import { formatCADFromDollars } from "@/lib/utils";
import { calculatePriceRange } from "@/lib/pricing/engine";
import type { PrintMethod, PrintLocation, SpeedTier } from "@/types/database";
import type { DecorationConfig, PrintSize } from "@/lib/pricing/types";
import toast from "react-hot-toast";
import { CheckCircle } from "lucide-react";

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

export default function QuotePage() {
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [estimate, setEstimate] = useState<{ low: number; high: number } | null>(null);

  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    productType: "t-shirt" as string,
    quantity: 50,
    method: "screen_print" as PrintMethod,
    locations: ["front"] as PrintLocation[],
    colorCount: 1,
    stitchCount: 8000,
    printSize: "large" as PrintSize,
    speedTier: "standard" as SpeedTier,
    notes: "",
  });

  // Live price estimate using the pricing engine client-side
  useEffect(() => {
    try {
      const config: DecorationConfig = (() => {
        const base = {
          locations: form.locations,
          printSize: form.printSize,
          quantity: form.quantity,
        };
        if (form.method === "screen_print")
          return { ...base, method: "screen_print" as const, colorCount: form.colorCount };
        if (form.method === "embroidery")
          return { ...base, method: "embroidery" as const, stitchCount: form.stitchCount };
        if (form.method === "dtf") return { ...base, method: "dtf" as const };
        return { ...base, method: "dtg" as const };
      })();

      const range = calculatePriceRange(form.productType as Parameters<typeof calculatePriceRange>[0], config, form.speedTier);
      setEstimate(range);
    } catch {
      setEstimate(null);
    }
  }, [form]);

  const toggleLocation = (loc: PrintLocation) => {
    setForm((prev) => ({
      ...prev,
      locations: prev.locations.includes(loc)
        ? prev.locations.filter((l) => l !== loc)
        : [...prev.locations, loc],
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.locations.length === 0) {
      toast.error("Select at least one print location.");
      return;
    }

    setSubmitting(true);
    try {
      const methodLabel = form.method.replace("_", " ");
      const locationLabels = form.locations.join(", ");
      const inquiry = `${methodLabel} on ${form.productType} (${locationLabels}) — ${form.speedTier} speed`;

      const res = await fetch("https://almash.ca/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          source: "zillions",
          name: form.name,
          email: form.email,
          phone: "+16475753377",
          inquiry,
          form_data: {
            quantity: form.quantity,
            product_type: form.productType,
            design_notes: form.notes,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setSubmitted(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Submission failed");
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      // @ts-expect-error async server component
      <StorefrontLayout>
        <div className="max-w-2xl mx-auto px-4 py-24 text-center">
          <CheckCircle className="w-16 h-16 text-green-600 mx-auto mb-6" />
          <h1 className="font-display text-5xl tracking-widest mb-4">Quote Sent!</h1>
          <p className="font-body text-brand-black/60">
            Check your email for a confirmation with your estimated price range.
            We&apos;ll follow up within 24 hours with a confirmed quote.
          </p>
        </div>
      </StorefrontLayout>
    );
  }

  return (
    // @ts-expect-error async server component
    <StorefrontLayout>
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="mb-8">
          <p className="label-red mb-2">No Commitment</p>
          <h1 className="font-display text-5xl md:text-6xl tracking-widest">Get a Quote</h1>
          <p className="font-body text-brand-black/60 mt-3 max-w-xl">
            Fill in your specs below. Price updates live as you type.
            Submit when you&apos;re ready — no account required.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-10">
          <form onSubmit={handleSubmit} className="lg:col-span-2 flex flex-col gap-5">
            {/* Contact */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block label-red mb-1.5">Name *</label>
                <input required className="w-full h-11 px-3 border border-brand-grey-dark font-body text-sm focus:outline-none focus:border-brand-black"
                  value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </div>
              <div>
                <label className="block label-red mb-1.5">Email *</label>
                <input required type="email" className="w-full h-11 px-3 border border-brand-grey-dark font-body text-sm focus:outline-none focus:border-brand-black"
                  value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              </div>
            </div>

            {/* Product + Qty */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block label-red mb-1.5">Product Type *</label>
                <select className="w-full h-11 px-3 border border-brand-grey-dark font-body text-sm focus:outline-none focus:border-brand-black bg-white"
                  value={form.productType} onChange={(e) => setForm({ ...form, productType: e.target.value })}>
                  {PRODUCT_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>{t.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block label-red mb-1.5">Quantity *</label>
                <input type="number" min={1} required className="w-full h-11 px-3 border border-brand-grey-dark font-body text-sm focus:outline-none focus:border-brand-black"
                  value={form.quantity} onChange={(e) => setForm({ ...form, quantity: parseInt(e.target.value) || 1 })} />
              </div>
            </div>

            {/* Method */}
            <div>
              <label className="block label-red mb-1.5">Print Method *</label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(["screen_print", "embroidery", "dtf", "dtg"] as PrintMethod[]).map((m) => (
                  <button key={m} type="button" onClick={() => setForm({ ...form, method: m })}
                    className={`py-2.5 font-subheading text-xs font-semibold uppercase tracking-wide border transition-colors ${form.method === m ? "bg-brand-black text-white border-brand-black" : "border-brand-grey-dark hover:border-brand-red"}`}>
                    {m.replace("_", " ")}
                  </button>
                ))}
              </div>
            </div>

            {/* Locations */}
            <div>
              <label className="block label-red mb-1.5">Print Locations *</label>
              <div className="flex flex-wrap gap-2">
                {LOCATIONS.map((l) => (
                  <button key={l.value} type="button" onClick={() => toggleLocation(l.value)}
                    className={`px-3 py-1.5 font-subheading text-xs font-semibold uppercase tracking-wide border transition-colors ${form.locations.includes(l.value) ? "bg-brand-red text-white border-brand-red" : "border-brand-grey-dark hover:border-brand-red"}`}>
                    {l.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Color count / stitch count */}
            {form.method === "screen_print" && (
              <div>
                <label className="block label-red mb-1.5">Ink Colors: {form.colorCount}</label>
                <div className="flex gap-1.5">
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <button key={n} type="button" onClick={() => setForm({ ...form, colorCount: n })}
                      className={`w-9 h-9 font-subheading text-sm font-semibold border transition-colors ${form.colorCount === n ? "bg-brand-black text-white border-brand-black" : "border-brand-grey-dark hover:border-brand-red"}`}>
                      {n}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {form.method === "embroidery" && (
              <div>
                <label className="block label-red mb-1.5">Stitch Count</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {[5000, 6000, 7000, 8000, 9000, 10000].map((s) => (
                    <button key={s} type="button" onClick={() => setForm({ ...form, stitchCount: s })}
                      className={`py-2 font-subheading text-xs font-semibold border transition-colors ${form.stitchCount === s ? "bg-brand-black text-white border-brand-black" : "border-brand-grey-dark hover:border-brand-red"}`}>
                      {(s / 1000).toFixed(0)}k
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Speed */}
            <div>
              <label className="block label-red mb-1.5">Production Speed</label>
              <div className="grid grid-cols-3 gap-2">
                {(["economy", "standard", "rush"] as SpeedTier[]).map((s) => (
                  <button key={s} type="button" onClick={() => setForm({ ...form, speedTier: s })}
                    className={`py-2.5 font-subheading text-xs font-semibold uppercase tracking-wide border transition-colors ${form.speedTier === s ? "bg-brand-black text-white border-brand-black" : "border-brand-grey-dark hover:border-brand-red"}`}>
                    {s}
                  </button>
                ))}
              </div>
            </div>

            {/* Notes */}
            <div>
              <label className="block label-red mb-1.5">Notes (optional)</label>
              <textarea rows={3} className="w-full px-3 py-2.5 border border-brand-grey-dark font-body text-sm focus:outline-none focus:border-brand-black resize-none"
                placeholder="Pantone colors, special requirements, artwork details..."
                value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </div>

            <button type="submit" disabled={submitting}
              className="w-full py-4 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red-dark transition-colors disabled:opacity-50">
              {submitting ? "Submitting..." : "Submit Quote Request"}
            </button>
          </form>

          {/* Live estimate panel */}
          <div>
            <div className="border border-brand-grey-dark p-6 bg-brand-grey sticky top-24">
              <p className="label-red mb-2">Live Estimate</p>
              <p className="font-body text-xs text-brand-black/40 mb-4">Updates as you fill in specs</p>
              {estimate ? (
                <>
                  <div className="text-center my-6">
                    <p className="font-display text-4xl tracking-widest text-brand-red">
                      {formatCADFromDollars(estimate.low)}
                    </p>
                    <p className="font-subheading text-sm text-brand-black/40 my-1">to</p>
                    <p className="font-display text-4xl tracking-widest text-brand-red">
                      {formatCADFromDollars(estimate.high)}
                    </p>
                    <p className="font-body text-xs text-brand-black/30 mt-2">±15% of final quote</p>
                  </div>
                  <div className="text-sm font-body text-brand-black/60 space-y-1.5">
                    <div className="flex justify-between">
                      <span>Quantity</span>
                      <span className="font-semibold text-brand-black">{form.quantity}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Method</span>
                      <span className="font-semibold text-brand-black capitalize">
                        {form.method.replace("_", " ")}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Locations</span>
                      <span className="font-semibold text-brand-black">{form.locations.length}</span>
                    </div>
                  </div>
                </>
              ) : (
                <p className="font-body text-sm text-brand-black/40 text-center py-6">
                  Fill in specs to see an estimate
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </StorefrontLayout>
  );
}
