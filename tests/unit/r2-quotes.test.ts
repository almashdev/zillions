import { describe, test, expect } from "vitest";
import { TEMPLATES } from "../../emails/templates";
import { edgeCache } from "@/lib/edge-cache";
import { TOKEN } from "@/server/quotes";

const vars = { first_name: "Rae", customer_name: "Rae Example", quote_number: "Q-1001", quote_token: "a".repeat(48), quote_id: "11111111-1111-4111-8111-111111111111", subtotal: "$2,340.00", discount: "$40.00",
  total_before_tax: "$2,300.00", expires: "November 27, 2026", note: "Thank you for asking.", order_number: "ZL-1001", order_id: "22222222-2222-4222-8222-222222222222", reason: "Too expensive this year.",
  items: [{ name: "Heavy hoodie, left chest logo", detail: "50 pieces, embroidery", total: "$1,690.00" }] };
const ctx = { origin: "https://zillions.example.test" };
const text = (code: string) => JSON.stringify(TEMPLATES[code]!.build(vars, ctx));

describe("quote emails", () => {
  test("the customer gets the link, the lines, the amount before shipping and tax, and the last day", () => {
    const t = text("customer_quote_ready");
    expect(t).toContain(`https://zillions.example.test/q/${"a".repeat(48)}`); expect(t).toContain("Heavy hoodie, left chest logo (50 pieces, embroidery)");
    expect(t).toContain("$2,300.00"); expect(t).toContain("November 27, 2026"); expect(t).toContain("Thank you for asking.");
  });
  test("reminder, expiry and withdrawal name the quote; staff emails open the right page", () => {
    for (const code of ["customer_quote_reminder", "customer_quote_expired", "customer_quote_withdrawn"]) { expect(text(code), code).toContain("Q-1001"); expect(TEMPLATES[code]!.category).toBe("transactional"); }
    expect(text("staff_quote_approved")).toContain("/staff/orders/22222222-2222-4222-8222-222222222222");
    expect(text("staff_quote_declined")).toContain("Too expensive this year."); expect(text("staff_quote_declined")).toContain("/staff/quotes/11111111-1111-4111-8111-111111111111");
    expect(JSON.stringify(TEMPLATES.staff_quote_declined!.build({ ...vars, reason: "" }, ctx))).toContain("They gave no reason.");
  });
});

describe("quote links", () => {
  test("a quote page is never kept at the edge, and only a full token is looked up", () => {
    expect(edgeCache("GET", `/q/${"a".repeat(48)}`, null)).toBeNull();
    expect(TOKEN.test("a".repeat(48))).toBe(true); expect(TOKEN.test("a".repeat(47))).toBe(false); expect(TOKEN.test("../../etc")).toBe(false);
  });
});

import { customersFromCsv, parseCsv } from "@/lib/csv";
describe("customer import file", () => {
  test("quoted fields, doubled quotes, semicolons and line endings are read", () => {
    expect(parseCsv('a,b\r\n"x, y","say ""hi"""\n\n1,2')).toEqual([["a", "b"], ["x, y", 'say "hi"'], ["1", "2"]]);
    expect(parseCsv("a;b\n1;2")).toEqual([["a", "b"], ["1", "2"]]);
  });
  test("columns are found by name in any order; first and last name are joined", () => {
    const r = customersFromCsv("Phone,Last Name,First Name,E-mail Address,Notes\n416 555 0100,Sample,Jo,jo@example.test,Trade show\n,,,lee@example.test,");
    expect(r.rows).toEqual([{ email: "jo@example.test", name: "Jo Sample", phone: "416 555 0100", notes: "Trade show" }, { email: "lee@example.test", name: "", phone: "", notes: "" }]);
  });
  test("a file with no email column, no people or too many people is refused in plain words", () => {
    expect(customersFromCsv("name\nJo").problem).toMatch(/column named email/);
    expect(customersFromCsv("email").problem).toMatch(/at least one person/);
    expect(customersFromCsv("email\n" + Array.from({ length: 2001 }, (_, i) => `p${i}@example.test`).join("\n")).problem).toMatch(/2,000/);
  });
  test("a cell that would run as a spreadsheet formula is made plain", () => {
    expect(customersFromCsv('email,name,notes\njo@example.test,=HYPERLINK("x"),+1 note').rows[0]).toMatchObject({ name: 'HYPERLINK("x")', notes: "1 note" });
  });
});
