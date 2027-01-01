// The room a screen has, from the window and its safe areas (iPhone Duo keeps 84 points free on one side). Never from the
// device's name or which way up it is: folding, turning and sharing the screen only change these numbers. Pure, tested.
export const PAIR_AT = 720;     // from here two parts of a page stand side by side
const TEXT_MAX = 640;           // the widest one column of a page gets: about 75 letters a line
const PAIR_MAX = 1120;

export interface FrameSize {
  /** the width left after the safe areas */ room: number;
  /** two columns fit */ pair: boolean;
  /** the widest a page with two columns gets */ wide: number;
  /** the widest a page with one column gets */ max: number;
}
export function frameOf(width: number, left: number, right: number): FrameSize {
  const room = Math.max(0, width - left - right);
  const pair = room >= PAIR_AT;
  return { room, pair, wide: pair ? PAIR_MAX : TEXT_MAX, max: TEXT_MAX };
}
/** The side where the phone draws its clock in a strip of its own (iPhone Duo: 84 points). A phone held sideways only keeps its corners free there (62 at most) and shows no clock. */
export const clockSide = (left: number, right: number): 'left' | 'right' | null => (Math.max(left, right) < 70 ? null : right >= left ? 'right' : 'left');
/** The size of the home heading: its longest line fills the room, between 28 and 56 points (a capital of the display face is 0.41 of its size, plus 1). */
export const heroSize = (lines: readonly string[], room: number): number => {
  const longest = Math.max(1, ...lines.map((l) => l.length));
  return Math.max(28, Math.min(56, Math.floor((room / longest - 1) / 0.41)));
};
/** Columns of product tiles: two on a phone, then one more for each 220 points, five at most. */
export const tileColumns = (room: number): number => Math.min(5, Math.max(2, Math.floor(room / 220)));
/** A list cut into rows of `n`, so the number of columns can change without a new list (a new list starts at the top again). */
export function inRows<T>(items: readonly T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += n) out.push(items.slice(i, i + n));
  return out;
}
/** Where to scroll when a page of two columns becomes one or back: `first` is the height of the first part in one column. */
export function keepPlace(was: { pair: boolean; part: 0 | 1; y: number }, first: number): { part: 0 | 1; y: number } {
  if (was.pair) return { part: 0, y: was.part === 1 ? first + was.y : was.y };
  return was.y >= first ? { part: 1, y: was.y - first } : { part: 0, y: was.y };
}
/** Where a page `high` tall shows what it showed at `was.y` when it was `was.high` tall. */
export const stayAt = (was: { y: number; high: number }, high: number): number => (was.high > 0 ? Math.round((was.y * high) / was.high) : was.y);
/** Cards in two columns, each right under the one above it: how far up each card moves from its place in a row, and how much shorter the whole becomes.
 *  The cards stay children of one box, so what somebody typed stays when a phone is folded. `null` until every height is known. */
export function packed(heights: readonly (number | undefined)[], gap: number): { up: number[]; less: number } | null {
  if (heights.some((h) => h === undefined)) return null;
  const col = [0, 0], up: number[] = [];
  let row = 0;
  heights.forEach((h, i) => { up.push(row - col[i % 2]!); col[i % 2]! += h! + gap; if (i % 2 || i === heights.length - 1) row += Math.max(h!, i % 2 ? heights[i - 1]! : 0) + gap; });
  return { up, less: row - Math.max(...col) };
}
