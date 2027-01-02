import { Act } from "./Act";
import { STEP_FIX } from "@/features/orders/step-fix";

const input = "h-11 px-3 border border-brand-grey-dark font-body text-sm bg-white";
/** Take a step back, set one in silence, or correct its day: on an order and on a job. Production and Admin. */
export function StepFix({ of, id, steps }: { of: "order" | "job"; id: string; steps: Array<[string, string]> }) {
  if (steps.length === 0) return null;
  return (
    <details className="mt-4 font-body text-sm" data-testid="step-fix">
      <summary className="underline cursor-pointer min-h-11 flex items-center">{STEP_FIX.title}</summary>
      <p className="mb-3">{STEP_FIX.hint}</p>
      <Act action="step_fix" guide="step-fix" label={STEP_FIX.button} tone="plain" fields={{ [of]: id }}>
        <label>Step<br /><select name="to" required defaultValue="" className={`${input} max-w-full`}><option value="" disabled>Choose</option>{steps.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
        <label>{STEP_FIX.day}<br /><input type="date" name="on" className={`${input} w-44`} /></label>
        {of === "job" && <><label>Carrier, when it shipped<br /><input name="carrier" maxLength={40} autoComplete="off" className={`${input} w-40`} /></label><label>Tracking, when it shipped<br /><input name="tracking" maxLength={80} autoComplete="off" className={`${input} w-48`} /></label></>}
        <label className="basis-full">{STEP_FIX.why}<br /><input name="reason" required minLength={5} maxLength={500} autoComplete="off" className={`${input} w-full`} /></label>
      </Act>
    </details>
  );
}
