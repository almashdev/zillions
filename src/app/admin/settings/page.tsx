import "@almash/kit/learn/learn.css";
import { AdminEmailRules, type EmailRuleRow } from "@almash/kit/ui";
import { Act } from "@/features/staff/Act";
import { call } from "@/server/db";
import { emailRuleSet } from "@/server/actions/heal";
import { PageHead } from "@/features/staff/kit";
import { needStaff, read, when } from "@/features/staff/need";

export const metadata = { title: "Settings" };
interface S { settings: Array<{ key: string; label: string; value: unknown; updated_at: string }>; tax: Array<{ province: string; name: string; gst_bps: number; hst_bps: number; pst_bps: number; collect_pst: boolean }> }

// Everything an Admin may change without a deploy: prices, shipping, the discount game, email sender, lead timings.
export default async function Settings() {
  const staff = await needStaff();
  const s = await read<S>(staff, "admin_read", "settings");
  if (!s) return <p className="font-body">Settings are for administrators.</p>;
  const emailRules = await call<EmailRuleRow[]>("admin_email_rules_read", staff.id);
  return (
    <>
      <PageHead title="Settings" kicker="Admin" />
      <p className="font-body text-sm text-brand-black/80 mb-6">Each group is saved on its own and takes effect within a minute. Money is in cents. Every change is in the audit log.</p>
      <div className="flex flex-col gap-6">
        <AdminEmailRules rows={emailRules} set={emailRuleSet} />
        {s.settings.map((x) => (
          <section key={x.key} className="bg-white border border-brand-grey-dark p-5">
            <h2 className="text-xl">{x.label}</h2>
            <p className="font-body text-xs text-brand-black/70 mb-2">{x.key}, last changed {when(x.updated_at)}</p>
            <Act action="setting_set" label="Save" fields={{ key: x.key }} done="Saved. The site uses it within a minute.">
              <label className="basis-full font-body text-sm"><span className="sr-only">{x.label}</span>
                <textarea name="value" defaultValue={JSON.stringify(x.value, null, 2)} rows={Math.min(18, JSON.stringify(x.value, null, 2).split("\n").length + 1)} spellCheck={false} className="w-full border border-brand-grey-dark p-3 font-mono text-xs" /></label>
            </Act>
          </section>
        ))}
      </div>
    </>
  );
}
