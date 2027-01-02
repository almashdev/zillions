import { describe, expect, test } from "vitest";
import { baseFrom, investorsOnFile, readInputs, runModel, DEFAULT_INPUTS, type ActualMonth } from "@/features/investors/model";
import { modelWorkbook } from "@/features/investors/workbook";

// October 2026 complete: 50 orders, CA$12,000 paid with CA$1,380 tax inside, blanks and print shops CA$5,300.
const oct: ActualMonth = { month: "2026-10-01", complete: true, orders: 50, gl: { "4000": 1_200_000, "2200": 138_000, "5000": 300_000, "5100": 230_000, "6200": 30_000 }, investor_capital_cents: 0, investor_returns_cents: 0 };
const nov: ActualMonth = { month: "2026-11-01", complete: false, orders: 10, gl: {}, investor_capital_cents: 0, investor_returns_cents: 0 };

describe("company model", () => {
  test("the base comes from the last complete month", () => {
    const b = baseFrom([oct, nov], DEFAULT_INPUTS);
    expect(b.month).toBe("2026-10-01");
    expect(b.orders).toBe(50);
    expect(b.orderValue).toBeCloseTo(212.4, 5);
    expect(b.productionPct).toBeCloseTo(5300 / 10620, 6);
    expect(b.source.orders).toBe("actual");
  });
  test("a typed assumption wins and a blank month falls back", () => {
    expect(baseFrom([], { ...DEFAULT_INPUTS, ordersStart: 80 }).orders).toBe(80);
    expect(baseFrom([], DEFAULT_INPUTS).source.orders).toBe("fallback");
  });
  test("actual months use the books, forecast months grow", () => {
    const m = runModel([oct, nov], { ...DEFAULT_INPUTS, launchMonth: "2026-10" }, [], 24);
    expect(m.months[0]!.kind).toBe("A");
    expect(m.months[0]!.sales).toBeCloseTo(10620, 5);
    expect(m.months[0]!.opex.software).toBe(300);
    expect(m.months[1]!.kind).toBe("F");
    expect(m.months[2]!.orders).toBeCloseTo(50 * 1.05 ** 2, 6);
    expect(m.years).toHaveLength(2);
  });
  test("an invoice without an order of CA$113 adds CA$100 of sales", () => {
    const paid = { ...oct, gl: { ...oct.gl, "4030": 11_300, "2200": 138_000 + 1_300 } };
    expect(runModel([paid, nov], { ...DEFAULT_INPUTS, launchMonth: "2026-10" }, [], 24).months[0]!.sales).toBeCloseTo(10720, 5);
  });
  test("investors on file earn from the end of their lockup", () => {
    const list = [{ invested_cents: 2_000_000, yearly_bps: 1500, lockup_end_date: "2027-07-10", status: "active" }];
    expect(investorsOnFile(list, "2027-06")).toBe(0);
    expect(investorsOnFile(list, "2027-08")).toBe(250);
    expect(investorsOnFile(list, "2027-07")).toBeCloseTo(Math.round(2_000_000 * 1500 * 22 / (120000 * 31)) / 100, 2);
  });
  test("saved assumptions are checked", () => {
    const i = readInputs({ ordersGrowth: "0.1", orderValue: "", launchMonth: "bad", raises: [{ month: "2027-03", amount: 25000 }, { month: "x", amount: 1 }] });
    expect(i.ordersGrowth).toBe(0.1);
    expect(i.orderValue).toBeNull();
    expect(i.launchMonth).toBe(DEFAULT_INPUTS.launchMonth);
    expect(i.raises).toEqual([{ month: "2027-03", amount: 25000 }]);
  });
  test("the workbook is an xlsx file", () => {
    const b = modelWorkbook(runModel([oct], DEFAULT_INPUTS, [], 12), DEFAULT_INPUTS, new Date("2026-11-15T12:00:00Z"));
    expect(b[0]).toBe(0x50); expect(b[1]).toBe(0x4b);
  });
});
