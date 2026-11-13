"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { format } from "date-fns";
import toast from "react-hot-toast";
import { Plus, ArrowLeft, X } from "lucide-react";

interface Product {
  id: string;
  name: string;
  brand: string;
  product_type: string;
  is_active: boolean;
  created_at: string;
}

const PRODUCT_TYPES = ["t-shirt", "hoodie", "crewneck", "hat-snapback", "hat-fitted", "hat-dad", "tote-bag", "long-sleeve", "polo", "jacket", "promo"];
const PRINT_METHODS = ["screen_print", "embroidery", "dtf", "dtg"];

export default function AdminProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    name: "",
    brand: "",
    product_type: "t-shirt",
    available_methods: ["screen_print", "embroidery", "dtf", "dtg"],
    description: "",
  });

  useEffect(() => {
    fetch("/api/admin/products")
      .then((r) => r.json())
      .then((d) => setProducts(d.products ?? []))
      .catch(() => toast.error("Failed to load products"))
      .finally(() => setLoading(false));
  }, []);

  const toggleMethod = (method: string) => {
    setForm((f) => ({
      ...f,
      available_methods: f.available_methods.includes(method)
        ? f.available_methods.filter((m) => m !== method)
        : [...f.available_methods, method],
    }));
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/admin/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setProducts((prev) => [data.product, ...prev]);
      setShowCreate(false);
      setForm({ name: "", brand: "", product_type: "t-shirt", available_methods: ["screen_print", "embroidery", "dtf", "dtg"], description: "" });
      toast.success("Product created");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create product");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-brand-grey">
      <div className="bg-brand-black text-white px-6 py-4 flex items-center gap-4">
        <Link href="/admin" className="text-white/40 hover:text-white transition-colors">
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <span className="font-display text-2xl tracking-widest text-brand-red">ZILLIONS</span>
        <span className="font-subheading text-sm text-white/40 uppercase tracking-widests">Manage Products</span>
      </div>

      <div className="max-w-6xl mx-auto px-4 py-8 flex flex-col gap-6">
        <div className="flex items-center justify-between">
          <p className="font-body text-sm text-brand-black/50">{products.length} products total</p>
          <button
            onClick={() => setShowCreate(true)}
            className="flex items-center gap-2 px-5 py-2.5 bg-brand-red text-white font-subheading text-xs font-semibold uppercase tracking-widests hover:bg-brand-red-dark transition-colors"
          >
            <Plus className="w-4 h-4" /> Add Product
          </button>
        </div>

        {showCreate && (
          <div className="bg-white border border-brand-grey-dark p-6">
            <div className="flex items-center justify-between mb-5">
              <h2 className="font-display text-2xl tracking-widest">Add Product</h2>
              <button onClick={() => setShowCreate(false)}><X className="w-5 h-5 text-brand-black/40 hover:text-brand-red" /></button>
            </div>
            <form onSubmit={handleCreate} className="flex flex-col gap-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-subheading text-xs font-semibold uppercase tracking-widests text-brand-black/40 mb-1.5">Product Name *</label>
                  <input required className="w-full h-10 px-3 border border-brand-grey-dark font-body text-sm focus:outline-none focus:border-brand-black"
                    value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                </div>
                <div>
                  <label className="block font-subheading text-xs font-semibold uppercase tracking-widests text-brand-black/40 mb-1.5">Brand</label>
                  <input className="w-full h-10 px-3 border border-brand-grey-dark font-body text-sm focus:outline-none focus:border-brand-black"
                    value={form.brand} onChange={(e) => setForm({ ...form, brand: e.target.value })} />
                </div>
              </div>

              <div>
                <label className="block font-subheading text-xs font-semibold uppercase tracking-widests text-brand-black/40 mb-1.5">Product Type *</label>
                <select className="w-full h-10 px-3 border border-brand-grey-dark font-body text-sm focus:outline-none"
                  value={form.product_type} onChange={(e) => setForm({ ...form, product_type: e.target.value })}>
                  {PRODUCT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>

              <div>
                <label className="block font-subheading text-xs font-semibold uppercase tracking-widests text-brand-black/40 mb-1.5">Available Print Methods</label>
                <div className="flex gap-2 flex-wrap">
                  {PRINT_METHODS.map((m) => (
                    <button key={m} type="button" onClick={() => toggleMethod(m)}
                      className={`px-3 py-1.5 font-subheading text-xs font-semibold uppercase tracking-wide border transition-colors ${form.available_methods.includes(m) ? "bg-brand-black text-white border-brand-black" : "border-brand-grey-dark hover:border-brand-red"}`}>
                      {m.replace("_", " ")}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-subheading text-xs font-semibold uppercase tracking-widests text-brand-black/40 mb-1.5">Description</label>
                <textarea rows={2} className="w-full px-3 py-2 border border-brand-grey-dark font-body text-sm focus:outline-none resize-none"
                  value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
              </div>

              <div className="flex gap-3">
                <button type="submit" disabled={submitting}
                  className="px-6 py-2.5 bg-brand-red text-white font-subheading text-xs font-semibold uppercase tracking-widests hover:bg-brand-red-dark disabled:opacity-50 transition-colors">
                  {submitting ? "Creating..." : "Create Product"}
                </button>
                <button type="button" onClick={() => setShowCreate(false)}
                  className="px-6 py-2.5 border border-brand-grey-dark font-subheading text-xs font-semibold uppercase tracking-widests hover:border-brand-red transition-colors">
                  Cancel
                </button>
              </div>
            </form>
          </div>
        )}

        {loading ? (
          <p className="font-body text-sm text-brand-black/40">Loading...</p>
        ) : (
          <div className="bg-white border border-brand-grey-dark overflow-hidden">
            <table className="w-full">
              <thead className="bg-brand-grey border-b border-brand-grey-dark">
                <tr>
                  {["Name", "Brand", "Type", "Active", "Created"].map((h) => (
                    <th key={h} className="px-4 py-3 text-left font-subheading text-xs font-semibold uppercase tracking-widests text-brand-black/40">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-brand-grey-dark">
                {products.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3 font-body text-sm font-semibold">{p.name}</td>
                    <td className="px-4 py-3 font-body text-sm text-brand-black/60">{p.brand}</td>
                    <td className="px-4 py-3 font-body text-xs text-brand-black/40">{p.product_type}</td>
                    <td className="px-4 py-3">
                      <span className={`font-body text-xs font-semibold ${p.is_active ? "text-green-700" : "text-red-600"}`}>
                        {p.is_active ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-body text-xs text-brand-black/40">{format(new Date(p.created_at), "MMM d, yyyy")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
