import '@almash/kit/learn/learn.css';
import type { DeckUpdate } from '@almash/kit/learn';
import { DeckView } from '@almash/kit/learn/ui';
import { requireLearnAdmin } from '@/features/learn/server';
import { ReturnsCalculator } from '@/features/investors/ReturnsCalculator';
import { firstOfNextMonth } from '@/features/investors/returns';
import { deck } from '@/content/deck';
import updates from '@/content/deck-updates.json';
import type { InvestorSettings } from '@/server/investors';
import { setting } from '@/server/settings';

// The investor deck (Owner and Admin): slides from src/content/deck.ts, updates generated from docs/releases, and the
// return calculator on the investment agreement's terms (setting investors).
export const metadata = { title: 'Investor deck', robots: { index: false, follow: false } };
export default async function DeckPage() {
  await requireLearnAdmin();
  const s = await setting<InvestorSettings>('investors').catch(() => null);
  return (
    <>
      <DeckView deck={deck} updates={updates as DeckUpdate[]} />
      {s && <section aria-labelledby="calc-h" className="max-w-5xl mx-auto px-4 py-8">
        <h2 id="calc-h" className="font-display text-3xl tracking-widest mb-4">Return calculator</h2>
        <ReturnsCalculator yearlyBps={s.yearly_bps} minCents={s.min_cents} lockupMonths={s.lockup_months} paymentDay={s.payment_day} defaultDate={firstOfNextMonth(new Date().toISOString().slice(0, 10))} />
      </section>}
    </>
  );
}
