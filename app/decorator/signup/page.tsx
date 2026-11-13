"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import toast from "react-hot-toast";

export default function DecoratorSignupPage() {
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [form, setForm] = useState({
    businessName: "",
    email: "",
    phone: "",
    location: "",
    equipment: "",
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch("/api/decorator-applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessName: form.businessName,
          email: form.email,
          phone: form.phone || undefined,
          equipment: form.equipment,
          location: form.location,
        }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error ?? "Failed to submit application");
      }
      setSubmitted(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      toast.error(msg || "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  if (submitted) {
    return (
      <div className="min-h-screen bg-brand-black flex items-center justify-center px-4 py-16">
        <div className="w-full max-w-md">
          <div className="text-center mb-10">
            <Link href="/" className="inline-block">
              <Image src="/zillions-logo-white.png" alt="Zillions" width={200} height={54} className="h-12 w-auto mx-auto" />
            </Link>
            <p className="font-subheading text-sm text-white/50 uppercase tracking-widest mt-3">Decorator Portal</p>
          </div>
          <div className="bg-white p-8 text-center">
            <div className="text-4xl mb-4">✅</div>
            <h1 className="font-display text-2xl tracking-widest mb-3">Application Received</h1>
            <p className="font-body text-sm text-brand-black/60 mb-6">
              We&apos;ll review your application and email you at <span className="font-semibold text-brand-black">{form.email}</span> within 1–2 business days with next steps.
            </p>
            <Link
              href="/"
              className="inline-block w-full py-4 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red-dark transition-colors text-center"
            >
              Back to Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-brand-black flex items-center justify-center px-4 py-16">
      <div className="w-full max-w-md">
        <div className="text-center mb-10">
          <Link href="/" className="inline-block">
            <Image src="/zillions-logo-white.png" alt="Zillions" width={200} height={54} className="h-12 w-auto mx-auto" />
          </Link>
          <p className="font-subheading text-sm text-white/50 uppercase tracking-widest mt-3">Decorator Portal</p>
        </div>

        <div className="bg-white p-8">
          <h1 className="font-display text-3xl tracking-widest mb-2">Apply for a Storefront</h1>
          <p className="font-body text-sm text-brand-black/40 mb-6">
            Tell us about your print shop. We&apos;ll review and set up your account within 1–2 business days.
          </p>

          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            {[
              { label: "Business Name *", field: "businessName", type: "text", required: true },
              { label: "Email *", field: "email", type: "email", required: true },
              { label: "Phone", field: "phone", type: "tel", required: false },
              { label: "City / Location *", field: "location", type: "text", required: true },
              { label: "Equipment & Capabilities *", field: "equipment", type: "text", required: true },
            ].map((f) => (
              <div key={f.field}>
                <label className="block font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/40 mb-1.5">
                  {f.label}
                </label>
                <input
                  required={f.required}
                  type={f.type}
                  className="w-full h-11 px-3 border border-brand-grey-dark font-body text-sm focus:outline-none focus:border-brand-black"
                  value={form[f.field as keyof typeof form]}
                  onChange={(e) => setForm({ ...form, [f.field]: e.target.value })}
                />
              </div>
            ))}

            <button
              type="submit"
              disabled={loading}
              className="mt-2 w-full py-4 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red-dark transition-colors disabled:opacity-50"
            >
              {loading ? "Submitting..." : "Submit Application"}
            </button>
          </form>

          <p className="mt-6 text-center font-body text-sm text-brand-black/40">
            Already have an account?{" "}
            <Link href="/decorator/login" className="text-brand-red hover:underline">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
