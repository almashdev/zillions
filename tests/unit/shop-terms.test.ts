import "./server-only";
import { describe, expect, test } from "vitest";
import { fieldsWrong, sampleBlocks, token } from "@/features/staff/agreements";
import { feeWords, termsNotice } from "@/features/shop/terms";
import { calendarFeed, calendarFile, calendarText, type CalendarEntry } from "@/lib/calendar";
import { sameClock, slotsByDay, slotTime, TORONTO } from "@/features/meetings/words";

// The texts of agreements, the notices of a print shop (0245), and the calendar side of calls by appointment (0248).
const FIELDS = [{ name: "shop_name", label: "Shop name", sample: "Example Press" }, { name: "hold_days", label: "Days to a payout", sample: "7" }];
const day = (d: string) => d;

describe("the fields of an agreement", () => {
  test("a missing one and an unknown one are named, and the text shows with made-up values when all stand", () => {
    expect(fieldsWrong(FIELDS, `For {{ shop_name }} and {{shop_nam}}`)).toEqual({ missing: [FIELDS[1]], unknown: ["shop_nam"] });
    expect(sampleBlocks(FIELDS, "For {{shop_nam}}")).toBeNull();
    const body = `1. Pay\n\nWe pay ${token("shop_name")} after ${token("hold_days")} days.`;
    expect(fieldsWrong(FIELDS, body)).toEqual({ missing: [], unknown: [] });
    expect(sampleBlocks(FIELDS, body)!.map((b) => b.text).join(" ")).toContain("We pay Example Press after 7 days.");
  });
});

describe("what a print shop reads first", () => {
  const signed = { at: "2027-01-02T10:00:00Z", version: 1, name: "Pat", document_id: null, hold_days: "7" }, fees = { payout_days: 7, platform_fee: 10, changes: [] };
  const change = { what: "platform_fee" as const, was: "10%", value: "12%", starts_on: "2027-02-01", note: "Costs went up." };
  test("an agreement to sign, then a paper to send, then a fee ahead, then nothing", () => {
    const wait = { why: "x", sign_by: "2027-02-01", asked_at: "", reminders: 0, late: false, version: 2 };
    expect(termsNotice({ signed, waiting: wait }, { ...fees, changes: [change] }, ["Tax form"], day)).toMatchObject({ href: "/shop/agreement", text: expect.stringContaining("sign by 2027-02-01") });
    expect(termsNotice({ signed, waiting: { ...wait, late: true } }, fees, [], day)!.text).toContain("It was due on");
    expect(termsNotice({ signed, waiting: null }, { ...fees, changes: [change] }, ["Tax form"], day)).toMatchObject({ href: "/shop/documents", text: "Please send: Tax form." });
    expect(termsNotice({ signed, waiting: null }, { ...fees, changes: [change] }, [], day)!.text).toBe(feeWords(change, day));
    expect(feeWords(change, day)).toBe("The platform fee of your store goes from 10% to 12% on 2027-02-01. Jobs that are with you keep the fee they have. Costs went up.");
    expect(termsNotice({ signed, waiting: null }, fees, [], day)).toBeNull();
  });
});

describe("the calendar file of a call", () => {
  const entry: CalendarEntry = { uid: "call-1@zillions.ink", sequence: 0, method: "REQUEST", start: "2027-01-12T15:30:00Z", end: "2027-01-12T16:00:00Z", title: "Call with Alex; Zillions", about: "Your quote, 50 hoodies" };
  const from = { name: "Zillions", email: "orders@zillions.example.test" }, lines = (c: CalendarEntry) => calendarText(c, from, "sam@example.test").replace(/\r\n /g, "").split("\r\n");
  test("an invite, its move and its end share one UID, with a higher sequence each time", () => {
    const a = lines(entry), b = lines({ ...entry, sequence: 1, start: "2027-01-13T15:30:00Z", end: "2027-01-13T16:00:00Z" }), c = lines({ ...entry, sequence: 2, method: "CANCEL" });
    for (const l of [a, b, c]) expect(l).toContain("UID:call-1@zillions.ink");
    expect(a).toContain("METHOD:REQUEST"); expect(a).toContain("SEQUENCE:0"); expect(a).toContain("DTSTART;TZID=America/Toronto:20270112T103000"); expect(a).toContain("SUMMARY:Call with Alex\\; Zillions");
    expect(b).toContain("SEQUENCE:1"); expect(c).toContain("SEQUENCE:2"); expect(c).toContain("METHOD:CANCEL"); expect(c).toContain("STATUS:CANCELLED");
    expect(a.some((l) => l.startsWith("ATTENDEE") && l.endsWith("mailto:sam@example.test"))).toBe(true);
    const f = calendarFile(entry, from, "sam@example.test");
    expect(f).toMatchObject({ filename: "invite.ics", content_type: "text/calendar; method=REQUEST; charset=UTF-8" });
    expect(Buffer.from(f.content, "base64").toString()).toContain("BEGIN:VCALENDAR");
    expect(calendarFile({ ...entry, method: "CANCEL" }, from, "sam@example.test").filename).toBe("cancelled.ics");
  });
  test("the private calendar holds calls with their times and whole days, one line never longer than 75 bytes", () => {
    const t = calendarFeed("Zillions, Ada", [{ uid: "a@z", sequence: 2, start: entry.start, end: entry.end, title: "Call Sam", about: "Line one\nLine two", path: "/staff/leads/1" }, { uid: "b@z", day: "2027-01-31", title: "Ship J-1001 " + "x".repeat(90) }, { uid: "c@z", title: "No day" }], "https://zillions.example.test", new Date("2027-01-02T00:00:00Z"));
    expect(t).toContain("X-WR-CALNAME:Zillions\\, Ada"); expect(t).toContain("DTSTART:20270112T153000Z"); expect(t).toContain("DTSTART;VALUE=DATE:20270131\r\nDTEND;VALUE=DATE:20270201"); expect(t).toContain("https://zillions.example.test/staff/leads/1");
    expect(t.match(/BEGIN:VEVENT/g)).toHaveLength(2); expect(t.endsWith("END:VCALENDAR\r\n")).toBe(true);
    for (const l of t.split("\r\n")) expect(Buffer.byteLength(l)).toBeLessThanOrEqual(75);
  });
});

test("the times stand by the visitor's own day, and Toronto's time shows only where it differs", () => {
  const slots = ["2027-01-12T14:30:00Z", "2027-01-12T21:00:00Z", "2027-01-13T14:30:00Z"];
  expect(slotsByDay(slots, TORONTO).map((d) => d.slots.length)).toEqual([2, 1]);
  expect(slotsByDay(slots, "Asia/Tokyo").map((d) => d.slots.length)).toEqual([1, 2]);   // 21:00 UTC is the next morning in Tokyo
  expect(slotTime(slots[0]!, TORONTO)).toMatch(/^9:30/); expect(slotTime(slots[0]!, "America/Phoenix")).toMatch(/^7:30/);
  expect(sameClock(slots[0]!, "America/New_York")).toBe(true); expect(sameClock(slots[0]!, "America/Phoenix")).toBe(false);
});
