"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { botToken } from "@/features/forms/bot-check";
import { post } from "@/features/orders/order-call";
import { giftMoney, type GiftShop } from "@/lib/gift-cards";

const field = "mt-1 w-full h-12 px-3 border border-brand-grey-dark bg-white font-body text-base";
const choice = "inline-flex items-center gap-2 min-h-11 px-4 border border-brand-grey-dark has-[:checked]:border-brand-red has-[:checked]:bg-brand-grey cursor-pointer";

/** Ask for a gift card: the amount, who gets it, and where the receipt goes. Nothing is charged here: the next page shows how to pay. */
export function GiftBuy({ shop, today, last, known }: { shop: GiftShop; today: string; last: string; known: { name: string; email: string } | null }) {
  const router = useRouter();
  const [f, setF] = useState({ dollars: String((shop.amounts_cents[0] ?? shop.min_cents) / 100), own: "", for: "other", for_name: "", for_email: "", message: "", send_on: "", name: known?.name ?? "", email: known?.email ?? "" });
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  async function send(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setMsg(null);
    const { own, ...rest } = f;
    const r = await post<{ token: string }>("/api/gift-cards/ask", { ...rest, dollars: f.dollars === "own" ? own.trim() : f.dollars, turnstile: await botToken("gift_card") });
    if (r.ok && r.token) { router.push(`/gift-cards/${r.token}`); return; }
    setBusy(false); setMsg(r.message ?? "That did not go through. Try again.");
  }
  return (
    <form noValidate onSubmit={(e) => void send(e)} className="flex flex-col gap-6 font-body" data-testid="gift-buy">
      <fieldset><legend className="font-semibold mb-2">How much is on it? (CAD)</legend>
        <div className="flex flex-wrap gap-2">
          {shop.amounts_cents.map((c) => <label key={c} className={choice}><input type="radio" name="dollars" value={c / 100} checked={f.dollars === String(c / 100)} onChange={set("dollars")} className="w-5 h-5" />{giftMoney(c)}</label>)}
          <label className={choice}><input type="radio" name="dollars" value="own" checked={f.dollars === "own"} onChange={set("dollars")} className="w-5 h-5" />Another amount</label>
        </div>
        {f.dollars === "own" && <label className="block mt-3 text-sm max-w-xs">Amount in whole dollars, {giftMoney(shop.min_cents)} to {giftMoney(shop.max_cents)}<input value={f.own} onChange={set("own")} inputMode="numeric" autoComplete="off" maxLength={5} className={field} /></label>}
      </fieldset>
      <fieldset><legend className="font-semibold mb-2">Who is it for?</legend>
        <div className="flex flex-wrap gap-2">
          <label className={choice}><input type="radio" name="for" value="other" checked={f.for === "other"} onChange={set("for")} className="w-5 h-5" />Someone else</label>
          <label className={choice}><input type="radio" name="for" value="me" checked={f.for === "me"} onChange={set("for")} className="w-5 h-5" />Me</label>
        </div>
        {f.for === "other" && <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
          <label className="text-sm">Their name<input name="for_name" value={f.for_name} onChange={set("for_name")} autoComplete="off" maxLength={100} className={field} /></label>
          <label className="text-sm">Their email<input name="for_email" type="email" value={f.for_email} onChange={set("for_email")} autoComplete="off" maxLength={200} className={field} /></label>
          <label className="text-sm sm:col-span-2">A message in the email (optional)<textarea name="message" value={f.message} onChange={set("message")} rows={3} maxLength={300} className="mt-1 w-full px-3 py-2 border border-brand-grey-dark bg-white text-base" /></label>
          <label className="text-sm">Send it on (optional)<input name="send_on" type="date" min={today} max={last} value={f.send_on} onChange={set("send_on")} className={field} /></label>
          <p className="text-sm sm:self-end sm:pb-3">Leave the day empty and it goes out when your payment is in.</p>
        </div>}
      </fieldset>
      <fieldset><legend className="font-semibold mb-2">You</legend>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="text-sm">Your name<input name="name" value={f.name} onChange={set("name")} autoComplete="name" maxLength={100} className={field} /></label>
          <label className="text-sm">Your email<input name="email" type="email" value={f.email} onChange={set("email")} autoComplete="email" maxLength={200} className={field} /></label>
        </div>
      </fieldset>
      <div>
        {msg && <p role="alert" className="text-brand-red mb-3">{msg}</p>}
        <button data-bm="primary" disabled={busy} title={busy ? "One moment: this is still working." : undefined} className="h-12 px-6 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red-dark disabled:opacity-60">{busy ? "Saving" : "See how to pay"}</button>
        <p className="text-sm mt-3">You pay by Interac e-Transfer. Nothing is charged when you press the button.</p>
      </div>
    </form>
  );
}
