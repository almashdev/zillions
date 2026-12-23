"use client";

import { useActionState } from "react";
import { channelKeyMake, type KeyState } from "@/server/money-actions";
import { Said } from "@almash/kit/ui/said";

const START: KeyState = { ok: true, message: "" };
/** Make a channel API key for a reseller: the key is shown once here and never stored, only its hash. */
export function ChannelKeyForm({ partnerId }: { partnerId: string }) {
  const [state, run, pending] = useActionState(channelKeyMake, START);
  return (
    <form action={run} className="flex flex-wrap items-end gap-3 font-body text-sm">
      <input type="hidden" name="partner_id" value={partnerId} />
      <label>Name of the key<br /><input name="label" required minLength={2} maxLength={60} className="h-11 px-3 border border-brand-grey-dark font-body text-sm bg-white mt-1" /></label>
      <button disabled={pending} title={pending ? 'One moment: this is still working.' : undefined} className="h-11 px-4 border border-brand-black font-subheading font-semibold uppercase tracking-widest text-xs disabled:opacity-60">{pending ? "Making" : "Make a key"}</button>
      {state.ok ? <Said text={state.message} at={state} className="basis-full text-green-800" /> : state.message && <p role="alert" className="basis-full text-brand-red">{state.message}</p>}
      {state.key && <p className="basis-full"><code className="break-all bg-brand-grey px-2 py-1" data-testid="channel-key">{state.key}</code></p>}
    </form>
  );
}
