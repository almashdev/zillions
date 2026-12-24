import { Act } from "@/features/staff/Act";
import { OUTCOMES, scriptsFor, type Script } from "@/features/staff/leads";

const input = "h-11 px-3 border border-brand-grey-dark font-body text-sm bg-white";
/** Help on a call: what to say for this kind of lead, quick answers, and one form that logs how it went with a follow-up day. */
export function CallHelper({ id, kind, scripts, call }: { id: string; kind: string; scripts: Script[]; call: React.ReactNode }) {
  const { talk, answers } = scriptsFor(scripts, kind);
  return (
    <section className="bg-white border border-brand-grey-dark p-5" data-testid="call-helper">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3"><h2 className="text-xl">Call helper</h2>{call}</div>
      {talk.map((s, i) => (
        <details key={s.code} open={i === 0} className="border-t border-brand-grey-dark font-body text-sm"><summary className="font-semibold">{s.title}</summary>
          <ol className="list-decimal pl-6 pb-3 flex flex-col gap-1">{(s.body.steps ?? []).map((t) => <li key={t}>{t}</li>)}</ol></details>
      ))}
      {answers.length > 0 && <details className="border-t border-brand-grey-dark font-body text-sm"><summary className="font-semibold">Quick answers</summary>
        <dl className="pb-3 flex flex-col gap-2">{answers.map((s) => <div key={s.code}><dt className="font-semibold">{s.title}</dt><dd>{s.body.answer}</dd></div>)}</dl></details>}
      <div className="border-t border-brand-grey-dark pt-4">
        <Act action="lead_call_log" label="Save the call" fields={{ id }} done="Call saved.">
          <label className="font-body text-sm">How it went<br /><select name="outcome" required defaultValue="" className={input}><option value="" disabled>Choose</option>{OUTCOMES.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
          <label className="font-body text-sm">Follow up on (optional)<br /><input type="date" name="next_on" className={input} /></label>
          <label className="font-body text-sm basis-full">What was said<br /><textarea name="note" maxLength={1800} className={`${input} w-full h-20 py-2`} /></label>
        </Act>
      </div>
    </section>
  );
}
