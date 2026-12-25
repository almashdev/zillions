// Sizes in the order people read them: smallest first, then anything unknown by name.
const ORDER = ['XXS', '2XS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '2XL', 'XXXL', '3XL', '4XL', '5XL', '6XL'];
const rank = (s: string) => { const i = ORDER.indexOf(s.toUpperCase()); return i < 0 ? ORDER.length : i; };
export const bySize = (a: string, b: string): number => rank(a) - rank(b) || a.localeCompare(b, 'en', { numeric: true });
/** 2XL and larger, however it is written (2XL, XXL, 3XLT, 2XL/3XL). An extra small (2XS) is not. */
export const isBigSize = (s: string): boolean => /^(X{2,}L|[2-9]XL?|1\dXL)(T|\/.*)?$/i.test(s.trim());
export const bigPieces = (sizes: Record<string, number> | null | undefined): number => Object.entries(sizes ?? {}).reduce((n, [s, q]) => n + (isBigSize(s) && Number.isInteger(q) && q > 0 ? q : 0), 0);
/** "M x 12, L x 8": the sizes of a line, or an empty text when none are set. */
export const sizeText = (sizes: Record<string, number> | null | undefined): string =>
  Object.entries(sizes ?? {}).filter(([, n]) => Number(n) > 0).sort(([a], [b]) => bySize(a, b)).map(([s, n]) => `${s} x ${n}`).join(', ');
