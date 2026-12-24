import { lineFiles } from "@/lib/editor/sides";
import type { OrderItem } from "@/types/database";

/** The files of an order for staff: the original artwork and the mock-up of every printed side. */
export function DesignFiles({ items, designs }: { items: OrderItem[]; designs: Array<{ item_id: string; product_name: string; design_key: string | null; render_key: string | null }> }) {
  if (designs.length === 0) return null;
  return (
    <ul className="mt-4 flex flex-col gap-2 font-body text-sm">
      {designs.map((d) => (
        <li key={d.item_id}><span className="font-semibold">{d.product_name}</span>
          <span className="flex flex-wrap gap-x-5">{lineFiles(items.find((i) => i.id === d.item_id)?.specs, d.design_key, d.render_key).map((f) => (
            <a key={f.which} className="inline-block py-1 underline" href={`/files/${f.key}`} target="_blank" rel="noopener">{f.label}</a>))}</span>
        </li>
      ))}
    </ul>
  );
}
