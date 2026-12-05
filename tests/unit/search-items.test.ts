import { describe, expect, test } from "vitest";
import { checkItems, rankItems, type Item } from "@almash/kit/search";
import { STATIC_PAGES } from "@/lib/pages";
import { SEARCH_GROUPS } from "@/features/search/groups";

// The static part of the search list (the part built without a database): every page is findable by its label.
const pages: Item[] = STATIC_PAGES.map((p) => ({ t: p.label, s: p.title, h: p.path, g: "pages" }));
describe("on-site search list", () => {
  test("is valid", () => { expect(checkItems(pages, SEARCH_GROUPS)).toEqual([]); });
  test("finds the new pages by name", () => {
    for (const [q, path] of [["reviews", "/reviews"], ["how it works", "/how-it-works"], ["cancellations", "/cancellations"], ["guides", "/guides"]]) expect(rankItems(pages, q)[0]?.h).toBe(path);
  });
});
