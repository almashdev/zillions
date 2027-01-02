import { METHOD, PROVINCES } from "@/features/shop/labels";
import { Act } from "./Act";
import type { Prospect } from "./prospects";

const input = "h-11 px-3 border border-brand-grey-dark font-body text-sm bg-white w-full";

/** A print shop we would like to work with: who they are, and where their address is published. */
export function ProspectForm({ x }: { x?: Prospect }) {
  const sent = !!x && x.status !== "new";
  return (
    <Act action="prospect_act" label={x ? "Save" : "Add to the list"} tone={x ? "plain" : "red"} fields={{ do: "save", ...(x ? { id: x.id } : {}) }} done="Saved.">
      <div className="basis-full grid grid-cols-1 sm:grid-cols-2 gap-4 font-body text-sm">
        <label>Print shop<br /><input name="name" required minLength={2} maxLength={120} defaultValue={x?.name} autoComplete="off" className={input} /></label>
        <label>City<br /><input name="city" maxLength={80} defaultValue={x?.city ?? ""} autoComplete="off" className={input} /></label>
        <label>Province<br /><select name="province" defaultValue={x?.province ?? ""} className={input}><option value="">Not known</option>{PROVINCES.map((p) => <option key={p}>{p}</option>)}</select></label>
        <label>Email the shop publishes<br /><input name="email" type="email" required readOnly={sent} defaultValue={x?.email} autoComplete="off" className={input} /></label>
        <label className="sm:col-span-2">Web page where it is published<br /><input name="email_source" type="url" required maxLength={300} placeholder="https://" defaultValue={x?.email_source} autoComplete="off" className={input} /></label>
        <label className="sm:col-span-2">Why our email is about their work<br /><input name="relevance" required minLength={10} maxLength={300} defaultValue={x?.relevance} autoComplete="off" className={input} /></label>
        <label>Phone (optional)<br /><input name="phone" type="tel" maxLength={40} defaultValue={x?.phone ?? ""} autoComplete="off" className={input} /></label>
        <fieldset><legend>They print with</legend><div className="flex flex-wrap gap-x-4">{Object.entries(METHOD).map(([k, l]) => <label key={k} className="inline-flex items-center gap-2 min-h-11"><input type="checkbox" name={`m_${k}`} defaultChecked={x?.methods.includes(k)} className="w-5 h-5" />{l}</label>)}</div></fieldset>
        <label className="sm:col-span-2">Notes (optional)<br /><textarea name="notes" maxLength={2000} rows={2} defaultValue={x?.notes ?? ""} className={`${input} h-20 py-2`} /></label>
        <label className="sm:col-span-2 flex items-start gap-3 min-h-11"><input type="checkbox" name="published_ok" required defaultChecked={!!x} className="w-5 h-5 mt-0.5 shrink-0" /><span>I saw the address on that page. The page is for the public and does not say that they want no such email.</span></label>
      </div>
    </Act>
  );
}
