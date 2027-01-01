/** A typed amount without its signs: "$1,250.00" is 1250.00. A comma with one or two digits after it is the decimal comma of a
 *  French phone or keyboard, so "12,50" is 12.50 and never 1,250. */
export function typedMoney(v: unknown): string {
  const t = String(v ?? '').replace(/[$%\s]/g, ''), dec = /^(-?[\d.,]*),(\d{1,2})$/.exec(t);
  return dec ? `${dec[1]!.replace(/[.,]/g, '') || '0'}.${dec[2]}` : t.replace(/,/g, '');
}
