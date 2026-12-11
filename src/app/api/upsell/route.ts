import { json } from '@/server/http';
import { upsellFor } from '@/server/upsell';

// Other products the customer's design can go on: one of each other product type, so the row shows a real spread.
export async function GET(req: Request) {
  return json({ products: await upsellFor(new URL(req.url).searchParams.get('excludeId')) });
}
