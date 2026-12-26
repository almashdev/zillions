import Link from "next/link";
import "@almash/kit/sign-docs/sign-docs.css";
import type { DocRow } from "@almash/kit/sign-docs";
import { SignDocsList } from "@almash/kit/sign-docs/SignDocsList";
import { SignDocUpload } from "@almash/kit/sign-docs/Staff";
import { SIGN_WORDS } from "@/features/documents-to-sign/words";
import { Card, PageHead } from "@/features/staff/kit";
import { needStaff, read } from "@/features/staff/need";

export const metadata = { title: "Documents to sign" };
// Documents to sign (REQ-112): upload any PDF, check the places the tool found, send it, and follow it until it is signed.
export default async function Documents({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const staff = await needStaff(), q = String((await searchParams).q ?? "").slice(0, 60);
  const rows = (await read<DocRow[]>(staff, "staff_read", "sign_docs", { q })) ?? [];
  return (
    <>
      <PageHead title="Documents to sign" purpose="Send any PDF to be signed: a form, a letter, a contract with a company. An artwork proof is approved on its order, not here." />
      <Card title="New document"><SignDocUpload words={SIGN_WORDS} /></Card>
      <form method="get" action="/staff/documents" className="mb-6 flex flex-wrap items-end gap-3">
        <label className="font-body text-sm grid gap-1">Search<input type="search" name="q" defaultValue={q} maxLength={60} placeholder="Title, number, name or email" className="h-11 px-3 border border-brand-grey-dark font-body text-sm bg-white" /></label>
        <button className="h-11 px-4 border border-brand-black font-subheading font-semibold uppercase tracking-widest text-xs hover:border-brand-red hover:text-brand-red">Show</button>{q && <Link href="/staff/documents" className="font-body text-sm underline inline-flex min-h-11 items-center">Clear</Link>}
      </form>
      {q && !rows.length ? <p className="font-body">No document fits that search.</p> : <SignDocsList rows={rows} words={SIGN_WORDS} />}
    </>
  );
}
