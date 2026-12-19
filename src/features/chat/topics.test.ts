import { expect, test } from 'vitest';
import { rulesAgent, handoffFor } from '@almash/kit/chat';
import { HOLD } from './topics';

const brand = { brand: 'Zillions', about: 'the Zillions assistant', facts: () => '', allowed: () => ({ cents: [], percents: [] }), tools: {}, lead: async () => ({ ok: false }), hold: HOLD };
const hold = async (text: string) => handoffFor(await rulesAgent(brand, { history: [], text })).hold;

test('REQ-103: a damage or payment question gets a fixed answer at once', async () => {
  expect(await hold('my hoodies arrived damaged')).toMatch(/look at it with you/)
  expect(await hold('my hoodies arrived damaged')).not.toMatch(/reprint|refund|14 days/);
  expect(await hold('I was charged twice')).toMatch(/check the payment/);
  expect(await hold('can I speak to a manager')).toBeUndefined();
  for (const l of Object.values(HOLD)) expect(l).not.toMatch(/\$\d|@|\d{3}[- ]\d{4}/);
});
