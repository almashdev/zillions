import Link from "next/link";
import { notFound } from "next/navigation";
import { StatementView, type Statement } from "@/features/shop/StatementView";
import { needStaff, read } from "@/features/staff/need";

export const metadata = { title: "Statement" };

// A print shop's statement for Finance and Admin: the same page the shop sees.
export default async function StaffShopStatement({ params }: { params: Promise<{ id: string; sid: string }> }) {
  const { id, sid } = await params;
  const staff = await needStaff();
  if (staff.role !== "admin" && staff.role !== "finance") notFound();
  const s = /^[0-9a-f-]{36}$/.test(sid) ? await read<Statement>(staff, "staff_read", "shop_statement", { id: sid }) : null;
  if (!s) notFound();
  return <><p className="font-body text-sm mb-3 print:hidden"><Link href={`/staff/print-shops/${id}`} className="underline">Back to the shop</Link></p><StatementView s={s} /></>;
}
