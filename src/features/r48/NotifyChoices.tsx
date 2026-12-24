import { SelfForm } from "./SelfForm";
import { saveNotify } from "@/server/r48-actions";

export interface NotifyView {
  audience: string;
  profile: { cadence: "instant" | "daily" | "weekly"; quiet_on: boolean; quiet_from: number; quiet_until: number };
  topics: Array<{ topic: string; label: string; hint: string; locked: boolean; channels: string[]; on: Record<string, boolean> }>;
}
const CH: Record<string, string> = { email: "Email", push: "Phone alert", text: "Text" };
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const WHO: Record<string, string> = { customer: "Your account", shop: "Your print shop", partner: "Your partner account", investor: "Your investor account", staff: "Your staff account" };
const input = "h-11 px-3 border border-brand-grey-dark bg-white";

/** One person's notification choices: each topic by channel, the pace (at once or a digest) and quiet hours. Notices
 *  about security, money and agreements are shown but cannot be switched off. */
export function NotifyChoices({ view, as, token }: { view: NotifyView; as: "token" | "customer" | "shop" | "staff"; token?: string }) {
  const channels = ["email", "push", "text"].filter((c) => view.topics.some((t) => t.channels.includes(c)));
  return (
    <section className="bg-white border border-brand-grey-dark p-4 sm:p-6 mb-8 min-w-0" data-testid={`notify-${view.audience}`}>
      <h2 className="font-subheading font-semibold uppercase tracking-wide mb-4">{WHO[view.audience] ?? "Your choices"}</h2>
      <SelfForm run={saveNotify} label="Save my choices" fields={{ _as: as, ...(token ? { _token: token } : {}) }}>
        <div role="region" aria-label="Topics" tabIndex={0} className="overflow-x-auto">
          <table className="w-full text-sm block sm:table">
            <caption className="sr-only">What we send you, by topic and by channel</caption>
            <thead className="sr-only sm:not-sr-only sm:table-header-group"><tr className="text-left bg-brand-grey"><th scope="col" className="p-3">Topic</th>{channels.map((c) => <th key={c} scope="col" className="p-3 text-center whitespace-nowrap">{CH[c]}</th>)}</tr></thead>
            <tbody className="block sm:table-row-group">
              {view.topics.map((t) => (
                <tr key={t.topic} className="flex flex-wrap border-t border-brand-grey-dark align-top sm:table-row">
                  <th scope="row" className="basis-full p-3 pb-1 sm:pb-3 text-left font-normal"><span className="font-semibold block">{t.label}</span><span className="block text-brand-black/70">{t.hint}</span>{t.locked && <span className="block text-xs mt-1">Always on: we must be able to reach you about this.</span>}</th>
                  {channels.map((c) => (
                    <td key={c} className={`px-3 pb-2 sm:p-3 sm:text-center ${t.channels.includes(c) ? "" : "hidden sm:table-cell"}`}>
                      {t.channels.includes(c)
                        ? <label className="inline-flex items-center gap-2 sm:justify-center min-h-11 min-w-11"><span className="sm:sr-only"><span className="sr-only">{t.label} by </span>{CH[c]}</span>
                            <input type="checkbox" name={`t_${t.topic}_${c}`} defaultChecked={t.locked || t.on[c] !== false} disabled={t.locked} role="switch" className="switch" /></label>
                        : <span aria-hidden="true">&middot;</span>}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <fieldset className="min-w-0"><legend className="font-semibold mb-2">How often</legend>
          <div className="flex flex-wrap gap-x-6 gap-y-1">
            {([["instant", "At once"], ["daily", "One email a day"], ["weekly", "One email a week (Monday)"]] as const).map(([v, l]) => (
              <label key={v} className="inline-flex items-center gap-2 min-h-11"><input type="radio" name="cadence" value={v} defaultChecked={view.profile.cadence === v} className="h-5 w-5 accent-[rgb(var(--brand-accent))]" />{l}</label>))}
          </div>
          <p className="text-brand-black/70 mt-1">A digest holds the emails you may switch off. Receipts, security notices and anything urgent still come at once.</p>
        </fieldset>
        <fieldset className="min-w-0"><legend className="font-semibold mb-2">Quiet hours (Toronto time)</legend>
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 min-h-11"><input type="checkbox" name="quiet_on" defaultChecked={view.profile.quiet_on} role="switch" className="switch" />No texts or phone alerts</label>
            <label>from <input type="time" name="quiet_from" defaultValue={hhmm(view.profile.quiet_from)} className={input} /></label>
            <label>until <input type="time" name="quiet_until" defaultValue={hhmm(view.profile.quiet_until)} className={input} /></label>
          </div>
          <p className="text-brand-black/70 mt-1">What waits is sent when quiet hours end. A security notice is never held.</p>
        </fieldset>
      </SelfForm>
    </section>
  );
}
