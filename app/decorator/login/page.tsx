"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import toast from "react-hot-toast";

const ADMIN_EMAIL = "info@zillions.ca";

export default function LoginPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({ email: "", password: "" });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: form.email,
        password: form.password,
      });
      if (error) throw error;

      const user = data.user;

      // Admin routes to admin dashboard
      if (user?.email === ADMIN_EMAIL) {
        router.push("/admin");
        return;
      }

      // Check if user is a decorator (owns a tenant)
      const { data: tenant } = await supabase
        .from("tenants")
        .select("id")
        .eq("owner_user_id", user!.id)
        .maybeSingle();

      if (tenant) {
        router.push("/decorator/dashboard");
        return;
      }

      // Signed in but no print shop account — don't silently dump them in customer portal
      await supabase.auth.signOut();
      toast.error("No print shop account found for this email. Looking to track an order? Sign in at the customer portal instead.");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg.toLowerCase().includes("invalid login") || msg.toLowerCase().includes("invalid credentials")) {
        toast.error("Wrong email or password. Please try again.");
      } else if (msg.toLowerCase().includes("email not confirmed")) {
        toast.error("Please confirm your email first. Check your inbox for a confirmation link from Almash.");
      } else {
        toast.error("Sign in failed. Please try again.");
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
              src="/zillions-logo-white.png"
              alt="Zillions"
              width={200}
              height={54}
              className="h-12 w-auto mx-auto"
            />
          </Link>
        </div>

        <div className="bg-white p-8">
          <h1 className="font-display text-3xl tracking-widest mb-2">Sign In</h1>
          <p className="font-body text-sm text-brand-black/40 mb-6">
            Decorator and admin accounts only.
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
                autoComplete="current-password"
                className="w-full h-11 px-3 border border-brand-grey-dark font-body text-sm focus:outline-none focus:border-brand-black"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="mt-2 w-full py-4 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red-dark transition-colors disabled:opacity-50"
            >
              {loading ? "Signing in..." : "Sign In"}
            </button>
          </form>

          <div className="mt-6 text-center font-body text-sm text-brand-black/40 space-y-2">
            <p>
              Print shop?{" "}
              <Link href="/decorator/signup" className="text-brand-red hover:underline">
                Create a storefront
              </Link>
            </p>
            <p>
              New customer?{" "}
              <Link href="/account/signup" className="text-brand-red hover:underline">
                Create an account
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
