import { describe, test, expect } from "vitest";
import { readFileSync } from "node:fs";
import { mergeFields, prepareContent } from "@almash/kit/esign";
import { TEMPLATES } from "../../emails/templates";
import { approveBy } from "@/lib/order-steps";
import { edgeCache } from "@/lib/edge-cache";

const vars = { first_name: "Pam", customer_name: "Pam Example", order_number: "Z-10001", order_token: "a".repeat(48), order_id: "22222222-2222-4222-8222-222222222222", proof_version: 2,
  sign_token: "b".repeat(43), proof_note: "Logo 10 cm wide.", changes: "Make the logo bigger.", in_production: true };
const ctx = { origin: "https://zillions.example.test" };
const text = (code: string) => JSON.stringify(TEMPLATES[code]!.build(vars, ctx));
const body = /\$t\$([\s\S]*?)\$t\$/.exec(readFileSync(new URL("../../db/migrations/0021_proofs.sql", import.meta.url), "utf8"))![1]!;
// the keys app.proof_fields returns
const fields = { order_number: "Z-10001", proof_version: "2", customer_name: "Pam Example", proof_sha256: "c".repeat(64), items: "24 x Essential T-Shirt (Navy), screen printing" };

describe("artwork approval", () => {
  test("every field of the published text is one the database fills", () => {
    expect(() => mergeFields(body, fields)).not.toThrow();
    expect(() => mergeFields(body, { ...fields, proof_sha256: "" })).toThrow(/proof_sha256/);
  });
  test("the text names the exact file and makes the same content key every time", async () => {
    const a = await prepareContent({ title: "Artwork approval", version: 1, body }, fields);
    const b = await prepareContent({ title: "Artwork approval", version: 1, body }, fields);
    expect(a.contentSha256).toBe(b.contentSha256);
    expect(JSON.stringify(a.blocks)).toContain("c".repeat(64));
    expect((await prepareContent({ title: "Artwork approval", version: 1, body }, { ...fields, proof_sha256: "d".repeat(64) })).contentSha256).not.toBe(a.contentSha256);
  });
});

describe("the day an answer is needed by", () => {
  const p = { print_by: "2026-12-30", proof: { version: 1, status: "sent", sent_at: null, decided_at: null } };
  test("before it, on it, and when there is none", () => {
    expect(approveBy(p, new Date("2026-12-28T15:00:00Z"))).toBe(" Approve it by December 30, 2026 to keep your delivery date.");
    expect(approveBy(p, new Date("2026-12-30T15:00:00Z"))).toBe(" Each day without your answer moves your delivery.");
    expect(approveBy({ ...p, print_by: null })).toBe("");
    expect(approveBy({ ...p, proof: { ...p.proof, status: "approved" } })).toBe("");
  });
  test("the email says it, and asks nothing else", () => {
    expect(JSON.stringify(TEMPLATES.customer_proof_due!.build({ ...vars, print_by: "December 30", expected_to: "January 6, 2027" }, ctx))).toContain("Approve it by December 30 and we can still deliver by January 6, 2027.");
    expect(JSON.stringify(TEMPLATES.customer_proof_due!.build({ ...vars, late: true }, ctx))).toContain("Each day without it moves your delivery.");
  });
});

describe("proof emails", () => {
  test("the customer gets the sign link; the reminder opens the order page", () => {
    expect(text("customer_proof_ready")).toContain(`https://zillions.example.test/sign/${"b".repeat(43)}`);
    expect(text("customer_proof_ready")).toContain("Logo 10 cm wide.");
    expect(text("customer_proof_reminder")).toContain(`https://zillions.example.test/order/${"a".repeat(48)}`);
    expect(TEMPLATES.customer_proof_ready!.category).toBe("transactional");
  });
  test("staff emails open the proofs of the order", () => {
    expect(text("staff_proof_approved")).toContain("/staff/orders/22222222-2222-4222-8222-222222222222#proofs");
    expect(text("staff_proof_approved")).toContain("moved to production");
    expect(text("staff_proof_changes")).toContain("Make the logo bigger.");
  });
  test("a sign page is never kept at the edge", () => { expect(edgeCache("GET", `/sign/${"b".repeat(43)}`, null)).toBeNull(); });
});
