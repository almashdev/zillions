"use client";

import { useActionState } from "react";
import { BankReceipts, type BankReceiptData } from "@almash/kit/payments/BankReceipts";
import { Said } from "@almash/kit/ui/said";
import { cad } from "@/features/orders/OrderSummary";
import { dayClock } from "@/lib/clock";
import { doorAction, type ActionState } from "@/server/staff-actions";

const START: ActionState = { ok: true, message: "" };
const plain = "min-h-11 px-4 inline-flex items-center border border-brand-black font-subheading font-semibold uppercase tracking-widest text-xs hover:border-brand-red hover:text-brand-red";

/** The bank's emails about e-Transfers: what waits for a person with the likely order chosen, and what was settled. Nothing is recorded by itself: a person accepts each one at the bank first. */
export function BankReceiptsCard({ data }: { data: BankReceiptData }) {
  const [state, run, pending] = useActionState(doorAction, START);
  const send = (action: string, done: string) => (f: FormData) => {
    f.set("_action", action); f.set("_done", done);
    if (f.get("do") === "record" && !window.confirm("Did you accept it, and is the money in the bank account?")) return;
    run(f);
  };
  return (
    <div aria-busy={pending}>
      <BankReceipts data={data} money={cad} time={dayClock} settle={send("bank_receipt_settle", "Saved.")} setSwitch={() => {}}
        look={{ box: "grid gap-4 font-body text-sm", bar: "flex flex-wrap items-center justify-between gap-3", list: "grid gap-4", row: "grid gap-2 border-t border-brand-grey-dark pt-4 min-w-0 break-words", title: "font-semibold", note: "text-brand-black/70", warn: "font-semibold text-brand-red",
          form: "flex flex-wrap items-end gap-2", field: "h-11 px-3 border border-brand-grey-dark bg-white max-w-full", main: "min-h-11 px-4 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-xs hover:bg-brand-red-dark", plain }} />
      {state.ok ? <Said text={state.message} at={state} className="font-body text-sm mt-3 text-green-800" /> : state.message && <p role="alert" className="font-body text-sm mt-3 text-brand-red">{state.message}</p>}
    </div>
  );
}
