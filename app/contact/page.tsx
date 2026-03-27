"use client";

import { useState } from "react";
import { StorefrontLayout } from "@/components/layout/StorefrontLayout";
import { useTenant } from "@/components/providers/TenantProvider";
import { CheckCircle, Mail, Phone } from "lucide-react";
import toast from "react-hot-toast";

export default function ContactPage() {
  const { tenant } = useTenant();
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", phone: "", message: "" });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error ?? "Failed to send message");
      }
      setSubmitted(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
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
            Questions about an order, custom work, or anything else — send us a message and we&apos;ll follow up shortly.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-10">
          {/* Contact info */}
          <div className="flex flex-col gap-5">
            <div>
              <p className="font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/40 mb-2">Email</p>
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
                <p className="font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/40 mb-2">Phone</p>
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
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block label-red mb-1.5">Name *</label>
                  <input
                    required
                    type="text"
                    className="w-full h-11 px-3 border border-brand-grey-dark font-body text-sm focus:outline-none focus:border-brand-black"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block label-red mb-1.5">Email *</label>
                  <input
                    required
                    type="email"
                    className="w-full h-11 px-3 border border-brand-grey-dark font-body text-sm focus:outline-none focus:border-brand-black"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                  />
                </div>
              </div>
              <div>
                <label className="block label-red mb-1.5">Phone</label>
                <input
                  type="tel"
                  className="w-full h-11 px-3 border border-brand-grey-dark font-body text-sm focus:outline-none focus:border-brand-black"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
              </div>
              <div>
                <label className="block label-red mb-1.5">Message *</label>
                <textarea
                  required
                  rows={5}
                  className="w-full px-3 py-2.5 border border-brand-grey-dark font-body text-sm focus:outline-none focus:border-brand-black resize-none"
                  placeholder="Tell us what you need..."
                  value={form.message}
                  onChange={(e) => setForm({ ...form, message: e.target.value })}
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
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
