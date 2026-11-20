import { PageHead } from "@/features/staff/kit";
import { needStaff } from "@/features/staff/need";
import { NotifyChoices, type NotifyView } from "@/features/r48/NotifyChoices";
import { call } from "@/server/db";

export const metadata = { title: "Notifications" };

// Each staff member chooses the emails sent to their own address. Alerts in the portal always come; emails about
// access, site health and money cannot be switched off.
export default async function StaffNotifications() {
  const staff = await needStaff();
  const view = await call<NotifyView>("staff_notify", staff.id);
  return (<><PageHead title="Notifications" purpose="The emails sent to your own address. Alerts in the portal always come. Emails about your access, site health and money stay on." /><NotifyChoices view={view} as="staff" /></>);
}
