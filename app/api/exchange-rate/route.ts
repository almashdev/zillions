/**
 * GET /api/exchange-rate
 * Returns the live CAD→USD exchange rate with a 2.5% fee markup applied.
 * Cached for 1 hour via Next.js revalidate.
 */

export const revalidate = 3600; // cache 1 hour

const FALLBACK_RATE = 0.73;
const FEE_MARKUP = 0.025; // 2.5% fee - we give slightly less USD per CAD

export async function GET() {
  try {
    const res = await fetch("https://open.er-api.com/v6/latest/CAD", {
      next: { revalidate: 3600 },
    });

    if (!res.ok) {
      throw new Error(`Exchange rate API responded with status ${res.status}`);
    }

    const data = await res.json();
    const rawRate: number = data?.rates?.USD;

    if (typeof rawRate !== "number" || isNaN(rawRate)) {
      throw new Error("Invalid rate in exchange rate API response");
    }

    // Apply 2.5% fee: give slightly less USD per CAD to cover conversion cost
    const rate = rawRate * (1 - FEE_MARKUP);

    return Response.json({ rate: Math.round(rate * 10000) / 10000 });
  } catch {
    // Return fallback rate on any error
    const rate = FALLBACK_RATE * (1 - FEE_MARKUP);
    return Response.json({ rate: Math.round(rate * 10000) / 10000 });
  }
}
