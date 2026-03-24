"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { format } from "date-fns";
import toast from "react-hot-toast";
import { Plus, ArrowLeft, CheckCircle, X } from "lucide-react";

interface LineItem {
  description: string;
  amount: number;
}

interface Invoice {
  id: string;
  client_name: string;
  client_email: string;
  line_items: LineItem[];
  notes: string | null;
  total_cad: number;
  status: "unpaid" | "paid";
  payment_method: string | null;
  paid_at: string | null;
  created_at: string;
}

const PAYMENT_METHODS = ["Cash", "Cheque", "E-Transfer", "Credit Card", "Other"];

export default function AdminInvoicesPage() {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [markPaidId, setMarkPaidId] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState("E-Transfer");
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    client_name: "",
    client_email: "",
    notes: "",
    lineItems: [{ description: "", amount: "" }] as { description: string; amount: string }[],
  });

  useEffect(() => {
    fetch("/api/admin/invoices")
      .then((r) => r.json())
      .then((d) => setInvoices(d.invoices ?? []))
      .catch(() => toast.error("Failed to load invoices"))
      .finally(() => setLoading(false));
  }, []);

  const addLineItem = () => setForm((f) => ({ ...f, lineItems: [...f.lineItems, { description: "", amount: "" }] }));
  const removeLineItem = (i: number) => setForm((f) => ({ ...f, lineItems: f.lineItems.filter((_, idx) => idx !== i) }));

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const line_items = form.lineItems.map((l) => ({ description: l.description, amount: parseFloat(l.amount) || 0 }));
      const res = await fetch("/api/admin/invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ client_name: form.client_name, client_email: form.client_email, line_items, notes: form.notes }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setInvoices((prev) => [data.invoice, ...prev]);
      setShowCreate(false);
      setForm({ client_name: "", client_email: "", notes: "", lineItems: [{ description: "", amount: "" }] });
      toast.success("Invoice created");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create invoice");
    } finally {
      setSubmitting(false);
    }
  };

  const handleMarkPaid = async () => {
    if (!markPaidId) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/admin/invoices/${markPaidId}/mark-paid`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ payment_method: paymentMethod }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setInvoices((prev) => prev.map((inv) => inv.id === markPaidId ? data.invoice : inv));
      setMarkPaidId(null);
      toast.success("Marked as paid");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to mark paid");
    } finally {
      setSubmitting(false);
    }
  };

  const totalInvoiced = invoices.reduce((s, i) => s + Number(i.total_cad), 0);
  const totalPaid = invoices.filter((i) => i.status === "paid").reduce((s, i) => s + Number(i.total_cad), 0);

  return (
    <div className="min-h-screen bg-brand-grey">
      <div className="bg-brand-black text-white px-6 py-4 flex items-center gap-4">
        <Link href="/admin" className="text-white/40 hover:text-white transition-colors">
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <span className="font-display text-2xl tracking-widest text-brand-red">ZILLIONS</span>
        <span className="font-subheading text-sm text-white/40 uppercase tracking-widest">Invoices</span>
      </div>

      <div className="max-w-6xl mx-auto px-4 py-8 flex flex-col gap-6">
        {/* Stats */}
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          {[
            { label: "Total Invoices", value: invoices.length.toString() },
            { label: "Total Invoiced", value: `$${totalInvoiced.toFixed(2)}` },
            { label: "Total Collected", value: `$${totalPaid.toFixed(2)}` },
          ].map((s) => (
            <div key={s.label} className="bg-white border border-brand-grey-dark p-5">
              <p className="font-body text-xs text-brand-black/40 uppercase tracking-wide">{s.label}</p>
              <p className="font-display text-3xl tracking-widest mt-1">{s.value}</p>
            </div>
          ))}
        </div>

        {/* Create button */}
        <div>
          <button
            onClick={() => setShowCreate(true)}
            className="flex items-center gap-2 px-5 py-2.5 bg-brand-red text-white font-subheading text-xs font-semibold uppercase tracking-widests hover:bg-brand-red-dark transition-colors"
          >
            <Plus className="w-4 h-4" /> New Invoice
          </button>
        </div>

        {/* Create form */}
        {showCreate && (
          <div className="bg-white border border-brand-grey-dark p-6">
            <div className="flex items-center justify-between mb-5">
              <h2 className="font-display text-2xl tracking-widest">New Invoice</h2>
              <button onClick={() => setShowCreate(false)}><X className="w-5 h-5 text-brand-black/40 hover:text-brand-red" /></button>
            </div>
            <form onSubmit={handleCreate} className="flex flex-col gap-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-subheading text-xs font-semibold uppercase tracking-widests text-brand-black/40 mb-1.5">Client Name *</label>
                  <input required className="w-full h-10 px-3 border border-brand-grey-dark font-body text-sm focus:outline-none focus:border-brand-black"
                    value={form.client_name} onChange={(e) => setForm({ ...form, client_name: e.target.value })} />
                </div>
                <div>
                  <label className="block font-subheading text-xs font-semibold uppercase tracking-widests text-brand-black/40 mb-1.5">Client Email *</label>
                  <input required type="email" className="w-full h-10 px-3 border border-brand-grey-dark font-body text-sm focus:outline-none focus:border-brand-black"
                    value={form.client_email} onChange={(e) => setForm({ ...form, client_email: e.target.value })} />
                </div>
              </div>

              <div>
                <label className="block font-subheading text-xs font-semibold uppercase tracking-widests text-brand-black/40 mb-1.5">Line Items *</label>
                <div className="flex flex-col gap-2">
                  {form.lineItems.map((item, i) => (
                    <div key={i} className="flex gap-2 items-center">
                      <input
                        placeholder="Description"
                        className="flex-1 h-10 px-3 border border-brand-grey-dark font-body text-sm focus:outline-none focus:border-brand-black"
                        value={item.description}
                        onChange={(e) => setForm((f) => ({ ...f, lineItems: f.lineItems.map((l, idx) => idx === i ? { ...l, description: e.target.value } : l) }))}
                      />
                      <input
                        type="number" step="0.01" min="0" placeholder="Amount CAD"
                        className="w-36 h-10 px-3 border border-brand-grey-dark font-body text-sm focus:outline-none focus:border-brand-black"
                        value={item.amount}
                        onChange={(e) => setForm((f) => ({ ...f, lineItems: f.lineItems.map((l, idx) => idx === i ? { ...l, amount: e.target.value } : l) }))}
                      />
                      {form.lineItems.length > 1 && (
                        <button type="button" onClick={() => removeLineItem(i)} className="text-brand-black/30 hover:text-brand-red">
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))}
                  <button type="button" onClick={addLineItem} className="flex items-center gap-1 font-subheading text-xs text-brand-red uppercase tracking-wide w-fit">
                    <Plus className="w-3.5 h-3.5" /> Add Line
                  </button>
                </div>
              </div>

              <div>
                <label className="block font-subheading text-xs font-semibold uppercase tracking-widests text-brand-black/40 mb-1.5">Notes</label>
                <textarea rows={2} className="w-full px-3 py-2 border border-brand-grey-dark font-body text-sm focus:outline-none focus:border-brand-black resize-none"
                  value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
              </div>

              <div className="flex gap-3">
                <button type="submit" disabled={submitting}
                  className="px-6 py-2.5 bg-brand-red text-white font-subheading text-xs font-semibold uppercase tracking-widests hover:bg-brand-red-dark transition-colors disabled:opacity-50">
                  {submitting ? "Creating..." : "Create Invoice"}
                </button>
                <button type="button" onClick={() => setShowCreate(false)} className="px-6 py-2.5 border border-brand-grey-dark font-subheading text-xs font-semibold uppercase tracking-widests hover:border-brand-red transition-colors">
                  Cancel
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Mark paid modal */}
        {markPaidId && (
          <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 px-4">
            <div className="bg-white p-6 max-w-sm w-full">
              <h3 className="font-display text-2xl tracking-widests mb-4">Mark as Paid</h3>
              <p className="font-body text-sm text-brand-black/60 mb-4">
                Select how this invoice was paid. No platform fee is applied to offline payments.
              </p>
              <label className="block font-subheading text-xs font-semibold uppercase tracking-widests text-brand-black/40 mb-1.5">Payment Method</label>
              <select className="w-full h-10 px-3 border border-brand-grey-dark font-body text-sm mb-4 focus:outline-none"
                value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}>
                {PAYMENT_METHODS.map((m) => <option key={m}>{m}</option>)}
              </select>
              <div className="flex gap-3">
                <button onClick={handleMarkPaid} disabled={submitting}
                  className="flex-1 py-2.5 bg-green-600 text-white font-subheading text-xs font-semibold uppercase tracking-widests hover:bg-green-700 disabled:opacity-50 transition-colors">
                  {submitting ? "Saving..." : "Confirm Paid"}
                </button>
                <button onClick={() => setMarkPaidId(null)} className="flex-1 py-2.5 border border-brand-grey-dark font-subheading text-xs font-semibold uppercase tracking-widests hover:border-brand-red transition-colors">
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Invoice list */}
        <section>
          <h2 className="font-display text-3xl tracking-widests mb-4">All Invoices</h2>
          {loading ? (
            <p className="font-body text-sm text-brand-black/40">Loading...</p>
          ) : invoices.length === 0 ? (
            <p className="font-body text-sm text-brand-black/40">No invoices yet. Create your first one above.</p>
          ) : (
            <div className="bg-white border border-brand-grey-dark overflow-hidden">
              <table className="w-full">
                <thead className="bg-brand-grey border-b border-brand-grey-dark">
                  <tr>
                    {["Client", "Email", "Total", "Status", "Date", ""].map((h) => (
                      <th key={h} className="px-4 py-3 text-left font-subheading text-xs font-semibold uppercase tracking-widests text-brand-black/40">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-brand-grey-dark">
                  {invoices.map((inv) => (
                    <tr key={inv.id}>
                      <td className="px-4 py-3 font-body text-sm font-semibold">{inv.client_name}</td>
                      <td className="px-4 py-3 font-body text-sm text-brand-black/60">{inv.client_email}</td>
                      <td className="px-4 py-3 font-body text-sm">${Number(inv.total_cad).toFixed(2)}</td>
                      <td className="px-4 py-3">
                        {inv.status === "paid" ? (
                          <span className="flex items-center gap-1 font-subheading text-xs font-semibold text-green-700 uppercase">
                            <CheckCircle className="w-3.5 h-3.5" /> Paid{inv.payment_method ? ` (${inv.payment_method})` : ""}
                          </span>
                        ) : (
                          <span className="font-subheading text-xs font-semibold text-amber-600 uppercase">Unpaid</span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-body text-xs text-brand-black/40">{format(new Date(inv.created_at), "MMM d, yyyy")}</td>
                      <td className="px-4 py-3">
                        {inv.status !== "paid" && (
                          <button
                            onClick={() => setMarkPaidId(inv.id)}
                            className="px-3 py-1.5 bg-green-600 text-white font-subheading text-xs font-semibold uppercase tracking-wide hover:bg-green-700 transition-colors"
                          >
                            Mark Paid
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
