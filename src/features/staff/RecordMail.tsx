import Link from "next/link";
import { read, when } from "@/features/staff/need";
import { MAIL_FROM_THEM, mailNote, type MailRow } from "@/features/staff/record-mail";
import type { Staff } from "@/server/session";

/** What the customer wrote by email, on their order or their page, newest first. Nothing shows when they wrote nothing. */
export async function RecordMail({ staff, of }: { staff: Staff; of: { order: string } | { customer: string } }) {
  const rows = (await read<MailRow[]>(staff, "staff_read", "record_mail", of)) ?? [];
  if (rows.length === 0) return null;
  return (
    <section className="bg-white border border-brand-grey-dark p-5 min-w-0" data-testid="record-mail">
      <h2 className="text-xl mb-3">{MAIL_FROM_THEM}</h2>
      <ol className="flex flex-col gap-3 font-body text-sm">{rows.map((m) => <li key={m.id} className="border-t border-brand-grey-dark pt-2">
        <details><summary className="cursor-pointer min-h-11 break-words"><span className="text-brand-black/70">{when(m.at)}</span><br /><strong>{m.subject || "No subject"}</strong></summary>
          <p className="whitespace-pre-line break-words mt-2">{m.body}</p></details>
        {mailNote(m) && <p role="note" className="text-brand-red break-words">{mailNote(m)}</p>}
        {m.lead_id && <p><Link href={`/staff/leads/${m.lead_id}`} className="underline">Open the request to answer it</Link></p>}
      </li>)}</ol>
    </section>
  );
}
