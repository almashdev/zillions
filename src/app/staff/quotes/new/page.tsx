import Link from "next/link";
import { notFound } from "next/navigation";
import { QuoteForm } from "@/features/quotes/QuoteForm";
import { PageHead } from "@/features/staff/kit";
import { needStaff, read } from "@/features/staff/need";
import { askedLine, askedRows } from "@/features/staff/leads";
import { setting } from "@/server/settings";

export const metadata = { title: "New quote" };
interface LeadBrief { id: string; name: string | null; email: string | null; message: string | null; detail: Record<string, unknown> }

// A new quote: for a lead (?lead=), or for someone who is not a lead yet (the form then asks who it is for).
export default async function NewQuote({ searchParams }: { searchParams: Promise<{ lead?: string; customer?: string }> }) {
  const staff = await needStaff();
  const sp = await searchParams, id = sp.lead ?? "";
  const who = !id && /^[0-9a-f-]{36}$/.test(sp.customer ?? "") ? await read<{ id: string; name: string | null; email: string; phone: string | null }>(staff, "staff_read", "customer", { id: sp.customer }) : null;
  const days = Number((await setting<{ valid_days?: number }>("quote")).valid_days ?? 14);
  if (!id) return (
    <>
      <p className="font-body text-sm mb-3"><Link href="/staff/quotes" className="underline">All quotes</Link></p>
      <PageHead title="New quote" kicker="For someone who has not asked through the site" purpose="Save a draft first. Nothing reaches the customer until you press Send. A lead is made for this person so the quote has a history." />
      <QuoteForm askWho who={who ? { name: who.name ?? "", email: who.email, phone: who.phone ?? "" } : undefined} defaults={{ valid_days: days }} />
    </>
  );
  const lead = /^[0-9a-f-]{36}$/.test(id) ? await read<LeadBrief>(staff, "staff_read", "lead", { id }) : null;
  if (!lead) notFound();
  const asked = askedRows(lead.detail).map(([k, v]) => `${k}: ${v}`).join(", "), first = askedLine(lead.detail);
  return (
    <>
      <p className="font-body text-sm mb-3"><Link href={`/staff/leads/${lead.id}`} className="underline">Back to the lead</Link></p>
      <PageHead title={`Quote for ${lead.name ?? "this lead"}`} kicker="New quote" purpose="Save a draft first. Nothing reaches the customer until you press Send." />
      {(asked || lead.message) && <p className="font-body text-sm bg-white border border-brand-grey-dark p-4 mb-5 max-w-3xl"><strong>They asked for:</strong> {[asked, lead.message].filter(Boolean).join(". ")}</p>}
      {!lead.email ? <p className="adm-empty">This lead has no email address, so a quote cannot be sent to it.</p> : <QuoteForm lead={lead.id} first={first} defaults={{ valid_days: days }} />}
    </>
  );
}
