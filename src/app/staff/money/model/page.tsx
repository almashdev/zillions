import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, PageHead } from "@/features/staff/kit";
import { needStaff, read } from "@/features/staff/need";
import { ActionForm } from "@/features/investors/ActionForm";
import { ModelSheets } from "@/features/investors/ModelSheets";
import { INPUT_FIELDS, readInputs, runModel } from "@/features/investors/model";
import { modelSaveAction } from "@/server/investor-actions";
import type { ModelData } from "@/server/investors";

export const metadata = { title: "Company model" };
export const dynamic = "force-dynamic";
const input = "h-11 px-3 border border-brand-grey-dark font-body text-sm bg-white w-36";

// The company model for Finance and Admin: actual months from the ledger accounts, the forecast from the assumptions,
// and the pro forma years, as on an investor's page. An Admin changes the assumptions; Excel downloads the same run.
export default async function ModelPage() {
  const staff = await needStaff();
  if (!["admin", "finance"].includes(staff.role)) notFound();
  const d = (await read<ModelData>(staff, "staff_read", "finance_model"))!;
  const inputs = readInputs(d.inputs);
  const model = runModel(d.actuals, inputs, d.investors);
  const val = (v: unknown) => (v === null || v === undefined ? "" : String(v));
  return (
    <>
      <PageHead title="Company model" purpose="Actual months from the company statement, then a five-year forecast from the assumptions, and the pro forma by year. Blank assumptions use the last complete month." />
      <p className="font-body text-sm mb-4 flex flex-wrap gap-4"><Link className="underline" href="/staff/money">Money</Link><a className="underline" download href="/staff/money/model/excel">Download the model (Excel)</a></p>
      <div className="flex flex-col gap-6">
        <Card title="Sheets"><ModelSheets model={model} /></Card>
        <Card title="Assumptions">
          {staff.role === "admin" ? <ActionForm run={modelSaveAction} label="Save the assumptions">
            {INPUT_FIELDS.map((f) => <label key={f.key}>{f.label}{f.hint ? ` (${f.hint})` : ""}<br /><input name={f.key} defaultValue={val(inputs[f.key])} className={input} /></label>)}
            {(["hires", "raises", "oneTime"] as const).map((k) => <label key={k} className="basis-full">{k === "hires" ? "Hires, like [{\"role\":\"Production\",\"monthly\":2500,\"start\":\"2027-04\"}]" : k === "raises" ? "Planned raises, like [{\"month\":\"2027-03\",\"amount\":25000}]" : "One-time costs, like [{\"label\":\"Press\",\"month\":\"2027-02\",\"amount\":8000}]"}<br />
              <textarea name={k} defaultValue={inputs[k].length ? JSON.stringify(inputs[k]) : ""} className="w-full h-20 px-3 py-2 border border-brand-grey-dark font-body text-sm bg-white" /></label>)}
          </ActionForm> : <ul className="font-body text-sm">{INPUT_FIELDS.map((f) => <li key={f.key}>{f.label}: {val(inputs[f.key]) || "from the actuals"}</li>)}</ul>}
        </Card>
      </div>
    </>
  );
}
