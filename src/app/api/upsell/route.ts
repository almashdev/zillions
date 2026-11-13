import { call } from '@/server/db';
import { json } from '@/server/http';
import type { Product } from '@/types/database';

// Other products the customer's design can go on: one of each other product type, so the row shows a real spread.
export async function GET(req: Request) {
  const exclude = new URL(req.url).searchParams.get('excludeId');
  const r = await call<{ rows: Product[] }>('products_list', { limit: 200 });
  const current = r.rows.find((p) => p.id === exclude);
  const seen = new Set<string>(current ? [current.product_type] : []);
  const products = r.rows.filter((p) => p.id !== exclude && !seen.has(p.product_type) && seen.add(p.product_type)).slice(0, 4);
  return json({ products });
}
