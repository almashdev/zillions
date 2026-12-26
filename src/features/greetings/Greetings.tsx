"use client";

import { useActionState } from "react";
import { Said } from "@almash/kit/ui/said";
import { GreetingsAdmin, type GreetingList } from "@almash/kit/greetings";
import { GREETING_NO_ADDRESS } from "@/lib/promo";
import { doorAction, type ActionState } from "@/server/staff-actions";

export type GreetingView = GreetingList & { address_ok: boolean };

/** Admin, Promos, Holiday greetings (0159): the kit's list, saved through the staff door. */
export function Greetings({ data }: { data: GreetingView }) {
  const [state, run] = useActionState(doorAction, { ok: true, message: "" } as ActionState);
  const save = (f: FormData) => { f.set("_action", "greeting_save"); run(f); };
  return (
    <div className="zil-greetings bg-white border border-brand-grey-dark p-5 font-body text-sm">
      {!data.address_ok && <p className="mb-4 text-brand-red font-semibold">{GREETING_NO_ADDRESS}</p>}
      {state.ok ? <Said text={state.message} at={state} className="mb-4 text-green-800" /> : state.message && <p role="alert" className="mb-4 text-brand-red">{state.message}</p>}
      <GreetingsAdmin data={data} save={save} />
    </div>
  );
}
