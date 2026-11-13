import { describe, test, expect } from "vitest";
import { readdirSync } from "node:fs";
import { SCHEMA_MARKER } from "@/lib/schema-marker";

describe("schema marker", () => {
  test("equals the highest migration, and migrations are numbered 0001 upward without gaps", () => {
    const files = readdirSync(new URL("../../db/migrations/", import.meta.url)).filter((f) => f.endsWith(".sql")).sort();
    for (const f of files) expect(f).toMatch(/^\d{4}_[a-z0-9_]+\.sql$/);
    expect(files.map((f) => Number(f.slice(0, 4)))).toEqual(files.map((_, i) => i + 1));
    expect(SCHEMA_MARKER).toBe(files.at(-1)!.slice(0, 4));
  });
});
