"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { createClient } from "@/lib/supabase/client";
import toast from "react-hot-toast";

export default function DecoratorSignupPage() {
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submittedEmail, setSubmittedEmail] = useState("");
  const [form, setForm] = useState({
    businessName: "",
    email: "",
    password: "",
    confirmPassword: "",
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.password !== form.confirmPassword) {
      toast.error("Passwords do not match");
      return;
    }
    if (form.password.length < 8) {
      toast.error("Password must be at least 8 characters");
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();

      // Create auth user
      const { data: authData, error: authError } = await supabase.auth.signUp({
        email: form.email,
        password: form.password,
        options: {
          data: { business_name: form.businessName, source: "zillions" },
          emailRedirectTo: "https://zillions.ca/auth/callback",
        },
      });

      if (authError) throw authError;
      if (!authData.user) throw new Error("Sign up failed: no user returned");

      // Create tenant row via API (needs service role)
      const slug = form.businessName
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "-")
        .replace(/-+/g, "-")
        .replace(/^-|-$/g, "");

      const res = await fetch("/api/decorator/create-tenant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessName: form.businessName,
          email: form.email,
          slug,
          userId: authData.user.id,
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error ?? "Failed to create storefront");
      }

      setSubmittedEmail(form.email);
      setSubmitted(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg.toLowerCase().includes("rate limit") || msg.toLowerCase().includes("email_send_rate") || msg.toLowerCase().includes("over_email_send_rate") || msg.toLowerCase().includes("security purposes") || msg.toLowerCase().includes("only request this")) {
        toast.error("A confirmation email was already sent. Check your inbox (and spam folder).");
      } else if (msg.toLowerCase().includes("already registered") || msg.toLowerCase().includes("user already")) {
        toast.error("This email already has an account. Head to the sign-in page.");
      } else if (msg.toLowerCase().includes("invalid email")) {
        toast.error("Please enter a valid email address.");
      } else if (msg.toLowerCase().includes("password")) {
        toast.error("Password must be at least 8 characters.");
      } else {
        toast.error("Something went wrong creating your account. Please try again.");
      }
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
              <Image
                src="/zillions-logo-white.png"
                alt="Zillions"
                width={200}
                height={54}
                className="h-12 w-auto mx-auto"
              />
            </Link>
            <p className="font-subheading text-sm text-white/50 uppercase tracking-widest mt-3">
              Decorator Portal
            </p>
          </div>
          <div className="bg-white p-8 text-center">
            <div className="text-4xl mb-4">✉️</div>
            <h1 className="font-display text-2xl tracking-widest mb-3">Check your inbox</h1>
            <p className="font-body text-sm text-brand-black/60 mb-2">
              We sent a confirmation link to:
            </p>
            <p className="font-subheading text-sm font-semibold text-brand-black mb-6 break-all">
              {submittedEmail}
            </p>
            <p className="font-body text-sm text-brand-black/50 mb-8">
              Click the link to confirm your email and activate your storefront. Check your spam folder if you don&apos;t see it within a minute. The email comes from <span className="text-brand-black/70">Almash</span>.
            </p>
            <Link
              href="/decorator/login"
              className="inline-block w-full py-4 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red-dark transition-colors text-center"
            >
              Go to Sign In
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
            <Image
              src="/zillions-logo-white.png"
              alt="Zillions"
              width={200}
              height={54}
              className="h-12 w-auto mx-auto"
            />
          </Link>
          <p className="font-subheading text-sm text-white/50 uppercase tracking-widest mt-3">
            Decorator Portal
          </p>
        </div>

        <div className="bg-white p-8">
          <h1 className="font-display text-3xl tracking-widest mb-6">Create Your Storefront</h1>

          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            {[
              { label: "Business Name *", field: "businessName", type: "text" },
              { label: "Email *", field: "email", type: "email" },
              { label: "Password *", field: "password", type: "password" },
              { label: "Confirm Password *", field: "confirmPassword", type: "password" },
            ].map((f) => (
              <div key={f.field}>
                <label className="block font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/40 mb-1.5">
                  {f.label}
                </label>
                <input
                  required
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
              {loading ? "Creating..." : "Create Storefront"}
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
