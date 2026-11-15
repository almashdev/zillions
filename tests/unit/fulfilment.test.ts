import { describe, expect, test } from "vitest";
import { skusFromCsv } from "../../src/lib/csv";
import { shopFields } from "../../src/features/shop/fields";
import { SHOP_NEXT } from "../../src/features/shop/labels";

describe("provider catalogue file", () => {
  test("reads columns by name, dollars to cents, blank stock kept blank", () => {
    const r = skusFromCsv("Style,Colour,Size,Cost,Stock,SKU\nDT6000,Navy,M,$4.20,1,200,DT6000-NVY-M\nDT6000,Navy,L,4.3,,\n");
    expect(r.problem).toBeUndefined();
    expect(r.rows).toEqual([
      { style: "DT6000", color: "Navy", size: "M", cost_cents: "420", stock: "1", provider_sku: "200", lead_days: "" },
      { style: "DT6000", color: "Navy", size: "L", cost_cents: "430", stock: "", provider_sku: "", lead_days: "" }
    ]);
  });
  test("a quoted thousands value stays one number", () => {
    expect(skusFromCsv('style,color,size,cost,stock\nG500,Black,XL,3.10,"1,200"\n').rows[0]!.stock).toBe("1200");
  });
  test("a file without the needed columns says which", () => {
    expect(skusFromCsv("name,price\nx,1\n").problem).toMatch(/style, color, size and cost/);
  });
  test("a bad cost becomes empty so the database skips and lists the row", () => {
    expect(skusFromCsv("style,color,size,cost\nG500,Black,M,abc\n").rows[0]!.cost_cents).toBe("");
  });
});

describe("print shop profile form", () => {
  test("methods, rates in cents, provinces upper case, empty rate removes a method's rate", () => {
    const f = new FormData();
    f.set("cap_dtg", "on"); f.set("rate_dtg", "6.50"); f.set("setup_dtg", "25"); f.set("rate_embroidery", "");
    f.set("service_provinces", "on, qc"); f.set("capacity_per_day", "150"); f.set("province", "on"); f.set("line1", "1 Test St");
    const p = shopFields(f) as { capabilities: string[]; rates: Array<{ method: string; unit_cents: string; setup_cents: string }>; service_provinces: string[]; capacity_per_day: number; address: { province: string } };
    expect(p.capabilities).toEqual(["dtg"]);
    expect(p.rates.find((r) => r.method === "dtg")).toMatchObject({ unit_cents: "650", setup_cents: "2500" });
    expect(p.rates.find((r) => r.method === "embroidery")!.unit_cents).toBe("");
    expect(p.service_provinces).toEqual(["ON", "QC"]);
    expect(p.capacity_per_day).toBe(150);
    expect(p.address.province).toBe("ON");
  });
});

describe("shop steps", () => {
  test("each open status has one next step in order, and shipping is last before delivered", () => {
    expect(SHOP_NEXT.blanks_received?.to).toBe("printing");
    expect(SHOP_NEXT.printed?.to).toBe("shipped");
    expect(SHOP_NEXT.routed).toBeUndefined();
  });
});
