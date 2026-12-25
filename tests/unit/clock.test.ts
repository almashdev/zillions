import { describe, expect, it } from "vitest";
import { longDay, longMonth } from "@/lib/clock";

describe("dates in words", () => {
  it("names a month from a date or a month, whatever the time zone of the server", () => {
    expect(longMonth("2026-12-01")).toBe("December 2026");
    expect(longMonth("2026-01")).toBe("January 2026");
    expect(longDay("2026-12-31")).toBe("December 31, 2026");
  });
});
