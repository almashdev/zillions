"use client";

import { useState } from "react";
import { X } from "lucide-react";
import toast from "react-hot-toast";

export function AddDecoratorButton({ onAdded }: { onAdded: () => void }) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({
    businessName: "",
    email: "",
    password: "",
    plan: "free" as "free" | "paid",
    platformFeePct: "5",
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch("/api/admin/decorators", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessName: form.businessName,
          email: form.email,
          password: form.password,
          plan: form.plan,
          platformFeePct: parseFloat(form.platformFeePct),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to create decorator");
      toast.success(`Decorator "${data.tenant.name}" created`);
      setOpen(false);
      setForm({ businessName: "", email: "", password: "", plan: "free", platformFeePct: "5" });
      onAdded();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="px-4 py-2 bg-brand-black text-white font-subheading text-xs font-semibold uppercase tracking-wide hover:bg-brand-red transition-colors"
      >
        + Add Decorator
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4">
          <div className="bg-white w-full max-w-md">
            <div className="flex items-center justify-between px-6 py-4 border-b border-brand-grey-dark">
              <h2 className="font-display text-2xl tracking-widest">Add Decorator</h2>
              <button onClick={() => setOpen(false)} className="text-brand-black/40 hover:text-brand-black">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="px-6 py-5 flex flex-col gap-4">
              {[
                { label: "Business Name", field: "businessName", type: "text" },
                { label: "Email", field: "email", type: "email" },
                { label: "Temporary Password", field: "password", type: "password" },
              ].map((f) => (
                <div key={f.field}>
                  <label className="block font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/40 mb-1.5">
                    {f.label}
                  </label>
                  <input
                    required
                    type={f.type}
                    className="w-full h-10 px-3 border border-brand-grey-dark font-body text-sm focus:outline-none focus:border-brand-black"
                    value={form[f.field as keyof typeof form]}
                    onChange={(e) => setForm({ ...form, [f.field]: e.target.value })}
                  />
                </div>
              ))}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/40 mb-1.5">Plan</label>
                  <select
                    className="w-full h-10 px-3 border border-brand-grey-dark font-body text-sm bg-white focus:outline-none"
                    value={form.plan}
                    onChange={(e) => setForm({ ...form, plan: e.target.value as "free" | "paid" })}
                  >
                    <option value="free">Free</option>
                    <option value="paid">Paid</option>
                  </select>
                </div>
                <div>
                  <label className="block font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/40 mb-1.5">Platform Fee %</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    className="w-full h-10 px-3 border border-brand-grey-dark font-body text-sm focus:outline-none focus:border-brand-black"
                    value={form.platformFeePct}
                    onChange={(e) => setForm({ ...form, platformFeePct: e.target.value })}
                  />
                </div>
              </div>
              <div className="flex gap-3 mt-2">
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 py-3 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red-dark transition-colors disabled:opacity-50"
                >
                  {loading ? "Creating..." : "Create Decorator"}
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="px-5 py-3 border border-brand-grey-dark font-subheading text-sm font-semibold uppercase tracking-wide hover:border-brand-red hover:text-brand-red transition-colors"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
