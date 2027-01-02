import { typedMoney } from '@/lib/typed-money';

/** To a whole cent as the database does it: half a cent goes away from zero, also on a discount. */
const cents = (x: number) => Math.sign(x) * Math.round(Math.abs(Number(x.toPrecision(12))));
/** The typed lines of a form with their sums, the same way the database counts them. */
export function typedSums(lines: Array<{ qty: string; price: string }>, tax: { tax_bps: number; pst_bps: number } | null): { subtotal: number; tax: number; total: number } {
  const subtotal = lines.reduce((n, l) => n + cents((Number(typedMoney(l.qty || '1')) || 0) * cents((Number(typedMoney(l.price)) || 0) * 100)), 0);
  const of = (bps: number) => (subtotal > 0 ? Math.round((subtotal * bps) / 10_000) : 0), t = tax ? of(tax.tax_bps) + of(tax.pst_bps) : 0;
  return { subtotal, tax: t, total: subtotal + t };
}
