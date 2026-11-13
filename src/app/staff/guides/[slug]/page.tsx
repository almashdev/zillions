import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHead } from "@/features/staff/kit";
import { needStaff } from "@/features/staff/need";
import { guidesFor } from "@/server/guides";

export const metadata = { title: "Guide" };
export default async function StaffGuide({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const staff = await needStaff();
  const g = guidesFor(staff.role).find((x) => x.slug === slug);
  if (!g) notFound();
  return (
    <>
      <p className="font-body text-sm mb-3"><Link href="/staff/guides" className="underline">All guides</Link></p>
      <PageHead title={g.title} kicker="Guide" />
      {/* the kit's renderer escapes the Markdown source; the files are part of the build, not typed by visitors */}
      <article className="guide bg-white border border-brand-grey-dark p-5" dangerouslySetInnerHTML={{ __html: g.html }} />
    </>
  );
}
