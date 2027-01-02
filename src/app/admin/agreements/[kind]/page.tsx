import Link from "next/link";
import { notFound } from "next/navigation";
import { Act } from "@/features/staff/Act";
import { AgreementText } from "@/features/staff/AgreementText";
import { Card, PageHead } from "@/features/staff/kit";
import { needStaff, read, when, whenEnd } from "@/features/staff/need";
import { fieldsWrong, sampleBlocks, token, type AgreementPage } from "@/features/staff/agreements";
import { AgreementBlocks } from "@/features/shop/AgreementBlocks";
import { longDay } from "@/lib/clock";

export const metadata = { title: "Agreement" };
const input = "h-11 px-3 border border-brand-grey-dark font-body text-sm bg-white";

// One agreement: the draft, how it reads with a made-up signer, and every version that was published.
export default async function Agreement({ params }: { params: Promise<{ kind: string }> }) {
  const { kind } = await params;
  const staff = await needStaff();
  if (!/^[a-z_]{3,40}$/.test(kind)) notFound();
  if (staff.role !== "admin") return <PageHead title="Agreement" purpose="This page is for Admin." />;
  const a = await read<AgreementPage>(staff, "admin_read", "agreement", { kind });
  if (!a) notFound();
  const now = a.versions[0]!, d = a.draft, shop = a.shops !== null, wrong = d && fieldsWrong(a.fields, d.body), blocks = d && sampleBlocks(a.fields, d.body);
  const same = d?.body === now.body && d?.title === now.title, by = d?.sign_by ?? a.first_day;
  return (
    <>
      <p className="font-body text-sm mb-3"><Link href="/admin/agreements" className="underline">Agreements and fees</Link></p>
      <PageHead title={now.title} kicker={`Version ${now.version} is in use`} purpose={`${a.about} What is signed never changes.`} />
      {!!a.waiting?.length && <Card title="Not signed yet"><ul className="font-body text-sm flex flex-col gap-1">{a.waiting.map((w) => <li key={w.shop_id}><Link href={`/staff/print-shops/${w.shop_id}#agreement`} className="underline">{w.name}</Link>, {w.late ? <strong className="text-brand-red">was due {longDay(w.sign_by)}</strong> : `by ${longDay(w.sign_by)}`}</li>)}</ul></Card>}
      <div className="mt-6"><Card title={d ? "Draft" : "Write the next version"} testId="agreement-draft">
        {d && <p className="font-body text-sm mb-3">Saved {when(d.saved_at)}{d.saved_by ? ` by ${d.saved_by}` : ""}. Nobody sees it until you publish it.</p>}
        <Act action="agreement_act" label="Save the draft" tone={d ? "plain" : "red"} fields={{ kind, do: "save" }} done="Saved.">
          <label className="font-body text-sm basis-full">Title<br /><input name="title" required minLength={3} maxLength={160} defaultValue={d?.title ?? now.title} className={`${input} w-full`} /></label>
          <AgreementText key={d?.seal ?? now.version} name="body" fields={a.fields} value={d?.body ?? now.body} />
          <label className="font-body text-sm basis-full">{shop ? "What changed, in a sentence or two (each shop reads it)" : "What changed (for the list below, optional)"}<br /><textarea name="summary" maxLength={600} rows={2} defaultValue={d?.summary ?? ""} className={`${input} h-20 py-2 w-full`} /></label>
          {shop && <label className="font-body text-sm">Shops sign by<br /><input type="date" name="sign_by" min={a.first_day} defaultValue={by} className={input} /></label>}
        </Act>
        {d && <div className="mt-3"><Act action="agreement_act" label="Throw the draft away" tone="plain" fields={{ kind, do: "discard" }} done="Gone." ask="Throw this draft away? The published text stays." /></div>}
      </Card></div>
      {d && <section className="mt-8" aria-labelledby="preview-h" data-testid="agreement-preview">
        <h2 id="preview-h" className="text-2xl mb-1">How it reads</h2>
        <p className="font-body text-sm mb-3">With a made-up signer: {a.fields.map((f) => f.label.toLowerCase()).join(", ")} come from the real one.</p>
        {blocks ? <AgreementBlocks blocks={blocks} /> : <p role="alert" className="font-body text-brand-red mb-4">It cannot be shown: {wrong!.unknown.map(token).join(", ")} is no field of this agreement.</p>}
        {same ? <p className="font-body">The draft is the same as the published text.</p> : wrong && (wrong.missing.length || wrong.unknown.length) ? <p role="alert" className="font-body text-brand-red">Before you publish, put back: {[...wrong.missing.map((f) => token(f.name)), ...wrong.unknown.map((u) => `${token(u)} (no such field)`)].join(", ")}.</p> : (
          <Card title="Publish it" tone="next">
            <p className="font-body text-sm mb-3">{shop ? (a.shops!.length ? `${a.shops!.length} ${a.shops!.length === 1 ? "shop" : "shops"} signed before and ${a.shops!.length === 1 ? "is" : "are"} asked by email to sign by ${longDay(by)}: ${a.shops!.join(", ")}. What they signed holds until then, and no job stops.` : "No shop has signed one yet, so nobody is emailed.") : "The next one sent uses it. What is open or signed keeps its own text."}</p>
            <Act action="agreement_act" label={`Publish version ${now.version + 1}`} fields={{ kind, do: "publish", seal: d.seal }} done="Published." ask={shop && a.shops!.length ? `Publish it and email ${a.shops!.length} ${a.shops!.length === 1 ? "shop" : "shops"} now?` : "Publish this text?"} />
          </Card>)}
      </section>}
      <h2 className="text-2xl mt-8 mb-3">Versions</h2>
      <ul className="bg-white border border-brand-grey-dark divide-y divide-brand-grey-dark" data-testid="agreement-versions">{a.versions.map((v) => (
        <li key={v.version} className="p-4 font-body text-sm"><details><summary><span><strong>Version {v.version}</strong>, {v.published_by ? `${when(v.published_at)}, ${v.published_by}.` : whenEnd(v.published_at)} Signed {v.signed} {v.signed === 1 ? "time" : "times"}</span></summary>
          <p className="my-3">{v.summary ?? ""} Published {whenEnd(v.published_at)}</p><pre className="whitespace-pre-wrap break-words font-body text-sm border border-brand-grey-dark p-4">{v.body}</pre></details></li>))}</ul>
    </>
  );
}
