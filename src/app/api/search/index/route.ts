import { cached } from '@/server/db';
import { searchItems } from '@/features/search/items';

// The public search list: no cookies, cached for five minutes with a last-good copy.
export async function GET() {
  const items = await cached('search_items', 300_000, searchItems);
  return Response.json({ items }, { headers: { 'cache-control': 'public, max-age=300, s-maxage=300' } });
}
