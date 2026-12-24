import "@almash/kit/learn/learn.css";
import { AdminEmailRules, type EmailRuleRow } from "@almash/kit/ui";
import { Act } from "@/features/staff/Act";
import { call } from "@/server/db";
import { emailRuleSet } from "@/server/actions/heal";
import { PageHead } from "@/features/staff/kit";
import { needStaff, read, when } from "@/features/staff/need";
import { FindIn } from "@/features/staff/FindIn";
import { SETTING_AREAS, settingFields, settingTitle, type SettingField } from "@/features/staff/setting-fields";

export const metadata = { title: "Settings" };
interface Row { key: string; label: string; value: unknown; updated_at: string }
interface S { settings: Row[]; tax: Array<{ province: string; name: string; gst_bps: number; hst_bps: number; pst_bps: number; collect_pst: boolean }> }
const input = "h-11 px-3 border border-brand-grey-dark font-body text-sm bg-white w-full";

function Field({ f }: { f: SettingField }) {
  if (f.kind === "bool") return <label className="font-body text-sm inline-flex items-center gap-3 min-h-11"><input type="checkbox" name={f.name} defaultChecked={f.value === "true"} className="w-5 h-5 accent-brand-red" />{f.label}</label>;
  if (f.kind === "json") return <label className="font-body text-sm sm:col-span-2">{f.label} (a table, as text)<br /><textarea name={f.name} defaultValue={f.value} rows={Math.min(12, f.value.split("\n").length + 1)} spellCheck={false} className="w-full border border-brand-grey-dark p-3 font-mono text-xs bg-white" /></label>;
  const long = f.kind === "text" && f.value.length > 60;
  return <label className={`font-body text-sm ${long || f.kind === "list" ? "sm:col-span-2" : ""}`}>{f.label}{f.unit ? ` (${f.unit})` : f.kind === "list" ? " (commas between them)" : ""}<br />
    {long ? <textarea name={f.name} defaultValue={f.value} rows={3} className={`${input} h-auto py-2`} /> : <input name={f.name} defaultValue={f.value} inputMode={["cents", "bps", "number"].includes(f.kind) ? "decimal" : undefined} className={input} />}</label>;
}

// Everything an Admin may change without a deploy, one group behind a tap: money in dollars, percentages as they read, switches as ticks.
export default async function Settings() {
  const staff = await needStaff();
  const s = await read<S>(staff, "admin_read", "settings");
  if (!s) return <p className="font-body">Settings are for administrators.</p>;
  const emailRules = await call<EmailRuleRow[]>("admin_email_rules_read", staff.id);
  const known = new Set(SETTING_AREAS.flatMap((a) => a.keys));
  const areas = [...SETTING_AREAS.map((a) => ({ label: a.label, rows: a.keys.flatMap((k) => s.settings.filter((x) => x.key === k)) })), { label: "Other", rows: s.settings.filter((x) => !known.has(x.key)) }].filter((a) => a.rows.length);
  return (
    <>
      <PageHead title="Settings" kicker="Admin" purpose="Open a group, change it, save. The site uses it within a minute." />
      <FindIn label="Find a setting">
        {areas.map((a) => (
          <section key={a.label} data-find-group className="mb-6" aria-labelledby={`area-${a.label}`}>
            <h2 id={`area-${a.label}`} className="text-xl mb-2">{a.label}</h2>
            <div className="bg-white border border-brand-grey-dark divide-y divide-brand-grey-dark">
              {a.rows.map((x) => {
                const { title, about } = settingTitle(x.label), fields = settingFields(x.key, x.value);
                return (
                  <details key={x.key} data-find={`${x.key} ${x.label} ${fields.map((f) => f.label).join(" ")}`} className="px-4 py-1" data-testid={`setting-${x.key}`}>
                    <summary className="font-subheading font-semibold">{title}</summary>
                    <div className="pb-4 pt-1">
                      <p className="font-body text-sm text-brand-black/80 mb-3">{about ? `${about.charAt(0).toUpperCase()}${about.slice(1)}. ` : ""}Last changed {when(x.updated_at)}</p>
                      <Act action="setting_set" label="Save" fields={{ key: x.key, base: JSON.stringify(x.value) }} done="Saved. The site uses it within a minute.">
                        <div className="basis-full grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 max-w-3xl">{fields.map((f) => <Field key={f.name} f={f} />)}</div>
                      </Act>
                    </div>
                  </details>
                );
              })}
            </div>
          </section>
        ))}
      </FindIn>
      <details className="bg-white border border-brand-grey-dark px-4 py-1"><summary className="font-subheading font-semibold">Emails to you</summary><div className="pb-4"><AdminEmailRules rows={emailRules} set={emailRuleSet} /></div></details>
    </>
  );
}
