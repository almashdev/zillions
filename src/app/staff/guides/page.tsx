import Link from "next/link";
import { PageHead } from "@/features/staff/kit";
import { needStaff } from "@/features/staff/need";
import { guidesFor } from "@/server/guides";

export const metadata = { title: "Guides" };
export default async function StaffGuides() {
  const staff = await needStaff();
  const list = guidesFor(staff.role);
  return (
    <>
      <PageHead title="Guides" purpose="Step by step help for each part of the portal." />
      {list.length === 0 ? <p className="ad-empty">There are no guides yet.</p> : (
        <ul className="flex flex-col gap-2 max-w-2xl">{list.map((g) => <li key={g.slug}><Link href={`/staff/guides/${g.slug}`} className="block bg-white border border-brand-grey-dark p-4 hover:border-brand-red font-subheading font-semibold">{g.title}</Link></li>)}</ul>
      )}
    </>
  );
}
