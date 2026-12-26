import Link from "next/link";
import { notFound } from "next/navigation";
import "@almash/kit/sign-docs/sign-docs.css";
import type { DocView } from "@almash/kit/sign-docs";
import { SignDoc } from "@almash/kit/sign-docs/Staff";
import { SIGN_WORDS } from "@/features/documents-to-sign/words";
import { PageHead } from "@/features/staff/kit";
import { needStaff } from "@/features/staff/need";
import { door } from "@/server/session";
import { isRefusal } from "@/server/sign-docs";

export const metadata = { title: "Document to sign" };
export default async function DocumentToSign({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, staff = await needStaff();
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id)) notFound();
  const d = await door<DocView>(staff, "staff_read", "sign_doc", { id }).catch((e: unknown) => { if (isRefusal(e)) return null; throw e; });
  if (!d) notFound();
  return (
    <>
      <p className="font-body text-sm mb-3"><Link href="/staff/documents" className="underline">Documents to sign</Link></p>
      <PageHead title={d.title} purpose={`${d.number}${d.by ? `, made by ${d.by}` : ""}`} />
      <SignDoc doc={d} words={SIGN_WORDS} />
    </>
  );
}
