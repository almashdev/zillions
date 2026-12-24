"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { post } from "@/features/orders/order-call";

const act = "inline-flex items-center min-h-11 py-2 underline hover:text-brand-red font-body text-sm";

/** One line of a quote: let the team fill in the sizes by link, or open the list that is already running. */
export function QuoteSizes({ token, line, what, list }: { token: string; line: number; what: string; list: { manage: string; pieces: number; target: number } | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState("");
  if (list) return <Link href={`/sizes/manage/${list.manage}`} className={act}>Team sizes: {list.pieces} of {list.target} in<span className="sr-only"> for {what}</span></Link>;
  async function start() {
    setBusy(true); setMsg("");
    const r = await post<{ manage_token: string }>("/api/sizes/make", { quote: token, line });
    if (r.ok && r.manage_token) { router.push(`/sizes/manage/${r.manage_token}`); return; }
    setBusy(false); setMsg(r.message ?? "That did not go through. Try again.");
  }
  return <><button type="button" disabled={busy} title={busy ? "One moment: this is still working." : undefined} onClick={() => void start()} className={`${act} disabled:opacity-60`}>{busy ? "Making the link" : "Collect sizes from your team"}<span className="sr-only"> for {what}</span></button>
    {msg && <p role="alert" className="font-body text-sm text-brand-red">{msg}</p>}</>;
}
