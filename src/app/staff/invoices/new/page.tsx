import Link from "next/link";
import { InvoiceForm } from "@/features/money/InvoiceForm";
import type { InvoiceStart } from "@/features/money/written-invoice";
import { PageHead } from "@/features/staff/kit";
import { needStaff, read } from "@/features/staff/need";

export const metadata = { title: "New invoice" };
export const dynamic = "force-dynamic";

// An invoice to any person or company, without an order. Opened from a customer, a partner or a print shop (?who=, an id) it starts with their name and email.
export default async function NewInvoice({ searchParams }: { searchParams: Promise<{ who?: string }> }) {
  const staff = await needStaff();
  const s = await read<InvoiceStart>(staff, "staff_read", "invoice_start", { who: (await searchParams).who ?? "" });
  if (!s) return <PageHead title="New invoice" purpose="Finance and Admin write invoices. Ask one of them." />;
  return (
    <>
      <p className="font-body text-sm mb-3"><Link href="/staff/invoices" className="underline">All invoices</Link></p>
      <PageHead title="New invoice" purpose="For work without an order. An order has its own invoice already." />
      <InvoiceForm id={s.new_id} today={s.today} provinces={s.provinces} initial={{ name: s.name ?? "", company: s.company ?? "", email: s.email ?? "", address: "", province: s.province, due_on: s.due_on, po: "", note: "", no_tax_why: "", lines: [{ what: "", qty: "1", price: "" }] }} />
    </>
  );
}
