"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import toast from "react-hot-toast";

export default function AccountLoginPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({ email: "", password: "" });
  const [forgotMode, setForgotMode] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotSent, setForgotSent] = useState(false);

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

      // Route decorators to their dashboard automatically
      const { data: tenant } = await supabase
        .from("tenants")
        .select("id")
        .eq("owner_user_id", data.user.id)
        .maybeSingle();

      if (tenant) {
        router.push("/decorator/dashboard");
        return;
      }

      router.push("/account/orders");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg.toLowerCase().includes("invalid login") || msg.toLowerCase().includes("invalid credentials")) {
        toast.error("Wrong email or password. Please try again.");
      } else if (msg.toLowerCase().includes("email not confirmed")) {
        toast.error("Please confirm your email before signing in. Check your inbox for a confirmation link.");
      } else {
        toast.error("Sign in failed. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.resetPasswordForEmail(forgotEmail, {
        redirectTo: "https://zillions.ca/auth/callback?next=/account/reset-password",
      });
      if (error) throw error;
      setForgotSent(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg.toLowerCase().includes("rate limit") || msg.toLowerCase().includes("security purposes")) {
        toast.error("A reset email was already sent. Check your inbox.");
      } else {
        toast.error("Failed to send reset email. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  };

  if (forgotMode) {
    return (
      <div className="min-h-screen bg-brand-black flex items-center justify-center px-4 py-16">
        <div className="w-full max-w-md">
          <div className="text-center mb-10">
            <Link href="/" className="inline-block">
              <Image src="/zillions-logo-white.png" alt="Zillions" width={200} height={54} className="h-12 w-auto mx-auto" />
            </Link>
          </div>
          <div className="bg-white p-8">
            {forgotSent ? (
              <div className="text-center">
                <div className="text-4xl mb-4">✉️</div>
                <h1 className="font-display text-2xl tracking-widest mb-3">Check your inbox</h1>
                <p className="font-body text-sm text-brand-black/50 mb-8">
                  We sent a password reset link to <span className="font-semibold text-brand-black">{forgotEmail}</span>. Check your spam folder if you don&apos;t see it.
                </p>
                <button
                  onClick={() => { setForgotMode(false); setForgotSent(false); }}
                  className="w-full py-4 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red-dark transition-colors"
                >
                  Back to Sign In
                </button>
              </div>
            ) : (
              <>
                <h1 className="font-display text-3xl tracking-widest mb-2">Reset Password</h1>
                <p className="font-body text-sm text-brand-black/40 mb-6">
                  Enter your email and we&apos;ll send you a reset link.
                </p>
                <form onSubmit={handleForgotPassword} className="flex flex-col gap-4">
                  <div>
                    <label className="block font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/40 mb-1.5">
                      Email
                    </label>
                    <input
                      required
                      type="email"
                      autoComplete="email"
                      className="w-full h-11 px-3 border border-brand-grey-dark font-body text-sm focus:outline-none focus:border-brand-black"
                      value={forgotEmail}
                      onChange={(e) => setForgotEmail(e.target.value)}
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="mt-2 w-full py-4 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red-dark transition-colors disabled:opacity-50"
                  >
                    {loading ? "Sending..." : "Send Reset Link"}
                  </button>
                </form>
                <p className="mt-4 text-center font-body text-sm text-brand-black/40">
                  <button onClick={() => setForgotMode(false)} className="text-brand-red hover:underline">
                    Back to Sign In
                  </button>
                </p>
              </>
            )}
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
        </div>

        <div className="bg-white p-8">
          <h1 className="font-display text-3xl tracking-widest mb-2">Sign In</h1>
          <p className="font-body text-sm text-brand-black/40 mb-6">
            Access your orders and account details.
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

          <p className="mt-4 text-center font-body text-sm text-brand-black/40">
            <button onClick={() => { setForgotMode(true); setForgotEmail(form.email); }} className="text-brand-red hover:underline">
              Forgot password?
            </button>
          </p>

          <p className="mt-4 text-center font-body text-sm text-brand-black/40">
            No account?{" "}
            <Link href="/account/signup" className="text-brand-red hover:underline">
              Sign up
            </Link>
          </p>

          <div className="mt-6 pt-5 border-t border-brand-grey-dark text-center">
            <p className="font-body text-xs text-brand-black/30 mb-2 uppercase tracking-widest">
              Print Shop or Decorator?
            </p>
            <Link
              href="/decorator/login"
              className="inline-block w-full py-2.5 border border-brand-grey-dark font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/50 hover:border-brand-red hover:text-brand-red transition-colors"
            >
              Access Decorator Portal
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
