import 'server-only';
import { bestText, priceText, termLabel, totalText, type QuoteBoard, type QuoteItem } from '@almash/kit/supplier-quotes';
import type { DBlock } from '@/features/mobile/desk';
import { closed, join, read, row, text, type Builder } from './kit';

// Supplier prices (src/app/staff/supplier-prices): a quote is read, checked and confirmed on the website; here staff compare.
const card = (i: QuoteItem): DBlock => ({ t: 'card', title: i.title, blocks: [
  ...(i.spec || i.quantity !== null ? [text(join(i.quantity !== null && !i.work && `${i.quantity.toLocaleString('en-CA')} wanted`, i.spec), true)] : []),
  { t: 'list', empty: 'No quote yet.', rows: i.quotes.map((q) => row(q.id, q.supplier, { detail: join(q.price_terms && !i.work && termLabel(q.price_terms), !i.work && totalText(q, i.quantity), q.lead_time) || 'Nothing more is known.', trailing: priceText(q) ?? 'No price',
    badge: q.best ? { text: bestText(q, i), tone: 'ok' } : q.ended ? { text: 'Price ended', tone: 'bad' } : !q.verified && q.unit_price !== null ? { text: 'To confirm', tone: 'warn' } : undefined })) },
  ...(i.about ? [{ t: 'links' as const, items: [{ label: i.about.label, path: i.about.href }] }] : [])] });
export const supplierPrices: Builder = async ({ staff, path }) => {
  const b = await read<QuoteBoard>(staff, 'staff_read', 'sourcing');
  if (!b) return closed(path, 'Supplier prices');
  const open = b.items.filter((i) => !i.closed);
  return { path, title: 'Supplier prices', purpose: 'Compare the prices of suppliers here. Add and confirm a price on the website.', live: ['supplier_prices'], up: '/staff', blocks: open.length ? open.map(card) : [text('Nothing to compare yet.', true)] };
};
