"use client";

import { useEffect, useState } from "react";
import { leadAnswering } from "@/server/staff-actions";

const EVERY = 3 * 60_000;
/** While somebody writes in a box inside [data-answers], the lead is theirs to answer (0234): colleagues see it and nobody answers twice.
 *  Said at the first letter and again every three minutes of writing. */
export function Answering({ id }: { id: string }) {
  const [said, setSaid] = useState("");
  useEffect(() => {
    let last = 0;
    const on = async (e: Event) => {
      if (!(e.target as Element | null)?.closest?.("[data-answers]") || Date.now() - last < EVERY) return;
      last = Date.now();
      const r = await leadAnswering(id).catch(() => null);
      setSaid(r && !r.ok ? r.message : "");
    };
    document.addEventListener("input", on);
    return () => document.removeEventListener("input", on);
  }, [id]);
  return said ? <p role="alert" className="font-body bg-white border border-brand-grey-dark border-l-4 border-l-brand-red p-4 mb-6">{said}</p> : null;
}
