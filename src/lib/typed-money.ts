import { amountText } from '@almash/kit/native-app/typing';

/** A typed amount or percentage as Number() reads it: the kit's reading ("$1,250" is 1250, "12,50" is 12.50, "0,005" is 0.005), without a
 *  percent sign, and with a digit on both sides of the point, because the forms ask for one: ".5" is 0.5 and "12," is 12. */
export const typedMoney = (v: unknown): string => amountText(String(v ?? '').replace(/%/g, '')).replace(/^(-?)\./, (_, sign: string) => `${sign}0.`).replace(/(\d)\.$/, '$1');
