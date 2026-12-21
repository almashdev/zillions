// The show part of the games (ported, see db/migrations/0016_r1_finish.sql). The prize is always the one the database drew
// before the game opened; what the coin or the dice show never changes it.
export type GameKind = "wheel" | "scratch" | "cups" | "coin" | "dice" | "jar";
export const GAME_KINDS: GameKind[] = ["wheel", "scratch", "cups", "coin", "dice", "jar"];
export type CoinSide = "heads" | "tails";
export const coinFlip = (r: () => number): CoinSide => (r() < 0.5 ? "heads" : "tails");
export const dieFace = (r: () => number): number => Math.min(6, 1 + Math.floor(r() * 6));
export const GAME_TITLE: Record<GameKind, string> = { wheel: "Spin the wheel", scratch: "Scratch the card", cups: "Pick a cup", coin: "Flip the coin", dice: "Roll the dice", jar: "Guess the cookies" };
export interface GameProps { prize: string; reduced: boolean; onReveal: () => void }
