import Link from "next/link";
import { Act } from "@/features/staff/Act";
import { Badge } from "@/features/staff/kit";
import { read, when } from "@/features/staff/need";
import { ReplyPicker } from "@/features/staff/ReplyPicker";
import type { Replies } from "@/features/staff/leads";
import type { Staff } from "@/server/session";

interface Text { id: string; body: string; signer: string; status: string; error: string | null; created_at: string }

/** Text the person of a lead or the customer of an order through the Almash shared line. The number comes from the
 *  record; the text is signed with the staff member's first name and no business name. */
export async function TextBox({ staff, kind, id, hasPhone, name, number, replies }: { staff: Staff; kind: "lead" | "order"; id: string; hasPhone: boolean; name: string | null; number?: string; replies: Replies | null }) {
  const texts = (await read<Text[]>(staff, "staff_read", "texts", { kind, id })) ?? [];
  return (
    <section className="bg-white border border-brand-grey-dark p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3"><h2 className="text-xl">Text</h2>{replies && staff.role !== "finance" && <Link href="/staff/replies" className="font-body text-sm underline">Saved replies</Link>}</div>
      {hasPhone ? (
        <Act action="text_send" label="Send text" tone="plain" fields={{ [kind]: id }} done="The text is on its way.">
          <ReplyPicker replies={(replies?.replies ?? []).filter((r) => r.about === "any" || r.about === kind)} name={name} number={number} />
        </Act>
      ) : <p className="font-body text-sm">There is no mobile number on this record.</p>}
      {texts.length > 0 && <ol className="mt-4 flex flex-col gap-2 font-body text-sm">{texts.map((t) => <li key={t.id} className="border-t border-brand-grey-dark pt-2"><span className="text-brand-black/70">{when(t.created_at)}, {t.signer}</span> <Badge s={t.status} /><br />{t.body}{t.error && t.status !== "sent" ? <span className="block text-brand-black/70">{t.error}</span> : null}</li>)}</ol>}
    </section>
  );
}
