import { describe, expect, test, vi } from "vitest";
import type { ModelCall } from "@almash/kit/chat";

vi.mock("@/server/db", () => ({ call: vi.fn(async () => ({ ok: true, id: "abc12345-0000" })) }));
const { zillionsChat, estimateTool } = await import("@/features/chat/brand");
const { runAgent } = await import("@almash/kit/chat");

describe("Zillions live chat", () => {
  test("the estimate tool prices from the live pricing and refuses what does not exist", async () => {
    const ok = await estimateTool.run({ product: "t-shirt", method: "screen_print", quantity: 24 });
    expect(ok.ok).toBe(true);
    expect(ok.note).toMatch(/\$\d/);
    expect((await estimateTool.run({ product: "hat-snapback", method: "dtg", quantity: 24 })).ok).toBe(false);
    expect((await estimateTool.run({ product: "t-shirt", method: "dtf", quantity: 0 })).ok).toBe(false);
  });
  test("the facts state shipping and the proof rule, and have no long dash", () => {
    const f = zillionsChat.facts({ text: "" });
    expect(f).toMatch(/Shipping in Canada/);
    expect(f).toMatch(/proof/);
    expect(f).not.toMatch(new RegExp("[" + String.fromCharCode(0x2013, 0x2014) + "]"));
  });
  test("an assistant that uses the tool may repeat its amounts, and one that invents an amount is handed to a person", async () => {
    const priced = await estimateTool.run({ product: "t-shirt", method: "screen_print", quantity: 24 });
    const total = /in total.*?(\$[\d,]+\.\d\d)/.exec(priced.note)![1]!;
    let n = 0;
    const model: ModelCall = async () => ({ ok: true, usage: { inputTokens: 1, outputTokens: 1 }, model: "stub",
      data: n++ === 0 ? { action: "tool", tool: "estimate", args: { product: "t-shirt", method: "screen_print", quantity: 24 } } : { action: "reply", reply: `About ${total} before tax and shipping.` } });
    const good = await runAgent(zillionsChat, model, { history: [], text: "How much for 24 shirts?" });
    expect(good.reply).toContain(total);
    const liar: ModelCall = async () => ({ ok: true, usage: { inputTokens: 1, outputTokens: 1 }, model: "stub", data: { action: "reply", reply: "That is only $1.99 each." } });
    const bad = await runAgent(zillionsChat, liar, { history: [], text: "How much?" });
    expect(bad.reply).toBeUndefined();
  });
  test("a request for a person goes to staff without asking the model", async () => {
    const model: ModelCall = async () => { throw new Error("the model must not be called"); };
    const r = await runAgent(zillionsChat, model, { history: [], text: "I want to speak to a person about a refund" });
    expect(r.reply).toBeUndefined();
    expect(r.handoff).toBeTruthy();
  });
});
