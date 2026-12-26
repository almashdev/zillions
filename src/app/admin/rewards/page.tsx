import Link from "next/link";
import { Act } from "@/features/staff/Act";
import { Card, PageHead } from "@/features/staff/kit";
import { needStaff, read, when } from "@/features/staff/need";
import { Listed } from "@almash/kit/list/listed";

export const metadata = { title: "Rewards" };
export const dynamic = "force-dynamic";
interface Tier { code: string; name: string; min_points: number; occasion_pct: number; perks: string[] }
interface View {
  tiers: Tier[]; actions: Array<{ code: string; label: string; points: number; on_off: boolean }>;
  members: Array<{ id: string; name: string | null; email: string; balance: number; points_12m: number; tier: string }>;
  recent: Array<{ name: string | null; email: string; kind: string; points: number; label: string; at: string; by: string | null }>;
}
const input = "h-11 px-3 border border-brand-grey-dark font-body text-sm bg-white";

// Zillions Rewards for Admin: the tiers (points and the birthday and holiday discount), the ways to earn, points added or
// taken with a reason, the members and the latest movements. The programme's numbers are the `rewards` setting.
export default async function AdminRewards() {
  const staff = await needStaff();
  const d = await read<View>(staff, "admin_read", "rewards");
  if (!d) return <p className="font-body">Rewards are for administrators.</p>;
  return (
    <>
      <PageHead title="Rewards" kicker="Admin" purpose="A point a dollar on delivered orders. A code and a birthday discount never add up." />
      <p className="font-body text-sm mb-4">Points per dollar, code value, windows and expiry are in <Link className="underline" href="/admin/settings">Settings</Link>, rewards.</p>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card title="Tiers">
          <div className="flex flex-col gap-4">{d.tiers.map((t) => (
            <Act key={t.code} action="rewards_do" label={`Save ${t.name}`} tone="plain" fields={{ what: "tier", code: t.code }} done="Saved.">
              <label className="font-body text-sm">Name<br /><input name="name" defaultValue={t.name} className={`${input} w-32`} /></label>
              <label className="font-body text-sm">Points in 12 months<br /><input name="min_points" inputMode="numeric" defaultValue={t.min_points} readOnly={t.code === "member"} className={`${input} w-28`} /></label>
              <label className="font-body text-sm">Birthday and holiday %<br /><input name="occasion_pct" inputMode="numeric" defaultValue={t.occasion_pct} className={`${input} w-20`} /></label>
              <label className="font-body text-sm basis-full">Perks (one a line)<br /><textarea name="perks" defaultValue={t.perks.join("\n")} rows={2} className="w-full border border-brand-grey-dark p-2 font-body text-sm" /></label>
            </Act>))}</div>
        </Card>
        <div className="flex flex-col gap-6">
          <Card title="Ways to earn">
            <div className="flex flex-col gap-3">{d.actions.map((a) => (
              <Act key={a.code} action="rewards_do" label="Save" tone="plain" fields={{ what: "action", code: a.code }} done="Saved.">
                <span className="font-body text-sm basis-full">{a.label}</span>
                <label className="font-body text-sm">Points<br /><input name="points" inputMode="numeric" defaultValue={a.points} className={`${input} w-24`} /></label>
                <label className="font-body text-sm flex items-center gap-2 h-11"><input type="checkbox" role="switch" className="switch" name="on" value="true" defaultChecked={a.on_off} /> On</label>
              </Act>))}</div>
          </Card>
          <Card title="Add or take points">
            <Act action="rewards_do" label="Save the points" fields={{ what: "adjust" }} done="Saved.">
              <label className="font-body text-sm">Customer email<br /><input name="email" type="email" required className={input} /></label>
              <label className="font-body text-sm">Points (minus to take)<br /><input name="points" inputMode="numeric" required className={`${input} w-28`} /></label>
              <label className="font-body text-sm basis-full">Reason (the customer sees it)<br /><input name="reason" required minLength={5} maxLength={160} className={`${input} w-full`} /></label>
            </Act>
          </Card>
        </div>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-6">
        <Card title="Members">
          <Listed id="reward-members" filters={["Tier"]} by={d.members.map((m) => ({ Name: m.name ?? m.email, Tier: m.tier }))}><ul className="font-body text-sm flex flex-col gap-1">{d.members.length === 0 ? <li>No points earned yet.</li> : d.members.map((m) => <li key={m.id}>{m.name ?? m.email} ({m.email}): {m.tier}, {m.balance.toLocaleString("en-CA")} to use, {m.points_12m.toLocaleString("en-CA")} in 12 months</li>)}</ul></Listed>
        </Card>
        <Card title="Latest movements">
          <Listed id="reward-points" by={d.recent.map((r) => ({ Name: r.name ?? r.email, When: when(r.at) }))}><ul className="font-body text-sm flex flex-col gap-1">{d.recent.length === 0 ? <li>Nothing yet.</li> : d.recent.map((r, i) => <li key={i}>{when(r.at)} {r.name ?? r.email}: {r.label}, {r.points > 0 ? "+" : ""}{r.points}{r.by ? ` (by ${r.by})` : ""}</li>)}</ul></Listed>
        </Card>
      </div>
    </>
  );
}
