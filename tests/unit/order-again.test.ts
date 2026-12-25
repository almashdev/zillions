import { expect, test, vi } from "vitest";
vi.mock("server-only", () => ({}));
const D = "designs/2026/12/00000000-0000-4000-8000-00000000000", OLD = `${D}1.png`, SHOT = `${D}2.png`, NEW = `${D}3.png`;
const line = (specs: object, design_key: string) => ({ product_id: "p", style: null, name: "Tee", type: "t-shirt", color: "Red", sizes: { M: 1 }, quantity: 1, print_method: "dtf", locations: ["front"], unit_cents: 1, garment_unit_cents: 1, decoration_unit_cents: 0, setup_cents: 0, line_total_cents: 1, design_key, render_key: SHOT,
  specs: { sides: [{ location: "front", files: [OLD], render: SHOT }], ...specs } });
vi.mock("@/server/db", () => ({ call: async (fn: string) => (fn === "order_again" ? { number: "Z-1", left_out: 0, items: [line({}, OLD), line({ new_artwork: true }, NEW)] } : { product: { variants: [{ color: "Red" }] } }) }));

test("ordering again keeps every file, and drops the pictures of a design that new artwork replaced", async () => {
  const { orderDo } = await import("@/server/order-help"), { readCartLine } = await import("@/server/checkout"), { newArtwork } = await import("@/lib/editor/sides");
  const items = (await orderDo("again", { token: "a".repeat(48) })).items as Array<Record<string, unknown>>;
  expect(items[0]).toMatchObject({ designFileUrl: `/files/${OLD}`, canvasRenderUrl: `/files/${SHOT}`, sides: [{ files: [`/files/${OLD}`], render: `/files/${SHOT}` }] });
  expect(items[1]).toMatchObject({ designFileUrl: `/files/${NEW}`, canvasRenderUrl: null, sides: [{ files: [`/files/${OLD}`], render: null }] });
  // the new order marks the line again, so its pages do not draw the old design and staff see which file to print
  const swapped = items.map((i) => { const l = readCartLine({ ...i, productId: "00000000-0000-4000-8000-000000000001" }); return newArtwork(l.sides, l.designKey); });
  expect(swapped).toEqual([false, true]);
});
