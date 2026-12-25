import { expect, it } from "vitest";
// @ts-expect-error a plain script with no types
import { COPIES, copyOf, read } from "../../scripts/app-copies.mjs";

it.each(COPIES as Array<[string, string]>)("the app holds the same %s: run node scripts/app-copies.mjs after a change (REQ-035)", (from, to) => {
  expect(read(to)).toBe(copyOf(from));
});
