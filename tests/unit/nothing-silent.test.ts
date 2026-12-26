import { expect, test } from "vitest";
import { contentPolicy } from "../../src/lib/csp";
import { payPageFaults } from "../../src/server/pay-watch";
import { guarded } from "../../src/server/fulfilment";
import { JOBS, staleAfter } from "../../src/server/tick";
import { withKnown } from "../../src/features/forms/known";

test("a script or a header that is not ours on a card page is named", () => {
  const p = "/order/x", ok = contentPolicy(p, "abc"), page = '<script src="/_next/a.js" async="" nonce="abc"></script><script nonce="abc">1</script>';
  expect(payPageFaults(p, ok, page)).toEqual([]);
  expect(payPageFaults(p, ok, `${page}<script defer src="https://static.cloudflareinsights.com/beacon.min.js"></script>`)[0]).toMatch(/cloudflareinsights/);
  expect(payPageFaults(p, ok, `${page}<script>steal()</script>`)).toHaveLength(1);
  expect(payPageFaults(p, ok.replace("object-src 'none'", "object-src *"), page)).toHaveLength(1);
  expect(payPageFaults(p, null, page)).toHaveLength(1);
});
test("a print shop never gets an amount of the customer, and the artwork only when it may print", () => {
  const job = (ready_to_print: boolean) => guarded({ ready_to_print, specs: { print_size: "large", size_extra_cents: 600, sides: { front: {} } } } as never) as { specs: object };
  expect(job(true).specs).toEqual({ print_size: "large", sides: { front: {} } });
  expect(job(false).specs).toEqual({ print_size: "large" });
});
test("every job has a time after which its silence is noticed", () => {
  expect(staleAfter({ dailyAt: "03:30" })).toBe(1500);
  expect(staleAfter({ every: 1 })).toBe(45);
  expect(staleAfter({ every: 60 })).toBe(180);
  expect(JOBS.some((j) => j.name === "jobs_watch")).toBe(true);
});
test("a form somebody typed in is not filled over", () => {
  const known = { name: "Ann Example", email: "ann@example.test", phone: "" };
  expect(withKnown({ name: "", email: "", phone: "", notes: "x" }, known)).toEqual({ ...known, notes: "x" });
  expect(withKnown({ name: "Bo", email: "", phone: "" }, known).email).toBe("");
});
