import { Act } from "@/features/staff/Act";
import { Badge, PageHead } from "@/features/staff/kit";
import { needStaff, read, when } from "@/features/staff/need";
import { Listed } from "@almash/kit/list/listed";

export const metadata = { title: "Staff access" };
interface Row { id: string; name: string; role: string; owner: boolean; contractor: boolean; last_seen_at: string | null; suspended_at: string | null; suspend_reason: string | null; agreement_signed: boolean; academy_blocked: boolean; chats_done: boolean; asked: string | null }

// Admin: who has staff access and where each person is in onboarding (agreement, academy, work chats). Access pauses
// by itself after the set days without the portal; restore it here. Owners and Admins are never paused.
export default async function StaffAccess() {
  const staff = await needStaff();
  const v = await read<{ idle_days: number; rows: Row[] }>(staff, "admin_read", "staff_access");
  if (!v) return <PageHead title="Staff access" purpose="This page is for Admin." />;
  return (
    <>
      <PageHead title="Staff access" purpose={`Access pauses after ${v.idle_days} days without the portal. Restore it here.`} />
      <Listed id="staff-access" filters={["Role", "Access"]} by={v.rows.map((s) => ({ Person: s.name, Role: s.owner ? "Owner" : s.role, Access: s.suspended_at ? "Paused" : "Active", "Last seen": when(s.last_seen_at) }))}><div role="region" aria-label="Staff" tabIndex={0} className="overflow-x-auto bg-white border border-brand-grey-dark">
        <table className="w-full font-body text-sm" data-testid="staff-access">
          <caption className="sr-only">Staff, paused first</caption>
          <thead><tr className="text-left bg-brand-grey"><th scope="col" className="p-3">Person</th><th scope="col" className="p-3">Last seen</th><th scope="col" className="p-3">Onboarding</th><th scope="col" className="p-3">Access</th><th scope="col" className="p-3">Action</th></tr></thead>
          <tbody>
            {v.rows.map((s) => (
              <tr key={s.id} className="border-t border-brand-grey-dark align-top">
                <th data-l="Person" scope="row" className="p-3 text-left">{s.name}<span className="block font-normal capitalize">{s.owner ? "Owner" : s.role}{s.contractor ? ", contractor" : ""}</span></th>
                <td data-l="Last seen" className="p-3">{s.last_seen_at ? when(s.last_seen_at) : "Never signed in"}</td>
                <td data-l="Onboarding" className="p-3">Agreement: {s.agreement_signed ? "signed" : "not signed"}<br />Academy: {s.academy_blocked ? "not finished" : "done or not required"}<br />Work chats: {s.chats_done ? "done" : "not done"}</td>
                <td data-l="Access" className="p-3">{s.suspended_at ? <><Badge s="held">Paused</Badge><span className="block">{s.suspend_reason}</span>{s.asked && <span className="block mt-1">Asked back: {s.asked}</span>}</> : <Badge s="ok">Active</Badge>}</td>
                <td data-l="Action" className="p-3"><div className="flex flex-col gap-2">
                  {s.suspended_at ? <Act action="staff_access_do" label="Restore access" fields={{ what: "restore", id: s.id }} done="Restored. They get an email." />
                    : !s.owner && <Act action="staff_access_do" label="Pause" tone="plain" fields={{ what: "suspend", id: s.id }} done="Paused."><input name="reason" aria-label="Reason" placeholder="Reason" required minLength={5} className="h-11 px-3 border border-brand-grey-dark bg-white" /></Act>}
                  {!s.agreement_signed && <Act action="staff_access_do" label={s.contractor ? "Mark as employee" : "Mark as contractor"} tone="plain" fields={{ what: "contractor", id: s.id, contractor: s.contractor ? "" : "on" }} done="Saved." />}
                </div></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div></Listed>
    </>
  );
}
