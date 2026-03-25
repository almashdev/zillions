"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import toast from "react-hot-toast";

export default function AccountSignupPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({ email: "", password: "", confirmPassword: "" });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (form.password !== form.confirmPassword) {
      toast.error("Passwords do not match.");
      return;
    }

    if (form.password.length < 8) {
      toast.error("Password must be at least 8 characters.");
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signUp({
        email: form.email,
        password: form.password,
        options: {
          emailRedirectTo: "https://almash.ca/confirm",
        },
      });
      if (error) throw error;

      toast.success("Account created. Welcome!");
      router.push("/account/orders");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg.toLowerCase().includes("already registered") || msg.toLowerCase().includes("user already")) {
        toast.error("This email already has an account. Head to the sign-in page.");
      } else if (msg.toLowerCase().includes("rate limit") || msg.toLowerCase().includes("email_send_rate")) {
        toast.error("Too many attempts. Please wait a few minutes and try again.");
      } else {
        toast.error("Something went wrong. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-brand-black flex items-center justify-center px-4 py-16">
      <div className="w-full max-w-md">
        <div className="text-center mb-10">
          <Link href="/" className="inline-block">
            <Image
              src="/zillions logo white.png"
              alt="Zillions"
              width={200}
              height={54}
              className="h-12 w-auto mx-auto"
            />
          </Link>
        </div>

        <div className="bg-white p-8">
          <h1 className="font-display text-3xl tracking-widest mb-2">Create Account</h1>
          <p className="font-body text-sm text-brand-black/40 mb-6">
            Track your orders and manage your account.
          </p>

          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div>
              <label className="block font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/40 mb-1.5">
                Email
              </label>
              <input
                required
                type="email"
                autoComplete="email"
                className="w-full h-11 px-3 border border-brand-grey-dark font-body text-sm focus:outline-none focus:border-brand-black"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </div>
            <div>
              <label className="block font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/40 mb-1.5">
                Password
              </label>
              <input
                required
                type="password"
                autoComplete="new-password"
                className="w-full h-11 px-3 border border-brand-grey-dark font-body text-sm focus:outline-none focus:border-brand-black"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
              />
            </div>
            <div>
              <label className="block font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/40 mb-1.5">
                Confirm Password
              </label>
              <input
                required
                type="password"
                autoComplete="new-password"
                className="w-full h-11 px-3 border border-brand-grey-dark font-body text-sm focus:outline-none focus:border-brand-black"
                value={form.confirmPassword}
                onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="mt-2 w-full py-4 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red-dark transition-colors disabled:opacity-50"
            >
              {loading ? "Creating account..." : "Create Account"}
            </button>
          </form>

          <p className="mt-6 text-center font-body text-sm text-brand-black/40">
            Already have an account?{" "}
            <Link href="/account/login" className="text-brand-red hover:underline">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
