"use client";

import { useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import { ArrowLeft, Upload, Plus, X } from "lucide-react";

interface CustomerRow {
  email: string;
  name: string;
  phone: string;
  notes: string;
}

export default function AdminCustomersPage() {
  const [rows, setRows] = useState<CustomerRow[]>([{ email: "", name: "", phone: "", notes: "" }]);
  const [submitting, setSubmitting] = useState(false);
  const [imported, setImported] = useState<number | null>(null);

  const addRow = () => setRows((r) => [...r, { email: "", name: "", phone: "", notes: "" }]);
  const removeRow = (i: number) => setRows((r) => r.filter((_, idx) => idx !== i));
  const updateRow = (i: number, field: keyof CustomerRow, value: string) =>
    setRows((r) => r.map((row, idx) => idx === i ? { ...row, [field]: value } : row));

  const handleCSV = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = ev.target?.result as string;
      const lines = text.trim().split("\n");
      const parsed: CustomerRow[] = lines.slice(1).map((line) => {
        const [email = "", name = "", phone = "", notes = ""] = line.split(",").map((v) => v.trim().replace(/^"|"$/g, ""));
        return { email, name, phone, notes };
      }).filter((r) => r.email);
      if (parsed.length > 0) {
        setRows(parsed);
        toast.success(`${parsed.length} customers loaded from CSV`);
      }
    };
    reader.readAsText(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const valid = rows.filter((r) => r.email);
    if (valid.length === 0) {
      toast.error("At least one email is required");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/admin/customers/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ customers: valid }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setImported(data.imported);
      toast.success(`${data.imported} customers imported`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Import failed");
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
        <span className="font-subheading text-sm text-white/40 uppercase tracking-widests">Import Customers</span>
      </div>

      <div className="max-w-4xl mx-auto px-4 py-8">
        <div className="bg-white border border-brand-grey-dark p-6">
          <h2 className="font-display text-3xl tracking-widests mb-2">Upload Previous Customers</h2>
          <p className="font-body text-sm text-brand-black/50 mb-6">
            Import existing customers manually or via CSV (columns: email, name, phone, notes).
          </p>

          <div className="mb-6">
            <label className="flex items-center gap-2 cursor-pointer px-4 py-2.5 border border-brand-grey-dark font-subheading text-xs font-semibold uppercase tracking-wide hover:border-brand-red hover:text-brand-red transition-colors w-fit">
              <Upload className="w-4 h-4" /> Upload CSV
              <input type="file" accept=".csv" className="hidden" onChange={handleCSV} />
            </label>
            <p className="font-body text-xs text-brand-black/30 mt-1.5">CSV format: email, name, phone, notes (header row required)</p>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              {rows.map((row, i) => (
                <div key={i} className="grid grid-cols-12 gap-2 items-center">
                  <input placeholder="Email *" type="email" required
                    className="col-span-4 h-10 px-3 border border-brand-grey-dark font-body text-sm focus:outline-none focus:border-brand-black"
                    value={row.email} onChange={(e) => updateRow(i, "email", e.target.value)} />
                  <input placeholder="Name"
                    className="col-span-3 h-10 px-3 border border-brand-grey-dark font-body text-sm focus:outline-none focus:border-brand-black"
                    value={row.name} onChange={(e) => updateRow(i, "name", e.target.value)} />
                  <input placeholder="Phone"
                    className="col-span-2 h-10 px-3 border border-brand-grey-dark font-body text-sm focus:outline-none focus:border-brand-black"
                    value={row.phone} onChange={(e) => updateRow(i, "phone", e.target.value)} />
                  <input placeholder="Notes"
                    className="col-span-2 h-10 px-3 border border-brand-grey-dark font-body text-sm focus:outline-none focus:border-brand-black"
                    value={row.notes} onChange={(e) => updateRow(i, "notes", e.target.value)} />
                  {rows.length > 1 && (
                    <button type="button" onClick={() => removeRow(i)} className="col-span-1 flex justify-center text-brand-black/30 hover:text-brand-red">
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <button type="button" onClick={addRow}
              className="flex items-center gap-1.5 font-subheading text-xs text-brand-red uppercase tracking-wide w-fit">
              <Plus className="w-3.5 h-3.5" /> Add Row
            </button>

            <div className="flex items-center gap-4">
              <button type="submit" disabled={submitting}
                className="px-6 py-2.5 bg-brand-red text-white font-subheading text-xs font-semibold uppercase tracking-widests hover:bg-brand-red-dark disabled:opacity-50 transition-colors">
                {submitting ? "Importing..." : `Import ${rows.filter((r) => r.email).length} Customers`}
              </button>
              {imported !== null && (
                <p className="font-body text-sm text-green-700 font-semibold">{imported} customers imported successfully</p>
              )}
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
