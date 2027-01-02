import { PostalInput } from "@/features/forms/PostalInput";
import { forStore } from "@/server/store-meta";
import type { Metadata } from "next";
import Link from "next/link";
import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { cad, day } from "@/features/orders/OrderSummary";
import { ActionForm } from "@/features/investors/ActionForm";
import { call } from "@/server/db";
import { requireCustomer } from "@/server/session";
import { privateMeta } from "@/lib/pages";
import { longDay } from "@/lib/clock";
import { rewardsBirthday, rewardsCancel, rewardsRedeem } from "@/server/rewards-actions";
import { redeemKit } from "@/server/r48-actions";
import { SelfForm } from "@/features/r48/SelfForm";

export function generateMetadata(): Promise<Metadata> { return forStore(privateMeta("Your rewards")); }
export const dynamic = "force-dynamic";

interface Tier { code: string; name: string; min_points: number; perks: string[]; occasion_pct: number }
interface Rewards {
  on: boolean; balance: number; points_12m: number; tier: Tier; next: { name: string; needs: number } | null;
  occasion: { pct: number; why: string; name: string } | null; ladder: Tier[]; ways: Array<{ label: string; points: number }>;
  rules: { cents_per_100: number; min_redeem: number; code_days: number; expire_months: number; birthday_window_days: number; holiday_window_days: number };
  birthday: string | null; codes: Array<{ code: string; value_cents: number; used: boolean; expires_at: string }>; history: Array<{ kind: string; points: number; label: string; at: string }>;
}
interface Kits { kits: Array<{ code: string; name: string; description: string; points: number }>; requests: Array<{ name: string; status: string; at: string }>; address: { line1?: string; city?: string; province?: string; postal_code?: string } | null }
interface Referral { on: boolean; code: string; friend_cents: number; min_subtotal_cents: number; points: number; invited: number; earned_points: number; waiting: number }
const input = "h-11 px-3 border border-brand-grey-dark font-body text-sm bg-white";

// Zillions Rewards: the customer's tier, points, codes and history; points become a code for checkout. Platinum and
// Black get a discount on orders placed around their birthday or an Ontario holiday (the bigger discount wins).
export default async function AccountRewards() {
  const me = await requireCustomer("/account/rewards");
  const [r, kits, ref] = await Promise.all([call<Rewards>("customer_rewards", me.id), call<Kits>("customer_reward_kits", me.id), call<Referral>("customer_referral", me.id)]);
  const open = r.codes.filter((c) => !c.used && new Date(c.expires_at) > new Date());
  return (
    <StorefrontLayout>
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <p className="label-red mb-2">{me.email}</p>
        <h1 className="font-display text-5xl tracking-widest mb-4">Zillions Rewards</h1>
        {!r.on && <p className="font-body mb-6" role="status">Rewards are paused. Your points are kept.</p>}
        <p className="font-body mb-2 text-lg"><strong>{r.tier.name}</strong>, {r.balance.toLocaleString("en-CA")} points to use.</p>
        <p className="font-body mb-6">{r.next ? `${r.next.needs.toLocaleString("en-CA")} more points in 12 months to reach ${r.next.name}.` : "You are in our top tier. Thank you."}</p>
        {r.occasion && <p className="font-body mb-6 border border-brand-red p-4" role="status">It is {r.occasion.name === "your birthday" ? "your birthday week" : `${r.occasion.name} week`}: orders you place now get {r.occasion.pct}% off the products at checkout while you are signed in.</p>}

        <section className="mb-8"><h2 className="font-subheading font-semibold uppercase tracking-wide mb-3">Use your points</h2>
          <p className="font-body text-sm mb-3">{r.rules.min_redeem} points or more, in hundreds. 100 points take {cad(r.rules.cents_per_100)} off an order. The code is yours for {r.rules.code_days} days; enter it at checkout.</p>
          {r.balance < r.rules.min_redeem ? <p className="font-body text-sm" role="status">You have {r.balance.toLocaleString("en-CA")}. {(r.rules.min_redeem - r.balance).toLocaleString("en-CA")} to go.</p> : <ActionForm run={rewardsRedeem} label="Make a code"><label>Points<br /><input name="points" inputMode="numeric" required defaultValue={Math.floor(r.balance / 100) * 100} className={`${input} w-32`} /></label></ActionForm>}
          {open.length > 0 && <ul className="mt-4 flex flex-col gap-2 font-body text-sm">{open.map((c) => <li key={c.code} className="flex flex-wrap items-center gap-3"><strong>{c.code}</strong> {cad(c.value_cents)} off, until {day(c.expires_at)}
            <ActionForm run={rewardsCancel} label="Give it back" tone="plain"><input type="hidden" name="code" value={c.code} /></ActionForm></li>)}</ul>}
        </section>

        {ref.on && <section className="mb-8" data-testid="friend-code"><h2 className="font-subheading font-semibold uppercase tracking-wide mb-3">Invite a friend</h2>
          <p className="font-body text-sm mb-3">Share your code. A friend who types it at checkout takes {cad(ref.friend_cents)} off a first order of {cad(ref.min_subtotal_cents)} or more. When that order is delivered you earn {ref.points.toLocaleString("en-CA")} points.</p>
          <p className="font-body mb-2"><strong className="font-display text-3xl tracking-widest">{ref.code}</strong></p>
          <p className="font-body text-sm">{ref.invited === 0 ? "No friends have used it yet." : `${ref.invited} ${ref.invited === 1 ? "friend has" : "friends have"} used it. ${ref.earned_points.toLocaleString("en-CA")} points earned${ref.waiting ? `, ${ref.waiting} waiting for delivery` : ""}.`}</p>
        </section>}

        <section className="mb-8" data-testid="reward-kits"><h2 className="font-subheading font-semibold uppercase tracking-wide mb-3">Merch kits</h2>
          <p className="font-body text-sm mb-3">Turn points into Zillions merch, mailed to you in Canada. One button: the points come off and we pack it.</p>
          <ul className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">{kits.kits.map((k) => <li key={k.code} className="border border-brand-grey-dark p-4 font-body text-sm"><p className="font-subheading font-semibold uppercase">{k.name}</p><p>{k.description}</p><p className="mt-1"><strong>{k.points.toLocaleString("en-CA")} points</strong>{k.points > r.balance ? `, ${(k.points - r.balance).toLocaleString("en-CA")} to go` : ""}</p></li>)}</ul>
          {kits.kits.some((k) => k.points <= r.balance) ? (
            <SelfForm run={redeemKit} label="Send me this kit" className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label>Kit<br /><select name="kit" className={`${input} w-full`}>{kits.kits.filter((k) => k.points <= r.balance).map((k) => <option key={k.code} value={k.code}>{k.name} ({k.points.toLocaleString("en-CA")} points)</option>)}</select></label>
              <label>Size, for clothing<br /><select name="size" className={`${input} w-full`} defaultValue="">{["", "S", "M", "L", "XL", "2XL"].map((z) => <option key={z} value={z}>{z || "Not clothing"}</option>)}</select></label>
              <label>Street address<br /><input name="line1" required autoComplete="address-line1" defaultValue={kits.address?.line1 ?? ""} className={`${input} w-full`} /></label>
              <label>Postal code<br /><PostalInput required autoComplete="postal-code" autoCapitalize="characters" defaultValue={kits.address?.postal_code ?? ""} className={`${input} w-full`} /></label>
              <label>City<br /><input name="city" required autoComplete="address-level2" defaultValue={kits.address?.city ?? ""} className={`${input} w-full`} /></label>
              <label>Province<br /><input name="province" required maxLength={2} autoComplete="address-level1" autoCapitalize="characters" defaultValue={kits.address?.province ?? ""} className={`${input} w-full`} /></label>
            </SelfForm>
          ) : <p className="font-body text-sm">Keep earning: the first kit is yours at {(kits.kits.length ? Math.min(...kits.kits.map((k) => k.points)) : 0).toLocaleString("en-CA")} points.</p>}
          {kits.requests.length > 0 && <ul className="font-body text-sm mt-3">{kits.requests.map((q, i) => <li key={i}>{day(q.at)}: {q.name}, {q.status === "sent" ? "mailed" : "being packed"}</li>)}</ul>}
        </section>

        <section className="mb-8"><h2 className="font-subheading font-semibold uppercase tracking-wide mb-3">Your birthday</h2>
          {r.birthday ? <p className="font-body text-sm">On file: {longDay(r.birthday).replace(/,.*$/, "")}. You get birthday points on the day{r.ladder.some((t) => t.occasion_pct > 0) ? `, and Platinum and Black get a discount on orders within ${r.rules.birthday_window_days} days of it` : ""}.</p>
            : <ActionForm run={rewardsBirthday} label="Save my birthday"><label>Date of birth<br /><input type="date" name="birthday" required className={input} /></label></ActionForm>}
        </section>

        <section className="mb-8"><h2 className="font-subheading font-semibold uppercase tracking-wide mb-3">Tiers</h2>
          <p className="font-body text-sm mb-3">Your tier counts the points earned in the last 12 months. Using points never lowers it. The birthday and holiday discounts never add up with each other or with a promo code: the bigger one is used.</p>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">{r.ladder.map((t) => <li key={t.code} className={`border p-4 ${t.code === r.tier.code ? "border-brand-red" : "border-brand-grey-dark"}`}>
            <p className="font-subheading font-semibold uppercase">{t.name}{t.code === r.tier.code ? " (you)" : ""}</p><p className="font-body text-sm">{t.min_points.toLocaleString("en-CA")} points in 12 months</p>
            <ul className="font-body text-sm list-disc pl-5 mt-2">{t.perks.map((p) => <li key={p}>{p}</li>)}</ul></li>)}</ul>
          <p className="font-body text-sm mt-3">More ways to earn: {r.ways.map((w) => `${w.label.toLowerCase()} (${w.points} points)`).join(", ")}. Points end after {r.rules.expire_months} months without an order; we email you a month before.</p>
        </section>

        <section><h2 className="font-subheading font-semibold uppercase tracking-wide mb-3">History</h2>
          {r.history.length === 0 ? <p className="font-body text-sm">No points yet. Every delivered order earns a point a dollar of products.</p>
            : <ul className="font-body text-sm flex flex-col gap-1">{r.history.map((h, i) => <li key={i}>{day(h.at)}: {h.label}, {h.points > 0 ? "+" : ""}{h.points.toLocaleString("en-CA")}</li>)}</ul>}
          <p className="font-body text-sm mt-6"><Link href="/account/orders" className="underline hover:text-brand-red">Your orders</Link></p>
        </section>
      </div>
    </StorefrontLayout>
  );
}
