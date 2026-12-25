"use client";

import { useKept } from "@almash/kit/forms/keep"
import { AppleRelayNote } from "@almash/kit/forms/relay-note"
import { CaptureForm } from "@almash/kit/leads/capture";
import { useState } from "react";
import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { pill } from "@almash/kit/ui/pill";
import { sendLead, Problems, type LeadResult } from "@/features/forms/lead";
import { CheckCircle, Check } from "lucide-react";
import type { PrintMethod } from "@/types/database";
import { JOB_FEATURES, STORE_FEATURES } from "@/lib/shop-network";

const DECORATION_TYPES: { value: PrintMethod; label: string }[] = [
  { value: "screen_print", label: "Screen Printing" },
  { value: "embroidery", label: "Embroidery" },
  { value: "dtf", label: "DTF" },
  { value: "dtg", label: "DTG" },
];

export default function ForPrintShopsPage() {
  const [submitted, setSubmitted] = useState(false);
  const [result, setResult] = useState<LeadResult | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [selectedTypes, setSelectedTypes, forgetTypes] = useKept<PrintMethod[]>("print-shop-types", []);
  const [form, setForm, forget] = useKept("print-shop", {
    businessName: "",
    email: "",
    phone: "",
    equipment: "",
    location: "",
    monthlyCapacity: "",
  });

  const toggleType = (type: PrintMethod) => {
    setSelectedTypes((prev) =>
      prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedTypes.length === 0) {
      pill.error("Please select at least one decoration type.");
      return;
    }

    setSubmitting(true);
    const r = await sendLead({
      kind: "supplier", name: form.businessName, email: form.email, phone: form.phone,
      detail: { business_name: form.businessName, location: form.location, equipment: form.equipment, decoration_types: selectedTypes, monthly_capacity: Number(form.monthlyCapacity) || undefined,
        ref: new URLSearchParams(window.location.search).get("ref")?.toLowerCase() || undefined },
    });
    setResult(r);
    if (r.ok) { forget(); forgetTypes(); setSubmitted(true); }
    setSubmitting(false);
  };

  if (submitted) {
    return (
      <StorefrontLayout>
        <div className="max-w-2xl mx-auto px-4 py-24 text-center">
          <CheckCircle className="w-16 h-16 text-green-600 mx-auto mb-6" />
          <h1 className="font-display text-5xl tracking-widest mb-4">Application Sent!</h1>
          <p className="font-body text-brand-black/60">
            Check your email for a confirmation. A person on our team reads every application and replies within one business day.
          </p>
        </div>
      </StorefrontLayout>
    );
  }

  return (
    <StorefrontLayout>
      {/* Hero */}
      <section className="bg-brand-black text-white py-24 px-4 text-center relative overflow-hidden min-h-[420px] flex flex-col justify-center">
        <div className="absolute top-0 left-0 w-full h-1 bg-brand-red z-10" />
        <div className="absolute inset-0 bg-gradient-to-b from-brand-black/60 via-transparent to-brand-black/80 z-10" />
        <div className="relative z-20">
          <p className="label-red !text-brand-red-on-dark mb-4">Attention Print Shops</p>
          <h1 className="font-display text-6xl md:text-8xl tracking-widest mb-6">
            Run Your Shop
            <br />
            On Our Platform
          </h1>
          <p className="font-body text-white/60 max-w-xl mx-auto leading-relaxed">
            Join the Zillions network for paid jobs with the blanks delivered,
            and a storefront of your own at your own prices.
          </p>
        </div>
      </section>

      {/* Tiers */}
      <section className="py-20 px-4 max-w-5xl mx-auto">
        <div className="text-center mb-12">
          <p className="label-red mb-3">Two ways to earn</p>
          <h2 className="font-display text-5xl tracking-widest">Jobs and your own store</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Free */}
          <div className="border border-brand-grey-dark p-8">
            <div className="mb-6">
              <h3 className="font-display text-5xl tracking-widest">Jobs</h3>
              <p className="font-body text-brand-black/60 text-sm mt-1">Free to join</p>
            </div>
            <ul className="space-y-3">
              {JOB_FEATURES.map((f) => (
                <li key={f} className="flex items-start gap-2.5 font-body text-sm">
                  <Check className="w-4 h-4 text-green-600 flex-shrink-0 mt-0.5" />
                  {f}
                </li>
              ))}
            </ul>
          </div>

          {/* Paid */}
          <div className="border-2 border-brand-red p-8 relative">
            <div data-app="skip" className="absolute -top-3 left-6 bg-brand-red px-3 py-0.5">
              <span className="font-subheading text-xs font-semibold uppercase tracking-widest text-white">
                Included
              </span>
            </div>
            <div className="mb-6">
              <h3 className="font-display text-5xl tracking-widest">Your store</h3>
              <p className="font-body text-brand-black/60 text-sm mt-1">No monthly fee</p>
            </div>
            <ul className="space-y-3">
              {STORE_FEATURES.map((f) => (
                <li key={f} className="flex items-start gap-2.5 font-body text-sm">
                  <Check className="w-4 h-4 flex-shrink-0 mt-0.5 text-brand-red" />
                  <span>{f}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Application form */}
      <section className="py-20 px-4 bg-brand-grey">
        <div className="max-w-2xl mx-auto">
          <div className="text-center mb-10">
            <p className="label-red mb-3">Apply Now</p>
            <h2 className="font-display text-5xl tracking-widest">Get Onboarded</h2>
            <p className="font-body text-brand-black/60 mt-3">
              Free to start. Takes 2 minutes to apply.
            </p>
          </div>

          <form data-app-tool="shop-form" noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
            <CaptureForm form="print_shop" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="shop-business-name" className="block label-red mb-1.5">Business Name *</label>
                <input id="shop-business-name" name="name" autoComplete="organization" required className="w-full h-11 px-3 border border-brand-grey-dark bg-white font-body text-sm focus:outline-none focus:border-brand-black"
                  value={form.businessName} onChange={(e) => setForm({ ...form, businessName: e.target.value })} />
              </div>
              <div>
                <label htmlFor="shop-email" className="block label-red mb-1.5">Email *</label>
                <input id="shop-email" name="email" autoComplete="email" required type="email" className="w-full h-11 px-3 border border-brand-grey-dark bg-white font-body text-sm focus:outline-none focus:border-brand-black"
                  value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /><AppleRelayNote inputId="shop-email" className="font-body text-xs text-brand-grey-dark" />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="shop-phone" className="block label-red mb-1.5">Phone</label>
                <input id="shop-phone" name="phone" type="tel" autoComplete="tel" className="w-full h-11 px-3 border border-brand-grey-dark bg-white font-body text-sm focus:outline-none focus:border-brand-black"
                  value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              </div>
              <div>
                <label htmlFor="shop-location" className="block label-red mb-1.5">Location *</label>
                <input id="shop-location" required placeholder="City, Province" className="w-full h-11 px-3 border border-brand-grey-dark bg-white font-body text-sm focus:outline-none focus:border-brand-black"
                  value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
              </div>
            </div>

            <div>
              <p className="block label-red mb-1.5">Decoration Types *</p>
              <div className="flex flex-wrap gap-2">
                {DECORATION_TYPES.map((t) => (
                  <button data-bm="sm" key={t.value} type="button" aria-pressed={selectedTypes.includes(t.value)} onClick={() => toggleType(t.value)}
                    className={`min-h-11 px-4 py-2 font-subheading text-xs font-semibold uppercase tracking-wide border transition-colors ${selectedTypes.includes(t.value) ? "bg-brand-red text-white border-brand-red" : "bg-white border-brand-grey-dark hover:border-brand-red"}`}>
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="shop-equipment-setup" className="block label-red mb-1.5">Equipment / Setup *</label>
              <textarea id="shop-equipment-setup" required rows={2} placeholder="e.g. 4-colour manual press, commercial embroidery machine (6 heads), DTF printer..."
                className="w-full px-3 py-2.5 border border-brand-grey-dark bg-white font-body text-sm focus:outline-none focus:border-brand-black resize-none"
                value={form.equipment} onChange={(e) => setForm({ ...form, equipment: e.target.value })} />
            </div>

            <div>
              <label htmlFor="shop-monthly-capacity" className="block label-red mb-1.5">Monthly Capacity (units)</label>
              <input id="shop-monthly-capacity" type="number" min={0} placeholder="e.g. 5000"
                className="w-full h-11 px-3 border border-brand-grey-dark bg-white font-body text-sm focus:outline-none focus:border-brand-black"
                value={form.monthlyCapacity} onChange={(e) => setForm({ ...form, monthlyCapacity: e.target.value })} />
            </div>

            <Problems result={result} />
            <button data-bm="primary" type="submit" disabled={submitting} title={submitting ? 'One moment: this is still working.' : undefined}
              className="mt-2 w-full py-4 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red-dark transition-colors disabled:opacity-50">
              {submitting ? "Submitting..." : "Submit Application"}
            </button>
          </form>
        </div>
      </section>
    </StorefrontLayout>
  );
}
