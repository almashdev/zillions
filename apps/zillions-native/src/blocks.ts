// Made by scripts/app-copies.mjs from src/features/mobile/blocks.ts. Do not edit it here.
// A page of the site as the pieces the phone app draws: made by ./screens.ts, drawn by the app (src/screens/Page.tsx there). The
// app holds a copy of this file made by scripts/app-copies.mjs, and tests/unit/app-copies.test.ts fails when they differ.
export type Run = { text: string; href?: string; bold?: boolean };
/** A garment to draw (src/lib/garments): its kind, the side seen, its colour and, when marked, the place of the print. */
export interface Art { type: string; side: string; hex: string; place?: string }
export type Block =
  | { t: 'h'; level: 1 | 2 | 3; text: string }
  | { t: 'p'; runs: Run[] }
  | { t: 'list'; ordered: boolean; items: Run[][] }
  | { t: 'img'; src: string; alt: string }
  | { t: 'art'; items: Art[]; alt: string }
  | { t: 'table'; head: string[]; rows: string[][]; /** the page a row opens */ to?: Array<string | null>; /** the cell of a row to show in bold (-1 for none) */ best?: number[] }
  | { t: 'cta'; label: string; href: string }
  | { t: 'kick'; text: string }
  | { t: 'link'; title: string; detail?: string; href: string; art?: Art }
  | { t: 'facts'; items: Array<{ value: string; label: string }> }
  | { t: 'bars'; title: string; rows: Array<{ label: string; text: string; pct: number }> }
  | { t: 'fold'; title: string; blocks: Block[]; open?: boolean }
  | { t: 'card'; blocks: Block[] }
  /** something the visitor works with (a calculator, a form): the app draws its own (src/tools), opened with these choices */
  | { t: 'tool'; name: string; with: Record<string, unknown> };
