"use client";

import { useActionState } from "react";
import { testPayAction } from "@/server/pay-link-actions";

/** The card form of the test adapter: no card is charged. */
export function TestPay({ token }: { token: string }) {
  const [state, run, pending] = useActionState(testPayAction, { ok: true });
  return (
    <form action={run} className="flex flex-wrap gap-3">
      <input type="hidden" name="token" value={token} />
      <p className="font-body text-sm basis-full">Test payment: no card is charged.</p>
      {!state.ok && <p role="alert" className="font-body text-sm basis-full text-brand-red">{state.message}</p>}
      <button data-bm="primary" name="outcome" value="pay" disabled={pending} title={pending ? "One moment: this is still working." : undefined} className="h-12 px-6 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm disabled:opacity-60">Pay</button>
      <button name="outcome" value="fail" disabled={pending} title={pending ? "One moment: this is still working." : undefined} className="h-12 px-6 border border-brand-black font-subheading font-semibold uppercase tracking-widest text-sm disabled:opacity-60">Decline</button>
    </form>
  );
}
