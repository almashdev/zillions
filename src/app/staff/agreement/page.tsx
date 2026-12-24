import { PageHead } from "@/features/staff/kit";
import { needStaff, whenEnd } from "@/features/staff/need";
import { SelfForm } from "@/features/r48/SelfForm";
import { signStaffAgreement } from "@/server/r48-actions";
import { call } from "@/server/db";

export const metadata = { title: "Staff agreement" };
interface View { version: number; contractor: boolean; body: string; signed_at: string | null; signed_name: string | null; name: string }

// The staff agreement (confidentiality and non-solicitation; the non-compete part only for contractors). It is signed
// before the academy and the work chats open.
export default async function StaffAgreement() {
  const staff = await needStaff();
  const a = await call<View>("staff_agreement_view", staff.id);
  return (
    <>
      <PageHead title="Staff agreement" purpose="Read it, type your full name and agree. The academy and your work chats open once it is signed." />
      <article className="bg-white border border-brand-grey-dark p-4 sm:p-6 mb-6 font-body max-w-3xl min-w-0" data-testid="staff-agreement">
        {a.body.split(/\n\n+/).map((para, i) => i === 0 ? <h2 key={i} className="font-subheading font-semibold uppercase tracking-wide mb-4">{para}</h2> : <p key={i} className="mb-4">{para}</p>)}
        <p className="text-sm text-brand-black/70">Version {a.version}{a.contractor ? ", contractor" : ""}.</p>
      </article>
      {a.signed_at ? <p role="status" className="font-body">Signed by {a.signed_name} on {whenEnd(a.signed_at)} A copy is in your email.</p> : (
        <div className="max-w-3xl">
          <SelfForm run={signStaffAgreement} label="I agree">
            <label>Your full name, as on your account ({a.name})<br /><input name="name" required autoComplete="name" className="h-11 px-3 border border-brand-grey-dark bg-white w-full sm:w-96" /></label>
            <label className="inline-flex items-center gap-2 min-h-11"><input type="checkbox" name="agree" required className="h-5 w-5 accent-[rgb(var(--brand-accent))]" />I have read the agreement and I agree to it.</label>
          </SelfForm>
        </div>
      )}
    </>
  );
}
