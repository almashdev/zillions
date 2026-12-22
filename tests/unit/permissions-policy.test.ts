import { expect, test } from "vitest";
import { permissionsPolicy } from "@/lib/permissions-policy";

// REQ-112: the Speak buttons need the microphone in the staff portals, and no public page may ask for it.
test("only staff and admin pages may use the microphone", () => {
  for (const p of ["/staff", "/staff/orders/1", "/admin/lens"]) expect(permissionsPolicy(p, false)).toContain("microphone=(self)");
  for (const p of ["/", "/staffing", "/checkout", "/shop/jobs"]) expect(permissionsPolicy(p, true)).toContain("microphone=()");
  expect(permissionsPolicy("/checkout", true)).toContain("payment=(self");
});
