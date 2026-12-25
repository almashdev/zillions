// The picture tools of the designer, as plain maths on pixels: remove an even background, cut empty margins, turn a picture
// into one ink colour. No browser and no service is needed. The work is a generator that pauses often, so the page that runs it
// (src/features/editor/picture.ts) can let a phone breathe; `finish` runs it in one go.
export interface Pixels { data: Uint8ClampedArray; width: number; height: number }
export interface Box { x: number; y: number; w: number; h: number }
/** What was asked of a picture. It is always worked out again from the original, so no step loses quality to another. */
export interface Edit { clear?: { /** 1 to 100: how far from the background colour still counts as background. */ amount: number; /** Also the holes the edge cannot reach, as in an O. */ inside: boolean }; trim?: boolean; ink?: string }
export const START_AMOUNT = 25;
export type Edge = { kind: "clear" } | { kind: "busy" } | { kind: "even"; colour: [number, number, number] };
export type Refusal = "busy" | "clear" | "empty";
/** `crop` is the part of the original that is left; `full` says there was no margin to cut. */
export type Edited = { ok: true; pixels: Pixels; crop: Box; full: boolean } | { ok: false; why: Refusal };

const SEEN = 8;          // an alpha under this cannot be seen
const EVEN = 24;         // two colours this close are the same background, also after JPEG
const BATCH = 1 << 16;   // pixels between two pauses

export const finish = <T>(work: Generator<void, T>): T => { for (;;) { const r = work.next(); if (r.done) return r.value; } };

const away = (d: Uint8ClampedArray, i: number, c: readonly number[]) => Math.max(Math.abs(d[i]! - c[0]!), Math.abs(d[i + 1]! - c[1]!), Math.abs(d[i + 2]! - c[2]!));
function rim(width: number, height: number): number[] {
  const out: number[] = [];
  for (let x = 0; x < width; x++) { out.push(x); if (height > 1) out.push((height - 1) * width + x); }
  for (let y = 1; y < height - 1; y++) { out.push(y * width); if (width > 1) out.push(y * width + width - 1); }
  return out;
}

/** What runs along the edge of a picture: nothing, one even colour, or a busy scene. A logo may touch the edge a little. */
export function edgeOf({ data, width, height }: Pixels): Edge {
  const all = rim(width, height), solid = all.filter((n) => data[n * 4 + 3]! >= SEEN);
  if (solid.length <= all.length * 0.1) return { kind: "clear" };
  const middle = (c: number) => solid.map((n) => data[n * 4 + c]!).sort((a, b) => a - b)[solid.length >> 1]!;
  const colour: [number, number, number] = [middle(0), middle(1), middle(2)];
  return solid.filter((n) => away(data, n * 4, colour) <= EVEN).length >= solid.length * 0.85 ? { kind: "even", colour } : { kind: "busy" };
}
/** A white or nearly white box around the picture: the one the designer offers to remove. */
export const hasLightBox = (p: Pixels): boolean => { const e = edgeOf(p); return e.kind === "even" && Math.min(...e.colour) >= 225; };

function* clearBackground({ data, width, height }: Pixels, colour: readonly number[], { amount, inside }: NonNullable<Edit["clear"]>): Generator<void, Pixels> {
  const count = width * height, limit = 5 + Math.min(100, Math.max(1, amount)) * 0.95;
  const far = new Uint8Array(count), gone = new Uint8Array(count);
  for (let n = 0; n < count; n++) { far[n] = data[n * 4 + 3]! < SEEN ? 0 : away(data, n * 4, colour); if (n % BATCH === 0) yield; }
  if (inside) { for (let n = 0; n < count; n++) if (far[n]! <= limit) gone[n] = 1; }
  else {
    const line = new Int32Array(count); let end = 0;
    const visit = (n: number) => { if (!gone[n] && far[n]! <= limit) { gone[n] = 1; line[end++] = n; } };
    for (const n of rim(width, height)) visit(n);
    for (let at = 0; at < end; at++) {
      const n = line[at]!, x = n % width;
      if (x > 0) visit(n - 1); if (x < width - 1) visit(n + 1); if (n >= width) visit(n - width); if (n < count - width) visit(n + width);
      if (at % BATCH === 0) yield;
    }
  }
  yield;
  // The two pixels next to what went are a mix of the art and the background: each keeps the share that is art, in the colour of the
  // art beside it, so no light rim shows on a dark garment.
  const out = new Uint8ClampedArray(data);
  for (let n = 0; n < count; n++) {
    if (n % BATCH === 0) yield;
    if (gone[n]) { out[n * 4 + 3] = 0; continue; }
    const x = n % width, y = (n - x) / width; let near = false, most = far[n]!;
    for (let v = Math.max(0, y - 2); v <= Math.min(height - 1, y + 2); v++) for (let u = Math.max(0, x - 2); u <= Math.min(width - 1, x + 2); u++) {
      const m = v * width + u; if (gone[m]) near = true; else if (far[m]! > most) most = far[m]!;
    }
    if (!near || !most) continue;
    const share = far[n]! / most, strength = share * Math.min(1, Math.max(0, (most - limit) / limit));
    for (let c = 0; c < 3; c++) out[n * 4 + c] = colour[c]! + (data[n * 4 + c]! - colour[c]!) / share;
    out[n * 4 + 3] = data[n * 4 + 3]! * strength;
  }
  return { data: out, width, height };
}

/** The part of a picture that shows: not transparent, and not the even colour of its own edge. Null when nothing shows. */
export function* shownPart({ data, width, height }: Pixels, colour: readonly number[] | null): Generator<void, Box | null> {
  let left = width, right = -1, top = height, bottom = -1;
  for (let n = 0; n < width * height; n++) {
    if (n % BATCH === 0) yield;
    if (data[n * 4 + 3]! < SEEN || (colour && away(data, n * 4, colour) <= EVEN)) continue;
    const x = n % width, y = (n - x) / width;
    if (x < left) left = x; if (x > right) right = x; if (y < top) top = y; if (y > bottom) bottom = y;
  }
  return right < 0 ? null : { x: left, y: top, w: right - left + 1, h: bottom - top + 1 };
}

/** The picture after every asked step, from the original pixels, which stay as they are. */
export function* editPixels(source: Pixels, edit: Edit): Generator<void, Edited> {
  const edge = edgeOf(source); let p = source;
  if (edit.clear && edge.kind === "clear") return { ok: false, why: "clear" };
  if ((edit.clear || edit.ink) && edge.kind === "busy") return { ok: false, why: "busy" };
  // one colour on a picture with its box still there would print a full rectangle, so the box and the holes go first
  const clear = edit.clear ?? (edit.ink ? { amount: START_AMOUNT, inside: true } : null), cleared = clear !== null && edge.kind === "even";
  if (cleared) p = yield* clearBackground(p, edge.colour, clear);
  const whole: Box = { x: 0, y: 0, w: p.width, h: p.height };
  const box = edge.kind === "even" && !cleared;
  const part = (yield* shownPart(p, box ? edge.colour : null)) ?? (box ? whole : null);   // one flat colour is all picture, no margin
  if (!part) return { ok: false, why: "empty" };
  const ink = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(edit.ink ?? "");
  if (ink) {
    const rgb = [1, 2, 3].map((i) => parseInt(ink[i]!, 16)), data = new Uint8ClampedArray(p.data);
    for (let n = 0; n < data.length; n += 4) { if (n % (BATCH * 4) === 0) yield; data[n] = rgb[0]!; data[n + 1] = rgb[1]!; data[n + 2] = rgb[2]!; }
    p = { ...p, data };
  }
  const full = part.w === whole.w && part.h === whole.h;
  if (!edit.trim || full) return { ok: true, pixels: p, crop: whole, full };
  const data = new Uint8ClampedArray(part.w * part.h * 4);
  for (let y = 0; y < part.h; y++) { const from = ((part.y + y) * p.width + part.x) * 4; data.set(p.data.subarray(from, from + part.w * 4), y * part.w * 4); }
  return { ok: true, pixels: { data, width: part.w, height: part.h }, crop: part, full };
}
