import Link from "next/link";
import { TextBox } from "@/features/staff/TextBox";
import { notFound } from "next/navigation";
import { Act } from "@/features/staff/Act";
import { Live } from "@/features/staff/Live";
import { needStaff, read, when } from "@/features/staff/need";
import { OrderSummary, STATUS_LABEL } from "@/features/orders/OrderSummary";
import type { Order } from "@/types/database";

export const metadata = { title: "Order" };
type Detail = Order & { customer_phone: string | null; next: string[]; events: Array<{ at: string; kind: string; to: string | null; note: string | null; by: string | null }> };
const input = "h-11 px-3 border border-brand-grey-dark font-body text-sm bg-white";

export default async function StaffOrder({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const staff = await needStaff();
  const o = /^[0-9a-f-]{36}$/.test(id) ? await read<Detail>(staff, "staff_read", "order", { id }) : null;
  if (!o) notFound();
  const mayMove = staff.role === "admin" || staff.role === "production";
  return (
    <>
      <Live topics={["orders"]} />
      <p className="font-body text-sm mb-3"><Link href="/staff/orders" className="underline">All orders</Link></p>
      <p className="label-red mb-1">{STATUS_LABEL[o.status]}</p>
      <h1 className="font-display text-4xl tracking-widest mb-2">Order {o.number}</h1>
      <p className="font-body text-sm mb-6">{o.customer_name}, {o.customer_email}{o.customer_phone ? `, ${o.customer_phone}` : ""}. Placed {when(o.created_at)}.</p>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 bg-white border border-brand-grey-dark p-5"><OrderSummary order={o} />{o.notes && <p className="font-body text-sm mt-4"><strong>Customer note:</strong> {o.notes}</p>}</div>
        <aside className="flex flex-col gap-6">
          <section className="bg-white border border-brand-grey-dark p-5">
            <h2 className="text-xl mb-3">Move the order</h2>
            {!mayMove ? <p className="font-body text-sm">Production and Admin move orders along. You can add notes.</p> : o.next.length === 0 ? <p className="font-body text-sm">This order is at the end of its flow.</p> : (
              <div className="flex flex-col gap-3">
                {o.next.map((s) => (
                  <Act key={s} action="order_status" label={`Mark ${STATUS_LABEL[s]?.toLowerCase()}`} tone={s === "cancelled" ? "plain" : "red"} fields={{ id: o.id, status: s }} done={`Order is now ${STATUS_LABEL[s]?.toLowerCase()}.`}>
                    {s === "shipped" && <label className="font-body text-sm">Tracking number<br /><input name="tracking" className={input} /></label>}
                  </Act>
                ))}
              </div>
            )}
          </section>
          <TextBox staff={staff} kind="order" id={o.id} hasPhone={!!o.customer_phone} />
          <section className="bg-white border border-brand-grey-dark p-5">
            <h2 className="text-xl mb-3">Notes and history</h2>
            <Act action="order_note" label="Add note" tone="plain" fields={{ id: o.id }} done="Note added."><label className="font-body text-sm basis-full">Note<br /><textarea name="note" className={`${input} w-full h-20 py-2`} maxLength={2000} /></label></Act>
            <ol className="mt-4 flex flex-col gap-2 font-body text-sm">
              {o.events.map((e, i) => <li key={i} className="border-t border-brand-grey-dark pt-2"><span className="text-brand-black/70">{when(e.at)}{e.by ? `, ${e.by}` : ""}</span><br />{e.kind === "note" ? e.note : `${e.kind.replace("_", " ")}${e.to ? `: ${STATUS_LABEL[e.to] ?? e.to}` : ""}${e.note ? ` (${e.note})` : ""}`}</li>)}
            </ol>
          </section>
        </aside>
      </div>
    </>
  );
}
