import { orderSteps, type Progress } from "@/lib/order-steps";
import type { Order } from "@/types/database";

/** Every step of the order with its time, the one happening now marked. */
export function OrderTimeline({ progress, order }: { progress: Progress; order: Pick<Order, "expected_from" | "expected_to" | "tracking" | "status"> }) {
  if (order.status === "cancelled" || order.status === "refunded") return null;
  return (
    <ol aria-label="Order progress" data-testid="timeline" className="mb-10 font-body grid gap-0 sm:grid-cols-2 lg:grid-cols-3 sm:gap-x-6 sm:gap-y-5">
      {orderSteps(progress, order).map((s, i) => (
        <li key={s.key} aria-current={s.state === "now" ? "step" : undefined} className={`flex gap-3 border-l-4 sm:border-l-0 sm:border-t-4 pl-3 sm:pl-0 py-2 sm:pt-3 ${s.state === "later" ? "border-brand-grey-dark" : "border-brand-red"}`}>
          <span aria-hidden="true" className={`flex-shrink-0 w-7 h-7 grid place-items-center text-sm font-semibold ${s.state === "done" ? "bg-brand-red text-white" : s.state === "now" ? "bg-brand-black text-white" : "bg-brand-grey text-brand-black/70 border border-brand-grey-dark"}`}>{s.state === "done" ? "✓" : i + 1}</span>
          <span className="min-w-0"><span className="block font-semibold">{s.title}<span className="sr-only">{s.state === "done" ? ", done" : s.state === "now" ? ", now" : ", later"}</span></span><span className="block text-sm text-brand-black/70">{s.text}</span></span>
        </li>
      ))}
    </ol>
  );
}
