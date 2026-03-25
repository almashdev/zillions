"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function AdminLoginForm() {
  const router = useRouter();
  const [form, setForm] = useState({ email: "", password: "" });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithPassword({
      email: form.email,
      password: form.password,
    });
    if (error) {
      setError("Invalid email or password.");
      setLoading(false);
      return;
    }
    router.refresh();
  };

  return (
    <div className="min-h-screen bg-brand-black flex items-center justify-center px-4">
      <div className="w-full max-w-sm bg-white p-8">
        <div className="mb-6">
          <span className="font-display text-2xl tracking-widest text-brand-red">ZILLIONS</span>
          <span className="ml-2 font-subheading text-sm text-brand-black/40 uppercase tracking-widest">Admin</span>
        </div>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div>
            <label className="block font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/40 mb-1.5">Email</label>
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
            <label className="block font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/40 mb-1.5">Password</label>
            <input
              required
              type="password"
              autoComplete="current-password"
              className="w-full h-11 px-3 border border-brand-grey-dark font-body text-sm focus:outline-none focus:border-brand-black"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
            />
          </div>
          {error && <p className="font-body text-sm text-red-600">{error}</p>}
          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red-dark transition-colors disabled:opacity-50"
          >
            {loading ? "Signing in..." : "Sign In"}
          </button>
        </form>
      </div>
    </div>
  );
}
