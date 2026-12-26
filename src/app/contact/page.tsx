"use client";

import { AppleRelayNote } from "@almash/kit/forms/relay-note"
import { useKept } from "@almash/kit/forms/keep"
import { useKnownContact, withKnown } from "@/features/forms/known";
import { CaptureForm } from "@almash/kit/leads/capture";
import { useState } from "react";
import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { sendLead, Problems, type LeadResult } from "@/features/forms/lead";
import { useTenant } from "@/features/providers/TenantProvider";
import { CheckCircle, Mail, Phone } from "lucide-react";

export default function ContactPage() {
  const tenant = useTenant();
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [result, setResult] = useState<LeadResult | null>(null);
  const [form, setForm, forget] = useKept("contact", { name: "", email: "", phone: "", message: "" });
  useKnownContact((k) => setForm((f) => withKnown(f, k)));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const r = await sendLead({ kind: "contact", ...form });
    setResult(r);
    if (r.ok) { forget(); setSubmitted(true); }
    setSubmitting(false);
  };

  if (submitted) {
    return (
      <StorefrontLayout>
        <div className="max-w-lg mx-auto px-4 py-24 text-center">
          <CheckCircle className="w-14 h-14 text-green-600 mx-auto mb-6" />
          <h1 className="font-display text-4xl tracking-widest mb-4">Message Sent</h1>
          <p className="font-body text-brand-black/60">
            Thanks for reaching out. We&apos;ll get back to you as soon as possible.
          </p>
        </div>
      </StorefrontLayout>
    );
  }

  return (
    <StorefrontLayout>
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="mb-8">
          <p className="label-red mb-2">Get in Touch</p>
          <h1 className="font-display text-5xl md:text-6xl tracking-widest">Contact Us</h1>
          <p className="font-body text-brand-black/60 mt-3 max-w-xl">
            Questions about an order, custom work, or anything else, send us a message and we&apos;ll follow up shortly.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-10">
          {/* Contact info */}
          <div className="flex flex-col gap-5">
            <div>
              <p className="font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/60 mb-2">Email</p>
              <a
                href={`mailto:${tenant.contact_email}`}
                className="flex items-center gap-2 font-body text-sm text-brand-black hover:text-brand-red transition-colors"
              >
                <Mail className="w-4 h-4 flex-shrink-0" />
                {tenant.contact_email}
              </a>
            </div>
            {tenant.contact_phone && (
              <div>
                <p className="font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/60 mb-2">Phone</p>
                <a
                  href={`tel:${tenant.contact_phone}`}
                  className="flex items-center gap-2 font-body text-sm text-brand-black hover:text-brand-red transition-colors"
                >
                  <Phone className="w-4 h-4 flex-shrink-0" />
                  {tenant.contact_phone}
                </a>
              </div>
            )}
          </div>

          {/* Form */}
          <div className="md:col-span-2">
            <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
              <CaptureForm form="contact" />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="contact-name" className="block label-red mb-1.5">Name *</label>
                  <input id="contact-name" name="name" autoComplete="name"
                    required
                    type="text"
                    className="w-full h-11 px-3 border border-brand-grey-dark font-body text-sm focus:outline-none focus:border-brand-black"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                  />
                </div>
                <div>
                  <label htmlFor="contact-email" className="block label-red mb-1.5">Email *</label>
                  <input id="contact-email" name="email" autoComplete="email"
                    required
                    type="email"
                    className="w-full h-11 px-3 border border-brand-grey-dark font-body text-sm focus:outline-none focus:border-brand-black"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                  /><AppleRelayNote inputId="contact-email" className="text-sm" />
                </div>
              </div>
              <div>
                <label htmlFor="contact-phone" className="block label-red mb-1.5">Phone</label>
                <input id="contact-phone" name="phone" autoComplete="tel"
                  type="tel"
                  className="w-full h-11 px-3 border border-brand-grey-dark font-body text-sm focus:outline-none focus:border-brand-black"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
              </div>
              <div>
                <label htmlFor="contact-message" className="block label-red mb-1.5">Message *</label>
                <textarea id="contact-message"
                  required
                  rows={5}
                  className="w-full px-3 py-2.5 border border-brand-grey-dark font-body text-sm focus:outline-none focus:border-brand-black resize-none"
                  placeholder="Tell us what you need..."
                  value={form.message}
                  onChange={(e) => setForm({ ...form, message: e.target.value })}
                />
              </div>
              <Problems result={result} />
              <button data-bm="primary"
                type="submit"
                disabled={submitting} title={submitting ? 'One moment: this is still working.' : undefined}
                className="w-full sm:w-auto px-8 py-4 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red-dark transition-colors disabled:opacity-50"
              >
                {submitting ? "Sending..." : "Send Message"}
              </button>
            </form>
          </div>
        </div>
      </div>
    </StorefrontLayout>
  );
}
