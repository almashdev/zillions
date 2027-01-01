// A phone set to a region that writes 12,50 has a comma on its number keys and no point. Every amount here is read with a point.
const COMMA = new Intl.NumberFormat().format(1.5).includes(',');
export const withPoint = (v: string, comma = COMMA): string => (comma ? v.replace(/,/g, '.') : v);
