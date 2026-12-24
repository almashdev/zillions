import { expect, test } from "vitest";
import { findInGuide } from "@/features/learn/guide-find";

const S = [{ title: "Orders", blurb: "", html: '<p>Read the list.</p><h3 class="x">Move an order</h3><p>Mark shipped &amp; type the tracking.</p><h3 class="x">Notes</h3><p>Every role adds notes.</p>' }, { title: "Quotes", blurb: "Send a price", html: "<p>Make a quote.</p>" }];
test("a guide search finds words in the text and shows only the part that has them", () => {
  expect(findInGuide(S, "")).toEqual(S);
  expect(findInGuide(S, "tracking shipped")).toEqual([{ ...S[0], html: '<h3 class="x">Move an order</h3><p>Mark shipped &amp; type the tracking.</p>' }]);
  expect(findInGuide(S, "QUOTES")).toEqual([S[1]]);
  expect(findInGuide(S, "class")).toEqual([]);
  expect(findInGuide(S, "price")).toEqual([S[1]]);
});
