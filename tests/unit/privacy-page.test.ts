import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";

// REQ-136: what the store privacy answers say, the website's privacy page says too.
describe("the privacy page", () => {
  const page = readFileSync("src/app/privacy/page.tsx", "utf8");
  test("names who reads a chat, and covers alerts and error reports", () => {
    for (const words of ["Cloudflare and Anthropic", "before your first chat words", "token your phone gives", "report: what went wrong"]) expect(page).toContain(words);
  });
});
