import Link from "next/link";
import { Act } from "@/features/staff/Act";
import { Live } from "@/features/staff/Live";
import { needStaff, read, when } from "@/features/staff/need";
import { Badge, PageHead, Tiles } from "@/features/staff/kit";
import { Listed } from "@almash/kit/list/listed";

export const metadata = { title: "Reviews" };
interface Row { id: string; rating: number; comment: string | null; name: string; status: string; created_at: string; order_id: string; order_number: string }
const FILTERS = ["", "new", "published", "hidden"];

// Reviews customers left after delivery. Nothing is public until Sales or an Admin publishes it.
export default async function StaffReviews({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const staff = await needStaff();
  const sp = await searchParams;
  const status = FILTERS.includes(sp.status ?? "") ? (sp.status ?? "") : "";
  const d = (await read<{ new: number; average: number | null; rows: Row[] }>(staff, "staff_read", "reviews", { status }))!;
  return (
    <>
      <Live topics={["reviews"]} />
      <PageHead title="Reviews" purpose="Newest first. Publish the good ones." />
      <Tiles items={[{ k: "Waiting for a decision", v: String(d.new), href: "/staff/reviews?status=new", warn: d.new > 0 }, { k: "Average of published", v: d.average ? String(d.average) : "None yet", href: "/staff/reviews?status=published" }]} />
      <nav aria-label="Review status" className="flex flex-wrap gap-2 mb-4 font-subheading text-xs uppercase tracking-widest">
        {FILTERS.map((f) => <Link key={f} href={f ? `/staff/reviews?status=${f}` : "/staff/reviews"} aria-current={f === status ? "page" : undefined} className={`px-3 py-2 border ${f === status ? "bg-brand-black text-white" : "bg-white"}`}>{f || "all"}</Link>)}
      </nav>
      {d.rows.length === 0 ? <p className="font-body bg-white border border-brand-grey-dark p-4">No reviews here yet.</p> : (
        <Listed id="reviews" filters={["Rating"]} by={d.rows.map((r) => ({ Name: r.name, Rating: `${r.rating} of 5`, Received: when(r.created_at) }))}><ul className="flex flex-col gap-3">
          {d.rows.map((r) => (
            <li key={r.id} className="bg-white border border-brand-grey-dark p-4 flex flex-col gap-2">
              <p className="font-subheading font-semibold">{r.rating} of 5 stars <Badge s={r.status} /> <Link href={`/staff/orders/${r.order_id}`} className="underline font-normal text-sm ml-2">Order {r.order_number}</Link></p>
              {r.comment && <p className="font-body whitespace-pre-wrap break-words">{r.comment}</p>}
              <p className="font-body text-sm text-brand-black/80">{r.name}, {when(r.created_at)}</p>
              <div className="flex flex-wrap gap-2">
                {r.status !== "published" && <Act action="review_set" label="Publish" fields={{ id: r.id, status: "published" }} done="Published." />}
                {r.status !== "hidden" && <Act action="review_set" label="Hide" tone="plain" fields={{ id: r.id, status: "hidden" }} done="Hidden." />}
              </div>
            </li>
          ))}
        </ul></Listed>
      )}
    </>
  );
}
