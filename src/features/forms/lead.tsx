"use client";
import { captureSent } from "@almash/kit/leads/capture";
import { botToken } from "./bot-check";

// Shared by every public form: send to /api/lead, and when the server says something is missing, show the list beside
// the Send button. Nothing typed is cleared on a refusal.
export interface LeadResult { ok: boolean; missing?: string[]; message?: string; estimate?: { low_cents: number; high_cents: number } | null }

export async function sendLead(payload: Record<string, unknown>): Promise<LeadResult> {
  try {
    const res = await fetch("/api/lead", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...payload, turnstile: await botToken("lead"), path: window.location.pathname }) });
    const data = (await res.json().catch(() => ({}))) as LeadResult;
    if (res.ok && data.ok !== false) captureSent(payload.kind === "supplier" ? "print_shop" : String(payload.kind));
    return { ...data, ok: res.ok && data.ok !== false, message: data.message ?? (res.ok ? undefined : "We could not send this. Try again in a minute.") };
  } catch {
    return { ok: false, message: "You seem to be offline. Check your connection and send again." };
  }
}

export function Problems({ result }: { result: LeadResult | null }) {
  if (!result || result.ok) return null;
  return (
    <div role="alert" className="border-l-4 border-brand-red bg-brand-grey px-4 py-3 font-body text-sm text-brand-black">
      {result.missing?.length ? (
        <>
          <p className="font-semibold">Before you send, please add:</p>
          <ul className="list-disc pl-5 mt-1">{result.missing.map((m) => <li key={m}>{m}</li>)}</ul>
        </>
      ) : (
        <p>{result.message}</p>
      )}
    </div>
  );
}
