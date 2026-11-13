import { redirect } from "next/navigation";
import { currentStaff } from "@/server/session";
import StaffLayout from "../staff/layout";

export const metadata = { title: { default: "Admin", template: "%s | Zillions admin" }, robots: { index: false, follow: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const staff = await currentStaff();
  if (staff && staff.role !== "admin") redirect("/staff");
  return <StaffLayout>{children}</StaffLayout>;
}
