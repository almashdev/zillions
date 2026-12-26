import { expect, test } from 'vitest';
import { priceAnswer } from './price';
import { money, priceAt } from '@/lib/seo-pages';

test('a price question with a count and a product is answered by the pricing engine (REQ-142)', () => {
  const hats = priceAnswer('How much are 24 embroidered hats?')!;
  expect(hats.reply).toMatch(/^24 \w+ hats with embroidery: about \$/);
  const x = priceAt('hoodie', 'screen_print', 50), h = priceAnswer('what is the price for 50 hoodies screen printed')!;
  expect(h.reply).toContain(`about ${money(x.perPieceAllIn)} each, ${money(x.total)} in total`);
  expect(h.cents).toContain(Math.round(x.total * 100));
  expect(priceAnswer('how much for 100 t-shirts')!.reply).toMatch(/^100 T-shirts with/);
  expect(priceAnswer('How much does 1 tote bag cost?')!.reply).toMatch(/^1 tote bag with .*: about \$[\d.]+ in total/);
  expect(priceAnswer('how much for 24 snapback hats')!.reply).toMatch(/^24 snapback hats/);
  expect(priceAnswer('how much for 24 hats by May 5, 2027')!.reply).toMatch(/^24 /);
  expect(priceAnswer('how much for 24 polo shirts')!.reply).toMatch(/^24 polo shirts/);
  expect(priceAnswer('cost of 1,200 polos')!.reply).toMatch(/^1200 polo shirts/);
});
test('an unclear price question is left for the next step', () => {
  for (const q of ['how much are hats', 'how much for 20 or 50 hoodies', 'how much for 24 mugs', 'I have 24 hats', 'how much for 24 jackets with screen printing', 'how much is a 3 colour hoodie', 'how much are 24 shirts', 'how much for 0 hats', 'price of 30 hats and 30 hoodies', 'how much are hats? I need them by May 5', 'price of hoodies for our 2026 reunion', 'how much are hats by 20 Dec at 5 pm']) expect(priceAnswer(q), q).toBeNull();
});
