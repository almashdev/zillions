import { Act } from "@/features/staff/Act";
import { callFirst, EMAIL_LABEL } from "@/features/staff/leads";

/** Email the customer of an order or a customer (0212): signed with the staff member's first name, kept on the order. */
export const EmailCard = ({ fields, phone }: { fields: { order: string } | { customer: string }; phone?: string | null }) => (
  <section className="bg-white border border-brand-grey-dark p-5">
    <h2 className="text-xl mb-3">Email</h2>
    {phone && <p className="font-body text-sm text-brand-black/70 mb-3" data-testid="call-first">{callFirst(phone)}</p>}
    <Act action="record_email" label="Send email" tone="plain" fields={fields} done="Sent."><label className="font-body text-sm basis-full">{EMAIL_LABEL}<br /><textarea name="body" required maxLength={4000} className="w-full h-24 px-3 py-2 border border-brand-grey-dark font-body text-sm bg-white" /></label></Act>
  </section>
);
