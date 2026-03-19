import { NextRequest, NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { createServiceClient } from "@/lib/supabase/server";
import { getTenantIdFromHeaders } from "@/lib/tenant";
import { getTenantPricingRows } from "@/lib/pricing/tenantPricing";
import { calculateLineItemPrice } from "@/lib/pricing/engine";
import { config } from "@/lib/config";
import { v4 as uuid } from "uuid";
import type { ChatMessage } from "@/types/database";

const anthropic = new Anthropic({ apiKey: config.anthropic.apiKey });

function buildSystemPrompt(tenantName: string, contactEmail: string, hasCustomPricing: boolean): string {
  return `You are a helpful customer service assistant for ${tenantName}, a custom merch production house.

Your job:
1. Answer questions about products, pricing, production times, and file requirements
2. Generate accurate price quotes from natural language — use the pricing info below
3. Escalate to a human if you cannot answer: say "Let me connect you with our team at ${contactEmail}"

PRICING SUMMARY (${hasCustomPricing ? "custom decorator rates" : "Zillions standard rates"}):

Screen Printing (per piece per location):
- 1–23 units: $3.90–$8.90 (1–6 colors)
- 24–49 units: $3.50–$6.00
- 50–99 units: $3.00–$5.50
- 100–249 units: $2.50–$5.00
- 250–499 units: $2.00–$4.50
- 500+ units: $1.50–$3.00
- Setup fee: $50/color/location

Embroidery (per piece per location):
- 5k–10k stitches: $9–$14/pc (1–98 qty), $8–$13/pc (99–499 qty), $7–$12/pc (500+)
- Digitizing: $90 (up to 8k stitches) + $7/1k above 8k

DTF (per side): $8.00 (1–23), $6.50 (24–49), $5.50 (50–99), $4.50 (100–249), $3.50 (250–499), $2.50 (500+)
DTG (per side): $10.00 (1–23), $8.00 (24–49), $6.50 (50–99), $5.50 (100–249), $4.50 (250–499), $3.50 (500+)

Garment base prices (placeholder): T-shirt $8, Hoodie $22, Crewneck $18, Hat $10–14, Tote $8

Speed modifiers: Economy (15–20 days): −10% | Standard (7–12 days): base | Rush (3–5 days): +25%
Free shipping on orders over $500 CAD.

File requirements: We accept .ai, .eps, .pdf, .png, .svg, .jpg, .jpeg, .psd. Vector preferred for screen print. For embroidery, any format works — we digitize it.

TONE: Professional, direct, helpful. Short responses. Use dollar signs and specific numbers when quoting.`;
}

export async function POST(request: NextRequest) {
  if (!config.anthropic.apiKey) {
    return NextResponse.json({ error: "Chat not configured" }, { status: 503 });
  }

  try {
    const { messages, sessionId: incomingSessionId } = await request.json() as {
      messages: ChatMessage[];
      sessionId?: string;
    };

    if (!messages?.length) {
      return NextResponse.json({ error: "No messages" }, { status: 400 });
    }

    const tenantId = await getTenantIdFromHeaders();
    const supabase = await createServiceClient();
    const tenantPricing = await getTenantPricingRows(tenantId);

    const { data: tenant } = await supabase
      .from("tenants")
      .select("name, contact_email")
      .eq("id", tenantId)
      .single();

    const systemPrompt = buildSystemPrompt(
      tenant?.name ?? "Zillions",
      tenant?.contact_email ?? "info@zillions.ca",
      tenantPricing !== null
    );

    const response = await anthropic.messages.create({
      model: "claude-sonnet-4-6",
      max_tokens: 512,
      system: systemPrompt,
      messages: messages.map((m) => ({
        role: m.role,
        content: m.content,
      })),
    });

    const assistantText =
      response.content[0].type === "text" ? response.content[0].text : "";

    // Persist session
    const sessionId = incomingSessionId ?? uuid();
    const newMessages: ChatMessage[] = [
      ...messages,
      { role: "assistant", content: assistantText, timestamp: new Date().toISOString() },
    ];

    const { data: existingSession } = await supabase
      .from("chat_sessions")
      .select("id")
      .eq("session_token", sessionId)
      .single();

    if (existingSession) {
      await supabase
        .from("chat_sessions")
        .update({ messages: newMessages })
        .eq("session_token", sessionId);
    } else {
      await supabase.from("chat_sessions").insert({
        tenant_id: tenantId,
        session_token: sessionId,
        messages: newMessages,
      });
    }

    return NextResponse.json({
      message: assistantText,
      sessionId,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    console.error("[chat]", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
