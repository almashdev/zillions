import Link from "next/link";
import { SelfForm } from "./SelfForm";
import { acceptTerms, dataFix } from "@/server/r48-actions";

export interface TermsPending { audience: string; version: number; summary: string; url: string; published: string }
export interface DataCheck { code: string; level: "blocking" | "warning"; title: string; text: string; kind?: string; field?: string; label?: string; value?: string; href?: string }

/** "We have updated our terms": what changed in a sentence or two, the link to read them, one button. The answer is
 *  logged. The page behind is dimmed until the person agrees. */
export function TermsPopup({ terms, portalKey }: { terms: TermsPending | null; portalKey?: string }) {
  if (!terms) return null;
  return (
    <div className="zil-pop" role="dialog" aria-modal="true" aria-labelledby="terms-pop-title" data-testid="terms-popup">
      <div className="zil-pop__card font-body">
        <h2 id="terms-pop-title" className="font-display text-3xl tracking-widest mb-3">We have updated our terms</h2>
        <p className="text-sm text-brand-black/70 mb-2">Published {terms.published}</p>
        <p className="mb-4">{terms.summary}</p>
        <p className="mb-5"><Link href={terms.url} target="_blank" className="underline underline-offset-2 hover:text-brand-red">Read the terms (opens in a new tab)</Link></p>
        <SelfForm run={acceptTerms} label="I agree" fields={{ audience: terms.audience, version: String(terms.version), ...(portalKey ? { _key: portalKey } : {}) }} />
      </div>
    </div>
  );
}

/** Details to fix: a blocking one stays until it is fixed; a warning can be set aside for 30 days. A detail with a
 *  field is fixed right here; the others link to their page. */
export function DataCheckPopup({ checks }: { checks: DataCheck[] }) {
  if (checks.length === 0) return null;
  const blocking = checks.some((c) => c.level === "blocking");
  return (
    <aside className="bg-white border border-brand-grey-dark border-t-4 border-t-brand-red p-4 sm:p-5 mb-6 font-body min-w-0" aria-labelledby="data-pop-title" data-testid="data-checks">
      <h2 id="data-pop-title" className="font-subheading font-semibold uppercase tracking-wide mb-1">{blocking ? "Details needed before work can go on" : "A few details to check"}</h2>
      <ul className="flex flex-col divide-y divide-brand-grey-dark">
        {checks.map((c) => (
          <li key={c.code} className="py-3 min-w-0" data-level={c.level}>
            <p className="font-semibold">{c.title}{c.level === "blocking" && <span className="ml-2 text-xs uppercase tracking-widest text-brand-red">Needed</span>}</p>
            <p className="text-sm mb-2">{c.text}</p>
            {c.field ? (
              <SelfForm run={dataFix} label="Save" className="flex flex-wrap items-end gap-3" fields={{ code: c.code }}>
                <label className="min-w-0">{c.label}<br /><input name="value" defaultValue={c.value ?? ""} required inputMode={c.field === "phone" ? "tel" : undefined} autoComplete={c.field === "phone" ? "tel" : c.field === "postal_code" ? "postal-code" : c.field === "name" ? "name" : undefined}
                  className="h-11 px-3 border border-brand-grey-dark bg-white w-full sm:w-64" /></label>
              </SelfForm>
            ) : c.href ? <Link href={c.href} className="underline underline-offset-2 hover:text-brand-red inline-flex items-center min-h-11">Open the page to fix it</Link> : null}
            {c.level === "warning" && <div className="mt-2"><SelfForm run={dataFix} label="Remind me in 30 days" tone="plain" className="flex flex-wrap items-center gap-3" fields={{ code: c.code, what: "later", value: c.value ?? "" }} /></div>}
          </li>
        ))}
      </ul>
    </aside>
  );
}
