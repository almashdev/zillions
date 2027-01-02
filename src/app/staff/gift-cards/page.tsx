import Link from "next/link";
import { Act } from "@/features/staff/Act";
import { Badge, PageHead } from "@/features/staff/kit";
import { needStaff, read, when } from "@/features/staff/need";
import { Listed } from "@almash/kit/list/listed";
import { GIFT_ACTS, GIFT_OFF, GIFT_PURPOSE, GIFT_RESEND, GIFT_SHOW, GIFT_VOID, giftBadge, giftDoes, giftLine, giftMore, giftNone, giftOwed, type GiftDesk } from "@/lib/gift-cards";

export const metadata = { title: "Gift cards" };
const input = "h-11 px-3 border border-brand-grey-dark font-body text-sm bg-white";

// Gift cards (0244), newest first: who asked, what was paid, what is left. Finance and Admin record the money and take a card back; Support can send a card again.
export default async function GiftCardsDesk({ searchParams }: { searchParams: Promise<{ on?: string; show?: string; q?: string }> }) {
  const staff = await needStaff(), sp = await searchParams, q = (sp.q ?? "").slice(0, 100), show = sp.show === "all" ? "all" : "open";
  const d = await read<GiftDesk>(staff, "staff_read", "gift_cards", { on: sp.on ?? "", show, q });
  if (!d) return <PageHead title="Gift cards" purpose="This page is for Finance, Support and Admin." />;
  const mayPay = staff.role === "admin" || staff.role === "finance";
  return (
    <>
      <PageHead title="Gift cards" purpose={GIFT_PURPOSE} />
      {!d.enabled && <p className="font-body text-sm mb-4" data-testid="gift-off">{GIFT_OFF}{staff.role === "admin" && <> <Link href="/admin/settings" className="underline">Open Settings</Link></>}</p>}
      <p className="font-body mb-4" data-testid="gift-owed">{giftOwed(d)}</p>
      <div className="flex flex-wrap items-end gap-3 mb-4 font-body text-sm">
        <nav aria-label="Which cards" className="flex gap-2">{GIFT_SHOW.map(([v, label]) => <Link key={v} href={`/staff/gift-cards?show=${v}`} aria-current={!sp.on && !q && show === v ? "page" : undefined} className="inline-flex items-center min-h-11 px-4 border border-brand-black aria-[current]:bg-brand-black aria-[current]:text-white">{label}</Link>)}</nav>
        <form action="/staff/gift-cards" role="search" className="flex flex-wrap items-end gap-2">
          <label>Name, email, number or last letters<br /><input name="q" defaultValue={q} className={`${input} w-72 max-w-full`} /></label>
          <button data-bm="sm" className="h-11 px-4 border border-brand-black font-subheading font-semibold uppercase tracking-widest text-xs">Search</button>
        </form>
      </div>
      {d.rows.length === 0 ? <p className="adm-empty">{giftNone(!!q || !!sp.on, show)}</p> : <Listed id="gift-cards" order="newest" filters={[]}><ul className="flex flex-col gap-4" data-testid="gift-cards">{d.rows.map((r) => {
        const can = giftDoes(r, mayPay);
        return (
          <li key={r.id} id={r.id} className="bg-white border border-brand-grey-dark p-4 font-body text-sm scroll-mt-24 min-w-0">
            <p className="flex flex-wrap items-center gap-3 mb-1"><strong>{r.number}</strong><Badge s={r.trouble ? "error" : r.status === "waiting" ? "queued" : r.status === "active" ? "ok" : "declined"}>{giftBadge(r)}</Badge><span>{when(r.created_at)}</span></p>
            <p className="break-words">{giftLine(r)}</p>
            {giftMore(r).map((m) => <p key={m} className="break-words text-brand-black/80">{m}</p>)}
            <div className="flex flex-col gap-3 mt-3 empty:hidden">
              {can.paid && <details open={r.status === "waiting" && !!r.said_at}><summary className="underline cursor-pointer min-h-11 flex items-center">{GIFT_ACTS.paid}</summary>
                {r.answer && <p className="mb-2">Security answer to accept the e-Transfer: <strong>{r.answer}</strong></p>}
                <Act action="gift_card" label={GIFT_ACTS.paid} fields={{ id: r.id, do: "paid" }}>
                  <label>e-Transfer reference<br /><input name="reference" required minLength={3} maxLength={60} autoComplete="off" className={`${input} w-56 max-w-full`} /></label>
                  <label className="flex items-center gap-2 min-h-11 basis-full"><input type="checkbox" name="accepted" required className="w-5 h-5 shrink-0" />{GIFT_ACTS.accepted(r.cents)}</label></Act></details>}
              {can.resend && <Act action="gift_card" label={GIFT_ACTS.resend} tone="plain" fields={{ id: r.id, do: "resend" }} ask={GIFT_RESEND} />}
              {can.email && <details><summary className="underline cursor-pointer min-h-11 flex items-center">{GIFT_ACTS.email}</summary><Act action="gift_card" label={GIFT_ACTS.email} tone="plain" fields={{ id: r.id, do: "email" }} ask={r.sent_at ? GIFT_RESEND : undefined}>
                <label>Email of the person who gets it<br /><input name="email" type="email" required maxLength={200} autoComplete="off" className={`${input} w-72 max-w-full`} /></label></Act></details>}
              {can.cancel && <Act action="gift_card" label={GIFT_ACTS.cancel} tone="plain" fields={{ id: r.id, do: "cancel" }} ask={GIFT_ACTS.cancelAsk} />}
              {can.void && <details><summary className="underline cursor-pointer min-h-11 flex items-center">{GIFT_ACTS.void}</summary><Act action="gift_card" label={GIFT_ACTS.void} tone="plain" fields={{ id: r.id, do: "void" }} ask={GIFT_VOID}>
                <label className="basis-full">{GIFT_ACTS.why}<br /><input name="reason" required minLength={5} maxLength={300} className={`${input} w-full`} /></label>
                <label className="flex items-center gap-2 min-h-11 basis-full"><input type="checkbox" name="sent" required className="w-5 h-5 shrink-0" />{GIFT_ACTS.sent}</label></Act></details>}
            </div>
          </li>);
      })}</ul></Listed>}
    </>
  );
}
