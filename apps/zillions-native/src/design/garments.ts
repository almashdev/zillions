// Made by scripts/app-copies.mjs from src/lib/garments/index.ts. Do not edit it here.
// The drawings of the garments: one source for the site, the designer, the saved order pictures and the app. Pure data
// and maths, nothing from React, nothing to import. The app holds a copy of this file made by scripts/app-copies.mjs, and
// tests/unit/app-copies.test.ts fails when the two differ.
// Every drawing is a flat lay on a 500 by 500 canvas. On a top, 12.5 units are one inch, so a 14 inch print is 175 wide.
// A shape says what it is (body, shade, seam) and never a colour: draw() gives it the colour of the chosen garment.
export const CANVAS = 500;
export type GarmentSide = "front" | "back" | "left" | "right" | "under";
export interface PrintBox { x: number; y: number; w: number; h: number; turn?: number }
/** One path, ready to paint. A gradient changes only its opacity: along a line, or outwards from the centre of an oval (a unit circle put in place by its matrix). */
export interface Drawn { d: string; fill?: string; stroke?: string; width?: number; dash?: string; opacity?: number; gradient?: { color: string; stops: Array<[number, number]>; from?: [number, number]; to?: [number, number]; round?: { matrix: number[] } } }
type Paint = "body" | "inside" | "trim" | "shade" | "light" | "seam" | "stitch" | "outline" | "metal" | "cord";
interface Shape { d: string; paint: Paint; o?: number; w?: number; from?: [number, number]; to?: [number, number]; stops?: Array<[number, number]>; matrix?: number[] }

// ------------------------------------------------------------------ drawing helpers
const r1 = (n: number) => Math.round(n * 10) / 10;
type Pt = [number, number];
interface Seg { c: string; p: Pt[] }
const read = (d: string): Seg[] => [...d.matchAll(/([MLC])([^MLCZ]*)/g)].map((m) => {
  const n = (m[2]!.match(/-?[\d.]+/g) ?? []).map(Number); const p: Pt[] = [];
  for (let i = 0; i < n.length; i += 2) p.push([n[i]!, n[i + 1]!]);
  return { c: m[1]!, p };
});
const write = (s: Seg[]) => s.map((x) => x.c + x.p.map((p) => `${r1(p[0])} ${r1(p[1])}`).join(" ")).join("");
/** The same path on the other side of the centre line. Paths here use M, L and C with one command for each step. */
const flip = (d: string) => write(read(d).map((s) => ({ c: s.c, p: s.p.map(([x, y]): Pt => [CANVAS - x, y]) }))) + (d.endsWith("Z") ? "Z" : "");
/** A closed shape from its left half, drawn from the top centre to the bottom centre. */
function whole(half: string): string {
  const s = read(half); const out = [...s]; const f = read(flip(half));
  for (let i = f.length - 1; i > 0; i--) {
    const end = f[i - 1]!.p.at(-1)!;
    out.push(f[i]!.c === "C" ? { c: "C", p: [f[i]!.p[1]!, f[i]!.p[0]!, end] } : { c: "L", p: [end] });
  }
  return write(out) + "Z";
}
const over = (m: number[]) => [-m[0]!, m[1]!, -m[2]!, m[3]!, CANVAS - m[4]!, m[5]!];
const both = (s: Shape): Shape[] => [s, { ...s, d: flip(s.d), ...(s.from && s.to ? { from: [CANVAS - s.from[0], s.from[1]], to: [CANVAS - s.to[0], s.to[1]] } : {}), ...(s.matrix ? { matrix: over(s.matrix) } : {}) }];
const seam = (d: string, o = 1, w = 1.6): Shape => ({ d, paint: "seam", o, w });
const stitch = (d: string, o = 0.75): Shape => ({ d, paint: "stitch", o, w: 1.1 });
const glow = (d: string, paint: "shade" | "light", from: Pt, to: Pt, stops: Array<[number, number]>): Shape => ({ d, paint, from, to, stops });
/** A soft crease from a to b: dark on one side of the line, light on the other, both fading out to the ends. `bend` curves it. */
function fold(a: Pt, b: Pt, w: number, o = 1, bend = 0): Shape[] {
  const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
  const at = (t: number, off: number): Pt => [a[0] + dx * t - uy * off, a[1] + dy * t + ux * off];
  const c = at(0.5, bend * 0.75);
  const half = (side: number, paint: "shade" | "light", by: number): Shape => ({
    d: write([{ c: "M", p: [a] }, { c: "C", p: [at(0.3, bend), at(0.7, bend), b] }, { c: "L", p: [at(1, side + bend)] }, { c: "L", p: [at(0, side + bend)] }]) + "Z", paint,
    matrix: [ux * len * 0.5, uy * len * 0.5, -uy * Math.abs(side), ux * Math.abs(side), c[0], c[1]].map(r1), stops: [[0, by * o], [0.3, by * o * 0.62], [0.65, by * o * 0.18], [1, 0]] });
  return [half(w * 1.25, "shade", 1), half(-w * 1.1, "light", 0.9)];
}
/** The fine lines of ribbed knit, between two edges. */
const ribs = (a: Pt, b: Pt, c: Pt, d: Pt, n: number, o = 0.4): Shape => seam(Array.from({ length: n - 1 }, (_, i) => { const t = (i + 1) / n; const m = (p: Pt, q: Pt) => `${r1(p[0] + (q[0] - p[0]) * t)} ${r1(p[1] + (q[1] - p[1]) * t)}`; return `M${m(a, b)}L${m(c, d)}`; }).join(""), o, 0.9);
const dot = (x: number, y: number, r: number): string => { const k = r * 0.552; return `M${x} ${y - r}C${x + k} ${y - r} ${x + r} ${y - k} ${x + r} ${y}C${x + r} ${y + k} ${x + k} ${y + r} ${x} ${y + r}C${x - k} ${y + r} ${x - r} ${y + k} ${x - r} ${y}C${x - r} ${y - k} ${x - k} ${y - r} ${x} ${y - r}Z`; };

// ------------------------------------------------------------------ tops
const TORSO: Array<[number, number]> = [[0, 0.75], [0.1, 0.28], [0.26, 0], [0.74, 0], [0.9, 0.28], [1, 0.75]];
interface TopPlan { y: number; long: boolean; rib: boolean }
const PLAN: Record<string, TopPlan> = {
  "t-shirt": { y: 0, long: false, rib: false }, polo: { y: 0, long: false, rib: false }, "long-sleeve": { y: 0, long: true, rib: false },
  crewneck: { y: 0, long: true, rib: true }, hoodie: { y: 28, long: true, rib: true }, jacket: { y: 8, long: true, rib: true }
};
function top({ y, long, rib }: TopPlan, back: boolean): Shape[] {
  const Y = (n: number) => n + y, hem = Y(446);
  const torso = `C137 ${Y(262)} 134 ${Y(360)} ${rib ? 138 : 131} ${hem - 6}C170 ${hem + 3} 212 ${hem + 5} 250 ${hem + 5}`;
  const shoulder = `M250 ${Y(74)}C232 ${Y(74)} 216 ${Y(70)} 204 ${Y(60)}C182 ${Y(71)} 156 ${Y(79)} 130 ${Y(90)}`;
  const body = whole(long
    ? `${shoulder}C100 ${Y(104)} 88 ${Y(146)} 78 ${Y(208)}C68 ${Y(276)} 56 ${Y(338)} 44 ${Y(398)}C54 ${Y(407)} 70 ${Y(411)} 83 ${Y(409)}C98 ${Y(344)} 116 ${Y(272)} 135 ${Y(204)}${torso}`
    : `${shoulder}C102 ${Y(102)} 80 ${Y(130)} 42 ${Y(192)}C60 ${Y(208)} 84 ${Y(219)} 107 ${Y(225)}C116 ${Y(208)} 125 ${Y(196)} 134 ${Y(187)}${torso}`);
  const arm = long ? `M130 ${Y(90)}C100 ${Y(104)} 88 ${Y(146)} 78 ${Y(208)}C68 ${Y(276)} 56 ${Y(338)} 44 ${Y(398)}C54 ${Y(407)} 70 ${Y(411)} 83 ${Y(409)}C98 ${Y(344)} 116 ${Y(272)} 135 ${Y(204)}C147 ${Y(166)} 146 ${Y(122)} 130 ${Y(90)}Z`
    : `M130 ${Y(90)}C102 ${Y(102)} 80 ${Y(130)} 42 ${Y(192)}C60 ${Y(208)} 84 ${Y(219)} 107 ${Y(225)}C116 ${Y(208)} 125 ${Y(196)} 134 ${Y(187)}C146 ${Y(156)} 145 ${Y(120)} 130 ${Y(90)}Z`;
  const pit = Y(long ? 204 : 187);
  const armFolds: Shape[] = long
    ? [...fold([128, Y(206)], [92, Y(262)], 13, 0.8, -4), ...fold([80, Y(224)], [106, Y(262)], 12, 0.6, 5), ...fold([72, Y(268)], [98, Y(300)], 11, 0.55, 5), ...fold([98, Y(322)], [66, Y(350)], 10, 0.5, 4), ...fold([116, Y(116)], [98, Y(196)], 14, 0.45, 5)]
    : [...fold([122, Y(194)], [86, Y(150)], 15, 0.75, 5), ...fold([110, Y(214)], [70, Y(172)], 12, 0.45, 4), ...fold([124, Y(108)], [92, Y(140)], 12, 0.4, -4)];
  const cuff: Shape[] = long
    ? rib ? [seam(`M51 ${Y(362)}C64 ${Y(370)} 80 ${Y(373)} 92 ${Y(371)}`), ribs([51, Y(363)], [92, Y(372)], [45, Y(398)], [83, Y(409)], 13), glow(`M51 ${Y(362)}C64 ${Y(370)} 80 ${Y(373)} 92 ${Y(371)}L83 ${Y(409)}C70 ${Y(411)} 54 ${Y(407)} 44 ${Y(398)}Z`, "shade", [66, Y(368)], [62, Y(400)], [[0, 0.65], [0.35, 0.15], [1, 0.3]])]
      : [stitch(`M47 ${Y(385)}C59 ${Y(393)} 74 ${Y(397)} 86 ${Y(396)}`), stitch(`M46 ${Y(389)}C58 ${Y(397)} 73 ${Y(401)} 85 ${Y(400)}`)]
    : [stitch(`M47 ${Y(184)}C66 ${Y(199)} 88 ${Y(210)} 111 ${Y(216)}`), stitch(`M50 ${Y(179)}C69 ${Y(194)} 91 ${Y(205)} 114 ${Y(211)}`)];
  const lower = rib ? hem - 40 : hem;
  return [
    { d: body, paint: "body" },
    glow(whole(`M250 ${Y(74)}C232 ${Y(74)} 216 ${Y(70)} 204 ${Y(60)}C182 ${Y(71)} 156 ${Y(79)} 130 ${Y(90)}C145 ${Y(120)} 146 ${Y(156)} 135 ${pit}${torso}`), "shade", [131, 0], [369, 0], TORSO),
    ...both(glow(arm, "shade", long ? [66, Y(290)] : [70, Y(150)], long ? [112, Y(300)] : [122, Y(212)], [[0, 0.3], [0.35, 0], [0.6, 0.12], [1, 0.7]])),
    ...[...armFolds, ...cuff].flatMap(both),
    // the long soft creases a real shirt has when it lies flat: from the armpits in, and up from the hem
    ...fold([140, pit + 8], [196, pit + 78], 26, 0.75, -10), ...fold([362, pit + 6], [300, pit + 60], 24, 0.7, 9),
    ...fold([146, pit + 74], [214, pit + 128], 22, 0.42, -8), ...fold([358, pit + 92], [292, pit + 134], 22, 0.42, 8),
    ...fold([178, lower - 4], [196, lower - 132], 22, 0.5, 7), ...fold([322, lower - 2], [298, lower - 116], 24, 0.5, -8), ...fold([246, lower - 2], [254, lower - 84], 18, 0.3, 4),
    ...(back ? [...fold([196, Y(104)], [214, Y(212)], 18, 0.3, 5), ...fold([306, Y(104)], [288, Y(212)], 18, 0.3, -5)] : [...fold([168, Y(98)], [204, Y(176)], 16, 0.35, 5), ...fold([332, Y(98)], [298, Y(172)], 16, 0.32, -5)]),
    ...both(seam(`M130 ${Y(90)}C145 ${Y(120)} 146 ${Y(156)} 135 ${pit}`)), ...both(seam(`M134 ${Y(91)}C149 ${Y(121)} 150 ${Y(156)} 139 ${pit - 4}`, 0.35, 1)),
    ...(rib ? [seam(`M137 ${lower}C170 ${lower + 8} 330 ${lower + 8} 363 ${lower}`), ribs([138, lower + 1], [362, lower + 1], [139, hem - 6], [361, hem - 6], 56), glow(`M137 ${lower}C170 ${lower + 8} 330 ${lower + 8} 363 ${lower}L362 ${hem - 6}C330 ${hem + 6} 170 ${hem + 6} 138 ${hem - 6}Z`, "shade", [250, lower], [250, hem], [[0, 0.7], [0.35, 0.12], [1, 0.4]])]
      : [stitch(`M131 ${hem - 17}C170 ${hem - 8} 330 ${hem - 8} 369 ${hem - 17}`), stitch(`M131 ${hem - 13}C170 ${hem - 4} 330 ${hem - 4} 369 ${hem - 13}`)]),
    { d: body, paint: "outline" }
  ];
}
const crew = (back: boolean): Shape[] => back
  ? [{ d: "M204 60C216 70 232 74 250 74C268 74 284 70 296 60L301 62C290 80 270 87 250 87C230 87 210 80 199 62Z", paint: "trim" }, ribs([205, 62], [295, 62], [201, 66], [299, 66], 1), seam("M199 62C210 80 230 87 250 87C270 87 290 80 301 62"), stitch("M194 65C207 85 229 92 250 92C271 92 293 85 306 65", 0.5), seam("M204 60C216 70 232 74 250 74C268 74 284 70 296 60", 0.8)]
  : [{ d: "M204 60C216 68 232 71 250 71C268 71 284 68 296 60C292 92 272 106 250 106C228 106 208 92 204 60Z", paint: "inside" },
    { d: "M204 60C216 68 232 71 250 71C268 71 284 68 296 60L294 68C283 76 268 81 250 81C232 81 217 76 206 68Z", paint: "trim" }, seam("M204 60C216 68 232 71 250 71C268 71 284 68 296 60", 0.7), seam("M206 68C217 76 232 81 250 81C268 81 283 76 294 68", 0.7),
    { d: "M204 60C208 92 228 106 250 106C272 106 292 92 296 60L307 64C302 102 277 119 250 119C223 119 198 102 193 64Z", paint: "trim" },
    glow("M193 64C198 102 223 119 250 119C277 119 302 102 307 64L312 66C308 110 279 128 250 128C221 128 192 110 188 66Z", "shade", [250, 116], [250, 129], [[0, 0.8], [1, 0]]),
    seam("M193 64C198 102 223 119 250 119C277 119 302 102 307 64"), seam("M204 60C208 92 228 106 250 106C272 106 292 92 296 60", 0.9), stitch("M188 66C193 106 220 124 250 124C280 124 307 106 312 66", 0.45)];

const hood = (back: boolean): Shape[] => {
  const shell = whole("M250 14C206 14 178 42 177 84C177 106 175 120 166 130C194 150 226 162 250 170");
  if (back) return [
    { d: whole("M250 14C206 14 178 42 177 84C177 104 175 114 166 124C196 138 226 142 250 142"), paint: "body" },
    glow(whole("M250 14C206 14 178 42 177 84C177 104 175 114 166 124C196 138 226 142 250 142"), "shade", [176, 0], [324, 0], [[0, 0.8], [0.22, 0.1], [0.5, 0], [0.78, 0.1], [1, 0.8]]),
    ...fold([196, 118], [212, 48], 16, 0.55, -6), ...fold([304, 118], [288, 48], 16, 0.55, 6),
    seam("M250 14L250 142", 0.8), stitch("M245 15L245 141", 0.4), stitch("M255 15L255 141", 0.4),
    glow("M166 124C196 138 226 142 250 142C274 142 304 138 334 124L338 132C306 152 276 157 250 157C224 157 194 152 162 132Z", "shade", [250, 136], [250, 157], [[0, 1], [1, 0]]),
    seam("M166 124C196 138 226 142 250 142C274 142 304 138 334 124"), { d: "M166 124C175 114 177 104 177 84C178 42 206 14 250 14C294 14 322 42 323 84C323 104 325 114 334 124", paint: "outline" }];
  return [
    { d: shell, paint: "body" }, glow(shell, "shade", [176, 0], [324, 0], [[0, 0.8], [0.2, 0.05], [0.8, 0.05], [1, 0.8]]),
    { d: whole("M250 34C221 34 202 60 204 94C207 122 232 136 250 154"), paint: "inside" },
    glow(whole("M250 34C221 34 202 60 204 94C207 122 232 136 250 154"), "shade", [250, 34], [250, 150], [[0, 0.9], [0.6, 0.2], [1, 0.7]]),
    seam("M250 36L250 112", 0.5), ...both(seam("M224 104C232 110 240 113 250 113", 0.6)),
    { d: "M224 106C240 114 260 114 276 106L286 116C278 132 262 142 250 154C238 142 222 132 214 116Z", paint: "inside", o: 0.6 },
    ...both(stitch("M250 25C214 25 194 56 196 95C199 126 226 142 246 160", 0.6)),
    ...both(seam("M250 34C221 34 202 60 204 94C207 122 232 136 250 154")),
    ...fold([184, 110], [196, 46], 12, 0.6, -5), ...fold([316, 110], [304, 46], 12, 0.6, 5),
    glow("M166 130C194 150 226 162 250 170C274 162 306 150 334 130L338 140C308 162 276 175 250 184C224 175 192 162 162 140Z", "shade", [250, 158], [250, 184], [[0, 0.95], [1, 0]]),
    seam("M166 130C194 150 226 162 250 170C274 162 306 150 334 130"), { d: "M166 130C175 120 177 106 177 84C178 42 206 14 250 14C294 14 322 42 323 84C323 106 325 120 334 130", paint: "outline" },
    ...both({ d: dot(227, 146, 3.4), paint: "metal" }),
    { d: "M227 148C224 172 231 196 228 224", paint: "cord" }, { d: "M273 148C277 168 270 190 273 214", paint: "cord" }, { d: "M228 224L227.5 234", paint: "metal", w: 4.5 }, { d: "M273 214L273.5 224", paint: "metal", w: 4.5 }];
};
const pouch: Shape[] = [
  { d: "M194 322L306 322C312 346 326 368 344 386L344 438C290 443 210 443 156 438L156 386C174 368 188 346 194 322Z", paint: "body" },
  ...fold([182, 430], [204, 362], 18, 0.5, 5), ...fold([318, 430], [300, 370], 18, 0.45, -5),
  glow("M194 322L306 322C312 346 326 368 344 386L344 436L156 436L156 386C174 368 188 346 194 322Z", "shade", [250, 314], [250, 350], [[0, 0.35], [1, 0]]),
  seam("M194 322L306 322C312 346 326 368 344 386L344 434M194 322C188 346 174 368 156 386L156 434"), stitch("M196 327L304 327"), ...both(stitch("M201 322C195 349 181 372 162 390")),
  ...both(glow("M194 322C188 346 174 368 156 386L150 380C166 364 180 342 186 320Z", "shade", [178, 356], [168, 348], [[0, 0.9], [1, 0]]))
];
const polo = (back: boolean): Shape[] => back
  ? [{ d: whole("M250 52C230 52 212 54 202 58C196 66 192 76 190 88C208 95 230 98 250 98"), paint: "trim" }, glow(whole("M250 52C230 52 212 54 202 58C196 66 192 76 190 88C208 95 230 98 250 98"), "shade", [250, 52], [250, 98], [[0, 0.5], [0.4, 0], [1, 0.25]]),
    glow("M190 88C208 95 230 98 250 98C270 98 292 95 310 88L313 94C294 104 272 108 250 108C228 108 206 104 187 94Z", "shade", [250, 96], [250, 109], [[0, 0.9], [1, 0]]), { d: whole("M250 52C230 52 212 54 202 58C196 66 192 76 190 88C208 95 230 98 250 98"), paint: "outline" }]
  : [{ d: "M206 58C220 50 280 50 294 58L272 108L250 122L228 108Z", paint: "inside" }, { d: "M208 60C222 66 278 66 292 60L289 68C276 74 224 74 211 68Z", paint: "trim" }, seam("M211 68C224 74 276 74 289 68", 0.6),
    { d: "M238 100L262 100L262 198L238 198Z", paint: "trim" }, glow("M262 100L270 104L270 198L262 198Z", "shade", [262, 150], [271, 150], [[0, 0.8], [1, 0]]), seam("M238 104L238 198L262 198L262 104"), stitch("M241.5 110L241.5 194.5L258.5 194.5L258.5 110"),
    ...[126, 152, 178].flatMap((y): Shape[] => [{ d: dot(250, y, 4), paint: "metal" }, { d: dot(250, y, 1.2), paint: "seam", o: 0.8, w: 0.9 }]),
    ...both({ d: "M206 56C194 62 186 72 180 86C190 104 206 122 224 136C232 124 241 113 250 104C232 92 214 76 206 56Z", paint: "trim" }),
    ...both(glow("M180 86C190 104 206 122 224 136C232 124 241 113 250 104L252 110C243 120 234 132 227 146C206 132 186 112 175 90Z", "shade", [204, 116], [198, 124], [[0, 0.9], [1, 0]])),
    ...both(glow("M206 56C194 62 186 72 180 86C190 104 206 122 224 136C232 124 241 113 250 104C232 92 214 76 206 56Z", "shade", [226, 84], [200, 112], [[0, 0.6], [0.3, 0.1], [1, 0]])),
    ...both(seam("M206 56C194 62 186 72 180 86C190 104 206 122 224 136C232 124 241 113 250 104C232 92 214 76 206 56Z", 1.1)), ...both(stitch("M185 86C194 102 208 117 223 129C230 119 237 111 243 105", 0.45))];
const jacket = (back: boolean): Shape[] => back
  ? [...both(seam("M144 128C184 142 222 146 250 146", 0.8)), ...both(stitch("M144 132C184 146 222 150 250 150", 0.45)),
    { d: whole("M250 40C226 40 208 42 200 48C196 58 195 70 196 80C214 88 232 90 250 90"), paint: "trim" }, glow(whole("M250 40C226 40 208 42 200 48C196 58 195 70 196 80C214 88 232 90 250 90"), "shade", [196, 0], [304, 0], [[0, 0.7], [0.3, 0], [0.7, 0], [1, 0.7]]), seam("M196 80C214 88 232 90 250 90C268 90 286 88 304 80"), { d: whole("M250 40C226 40 208 42 200 48C196 58 195 70 196 80C214 88 232 90 250 90"), paint: "outline" }]
  : [{ d: "M204 52C222 44 278 44 296 52L284 84L250 108L216 84Z", paint: "inside" }, seam("M210 62C226 56 274 56 290 62", 0.6),
    ...both(glow("M250 108L237 108L237 456L250 456Z", "shade", [250, 300], [237, 300], [[0, 0.7], [1, 0]])),
    ...both({ d: "M204 46C196 54 192 66 192 78C208 96 228 110 250 118L250 98C232 88 214 70 204 46Z", paint: "trim" }), ...both(seam("M204 46C196 54 192 66 192 78C208 96 228 110 250 118L250 98C232 88 214 70 204 46Z", 1.1)),
    ...both(glow("M192 78C208 96 228 110 250 118L250 126C226 118 204 102 188 84Z", "shade", [220, 102], [216, 111], [[0, 0.9], [1, 0]])),
    ...both(seam("M144 142C180 148 212 150 246 150", 0.75)), ...both(stitch("M144 146C180 152 212 154 246 154", 0.45)),
    { d: "M250 98L250 454", paint: "cord", w: 7, o: 0.9 }, { d: "M250 100L250 454", paint: "metal", w: 2.6, o: 0.9 }, ...both(stitch("M242 122L242 452", 0.6)),
    { d: "M246 112L254 112L255 134C253 138 247 138 245 134Z", paint: "metal" }, ...both({ d: "M168 316L186 388", paint: "cord", w: 5 }), ...both({ d: "M168 316L186 388", paint: "metal", w: 1.6 }), ...both(seam("M162 314L180 390M174 312L193 387", 0.55, 1.1))];

// ------------------------------------------------------------------ bag, box and hats
const tote: Shape[] = (() => {
  const bag = "M112 158L388 158C392 250 398 350 402 462C300 470 200 470 98 462C102 350 108 250 112 158Z";
  const strap = (d: string, back: boolean): Shape[] => [{ d, paint: "outline", w: 21 }, { d, paint: "body", w: 18 }, ...(back ? [{ d, paint: "shade", o: 0.8, w: 18 } as Shape] : [])];
  return [
    ...strap("M186 166C184 70 208 34 250 34C292 34 316 70 314 166", true), ...strap("M178 186C172 88 196 48 250 48C304 48 328 88 322 186", false), stitch("M171 180C165 80 194 40 250 40C306 40 335 80 329 180", 0.6), stitch("M185 180C181 96 204 56 250 56C296 56 319 96 315 180", 0.6),
    { d: bag, paint: "body" }, glow(bag, "shade", [98, 0], [402, 0], [[0, 0.7], [0.09, 0.18], [0.24, 0], [0.76, 0], [0.91, 0.18], [1, 0.7]]), glow(bag, "shade", [250, 330], [250, 468], [[0, 0], [1, 0.45]]),
    ...both({ d: "M169 158L187 158L187 200L169 200Z", paint: "body" }), ...both(seam("M169 160L169 200L187 200L187 160", 0.9)), ...both(stitch("M172 184L184 184L184 197L172 197ZM172 184L184 197M184 184L172 197", 0.9)),
    ...fold([122, 220], [168, 340], 24, 0.55, -9), ...fold([378, 214], [336, 330], 24, 0.5, 9), ...fold([106, 448], [186, 380], 24, 0.6, 8), ...fold([394, 446], [310, 384], 24, 0.55, -8), ...fold([238, 458], [252, 372], 18, 0.35, 5), ...fold([200, 200], [226, 280], 18, 0.3, 5),
    seam("M111 178L389 178", 0.55), stitch("M111 174L389 174"), { d: bag, paint: "outline" }];
})();
const box: Shape[] = [
  { d: "M90 180L250 130L410 180L410 390L250 448L90 390Z", paint: "body" }, glow("M250 232L410 180L410 390L250 448Z", "shade", [250, 300], [410, 300], [[0, 0.9], [1, 0.6]]), glow("M90 180L250 232L250 448L90 390Z", "shade", [90, 300], [250, 300], [[0, 0.35], [1, 0]]),
  glow("M90 180L250 130L410 180L250 232Z", "light", [170, 150], [330, 210], [[0, 0.9], [1, 0.2]]), seam("M90 180L250 232L410 180M250 232L250 448"), { d: "M152 160L314 211L314 262L340 253L340 203L178 152Z", paint: "trim" }, seam("M152 160L314 211L314 262L340 253L340 203L178 152Z", 0.6), { d: "M90 180L250 130L410 180L410 390L250 448L90 390Z", paint: "outline" }];

function cap(type: string, side: GarmentSide): Shape[] {
  const dad = type === "hat-dad", h = dad ? 14 : 0;   // a dad hat has a lower, softer crown
  const button = (x: number, y: number): Shape[] => [{ d: `M${x - 13} ${y + 5}C${x - 11} ${y - 7} ${x + 11} ${y - 7} ${x + 13} ${y + 5}Z`, paint: "trim" }, seam(`M${x - 13} ${y + 5}C${x - 11} ${y - 7} ${x + 11} ${y - 7} ${x + 13} ${y + 5}Z`)];
  const eyelet = (x: number, y: number): Shape[] => [{ d: dot(x, y, 5), paint: "stitch", o: 0.9 }, { d: dot(x, y, 2.4), paint: "inside" }];
  if (side === "under") {
    const brim = "M66 330C54 230 110 96 250 96C390 96 446 230 434 330C392 288 320 270 250 270C180 270 108 288 66 330Z";
    return [{ d: "M92 322C110 290 180 270 250 270C320 270 390 290 408 322C400 386 340 420 250 420C160 420 100 386 92 322Z", paint: "inside" }, glow("M92 322C110 290 180 270 250 270C320 270 390 290 408 322C400 386 340 420 250 420C160 420 100 386 92 322Z", "shade", [250, 270], [250, 420], [[0, 1], [1, 0.2]]),
      { d: "M92 322C110 290 180 270 250 270C320 270 390 290 408 322L402 344C380 310 320 296 250 296C180 296 120 310 98 344Z", paint: "trim" }, seam("M98 344C120 310 180 296 250 296C320 296 380 310 402 344", 0.8),
      { d: brim, paint: "body" }, glow(brim, "shade", [250, 96], [250, 330], [[0, 0.3], [0.3, 0], [0.7, 0.15], [1, 0.8]]), ...[12, 24, 36].map((n) => stitch(`M${66 + n} ${322 - n}C${60 + n} ${236} ${114 + n * 0.8} ${96 + n} 250 ${96 + n}C${386 - n * 0.8} ${96 + n} ${440 - n} 236 ${434 - n} ${322 - n}`, 0.5)), { d: brim, paint: "outline" }, { d: "M92 322C100 386 160 420 250 420C340 420 400 386 408 322", paint: "outline" }];
  }
  if (side === "left" || side === "right") {
    const crown = dad ? "M124 316C112 214 176 136 282 132C378 130 436 206 432 318C330 338 220 336 124 316Z" : "M124 316C106 204 158 112 278 110C382 110 438 196 432 318C330 338 220 336 124 316Z";
    const brim = dad ? "M130 296C92 300 44 324 22 366C28 376 44 376 58 370C96 352 140 340 190 334Z" : "M128 300C86 304 40 318 16 344C16 356 30 362 48 360C98 352 146 344 192 334Z";
    const shapes: Shape[] = [
      { d: crown, paint: "body" }, glow(crown, "shade", [120, 220], [434, 230], [[0, 0.3], [0.2, 0], [0.62, 0], [1, 0.8]]), glow(crown, "shade", [280, 200], [280, 334], [[0, 0], [1, 0.45]]),
      ...fold([200, 300], [184, 190 + h], 26, dad ? 0.8 : 0.35, -6), ...fold([372, 306], [388, 200 + h], 26, dad ? 0.75 : 0.35, 6), ...(dad ? fold([290, 316], [298, 210], 22, 0.5, 5) : []),
      seam(`M280 ${111 + h * 1.5}C222 ${136 + h} 196 220 204 327`), stitch(`M274 ${116 + h * 1.5}C216 ${142 + h} 190 222 198 326`), stitch(`M287 ${117 + h * 1.5}C229 ${142 + h} 203 222 211 327`), seam(`M280 ${111 + h * 1.5}C340 ${134 + h} 366 220 360 329`), stitch(`M274 ${117 + h * 1.5}C334 ${140 + h} 360 222 354 329`), stitch(`M287 ${117 + h * 1.5}C347 ${140 + h} 372 222 366 328`),
      ...eyelet(280, 168 + h), ...eyelet(386, 182 + h), stitch("M125 307C220 327 330 329 432 309"), { d: crown, paint: "outline" },
      { d: brim, paint: "body" }, glow(brim, "shade", [100, 318], [112, 362], [[0, 0], [0.5, 0.15], [1, 0.95]]), glow(brim, "light", [90, 306], [100, 336], [[0, 0.7], [1, 0]]), stitch(dad ? "M136 304C100 310 58 332 36 364" : "M136 308C96 312 54 326 32 350", 0.6), stitch(dad ? "M150 308C114 316 78 336 56 364" : "M152 312C112 318 76 332 54 354", 0.6), { d: brim, paint: "outline" }, ...button(280, 108 + h * 1.6)];
    return shapes;
  }
  const crown = whole(dad ? "M250 132C160 132 100 196 96 318C140 334 196 340 250 340" : "M250 108C150 108 92 176 92 316C140 334 196 340 250 340");
  const topY = dad ? 132 : 108;
  const shell: Shape[] = [{ d: crown, paint: "body" }, glow(crown, "shade", [92, 0], [408, 0], [[0, 0.85], [0.16, 0.25], [0.34, 0], [0.62, 0], [0.84, 0.25], [1, 0.85]]), glow(crown, "light", [230, topY], [240, topY + 120], [[0, 0.5], [1, 0]])];
  if (side === "back") {
    const gap = whole("M250 262C206 262 184 282 180 337C206 341 228 341 250 341");
    return [...shell, ...both(seam(`M250 ${topY}C186 ${topY + 14} 146 210 144 330`)), ...both(stitch(`M246 ${topY + 6}C192 ${topY + 20} 153 214 151 331`)), seam(`M250 ${topY}L250 ${type === "hat-fitted" ? 340 : 262}`), stitch(`M244 ${topY + 4}L244 ${type === "hat-fitted" ? 336 : 256}`), stitch(`M256 ${topY + 4}L256 ${type === "hat-fitted" ? 336 : 256}`),
      ...both(eyelet(200, topY + 66)[0]!), ...both(eyelet(200, topY + 66)[1]!), ...(dad ? [...fold([170, 316], [160, 220], 22, 0.6, 6), ...fold([330, 316], [340, 220], 22, 0.6, -6)] : []),
      ...both(stitch("M96 307C122 316 150 322 176 325")),
      ...(type === "hat-fitted" ? [stitch("M176 325C224 332 276 332 324 325")] : [{ d: gap, paint: "inside" } as Shape, glow(gap, "shade", [250, 262], [250, 341], [[0, 0.9], [1, 0.1]]), ...both(stitch("M250 254C200 254 176 276 172 326", 0.7)), ...both(seam("M250 262C206 262 184 282 180 337")),
        ...(dad ? [{ d: "M176 312C214 322 286 322 324 312L325 334C286 344 214 344 175 334Z", paint: "body" } as Shape, seam("M176 312C214 322 286 322 324 312L325 334C286 344 214 344 175 334Z"), { d: "M262 314L288 312L289 340L263 342Z", paint: "metal" } as Shape, seam("M268 320L282 319L283 334L269 335Z", 0.9)]
          : [{ d: "M176 310C214 320 286 320 324 310L325 334C286 344 214 344 175 334Z", paint: "trim" } as Shape, glow("M176 310C214 320 286 320 324 310L325 334C286 344 214 344 175 334Z", "light", [250, 314], [250, 342], [[0, 0.8], [0.4, 0.1], [1, 0]]), seam("M176 310C214 320 286 320 324 310L325 334C286 344 214 344 175 334Z"), ...[196, 212, 228, 244, 260, 276, 292, 308].map((x): Shape => ({ d: dot(x, 328 + (Math.abs(x - 250) < 30 ? 2 : 0), 3.2), paint: "inside" }))])]),
      { d: crown, paint: "outline" }, ...button(250, topY - 1)];
  }
  const brim = dad ? "M98 306C150 326 350 326 402 306C424 332 430 368 420 398C372 372 128 372 80 398C70 368 76 332 98 306Z" : "M94 304C150 322 350 322 406 304C432 322 444 346 438 372C384 392 116 392 62 372C56 346 68 322 94 304Z";
  return [...shell, ...both(seam(`M250 ${topY}C190 ${topY + 12} 150 200 146 318`)), ...both(stitch(`M244 ${topY + 7}C196 ${topY + 18} 157 204 153 318`)), ...both(stitch(`M238 ${topY + 6}C182 ${topY + 16} 143 200 139 316`)),
    ...(dad ? [seam(`M250 ${topY}L250 318`, 0.9), stitch(`M244 ${topY + 4}L244 316`), stitch(`M256 ${topY + 4}L256 316`), ...fold([190, 300], [204, 190], 24, 0.6, 6), ...fold([316, 300], [300, 200], 24, 0.55, -6)] : []),
    ...both(eyelet(132, topY + 88)[0]!), ...both(eyelet(132, topY + 88)[1]!), { d: crown, paint: "outline" },
    { d: brim, paint: "body" }, glow(brim, "shade", [250, 304], [250, 392], [[0, 0.95], [0.25, 0.25], [0.6, 0], [1, 0.7]]), glow(brim, "light", [250, 330], [250, 376], [[0, 0], [0.5, 0.6], [1, 0]]),
    ...(dad ? ["M92 320C146 338 354 338 408 320", "M87 334C142 350 358 350 413 334", "M83 348C138 362 362 362 417 348"] : ["M84 316C144 336 356 336 416 316", "M74 328C138 348 362 348 426 328", "M66 341C132 361 368 361 434 341"]).map((d) => stitch(d, 0.55)),
    { d: brim, paint: "outline" }, ...button(250, topY - 1)];
}

const HATS = new Set(["hat-snapback", "hat-dad", "hat-fitted"]);
/** The sides a product is drawn from. */
export const sidesOf = (type: string): GarmentSide[] => (HATS.has(type) ? ["front", "back", "left", "right", "under"] : ["front", "back"]);

function shapesOf(type: string, side: GarmentSide): Shape[] {
  if (HATS.has(type)) return cap(type, side);
  if (type === "tote-bag") return tote;
  if (type === "promo") return box;
  const back = side === "back", plan = PLAN[type] ?? PLAN["t-shirt"]!;
  const trim = type === "hoodie" ? [...(back ? [] : pouch), ...hood(back)] : type === "polo" ? polo(back) : type === "jacket" ? jacket(back) : crew(back);
  return [...top(plan, back), ...trim];
}

// ------------------------------------------------------------------ colour
const channels = (hex: string): [number, number, number] => { const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(hex); return m ? [parseInt(m[1]!, 16), parseInt(m[2]!, 16), parseInt(m[3]!, 16)] : [242, 242, 242]; };
const toHex = (c: number[]) => `#${c.map((n) => Math.round(Math.min(255, Math.max(0, n))).toString(16).padStart(2, "0")).join("")}`;
const mix = (a: number[], b: number[], t: number) => a.map((n, i) => n + (b[i]! - n) * t);
const BLACK = [0, 0, 0], WHITE = [255, 255, 255];
/** The strength of shade and light on a colour: black cloth shows its folds as light, white cloth as shade. */
function tones(hex: string) {
  const raw = channels(hex), light = (raw[0] * 0.299 + raw[1] * 0.587 + raw[2] * 0.114) / 255;
  // cloth is never pure black or pure white: a little room is left for the folds to show
  const body = light < 0.12 ? mix(raw, [255, 255, 255], 0.11 - light * 0.5) : light > 0.95 ? mix(raw, [40, 44, 56], 0.028) : raw;
  const dark = light < 0.24;
  return { body, dark, shade: light < 0.12 ? 0.55 : 0.34 - light * 0.16, light: light < 0.12 ? 0.13 : light < 0.35 ? 0.17 : 0.16 + light * 0.3, line: dark ? "#ffffff" : "#000000", lineBy: light < 0.12 ? 0.2 : dark ? 0.24 : 0.18 + light * 0.08 };   // style-allow: light and shade on cloth
}
const cache = new Map<string, Drawn[]>();
/** The paths of one side of a product in a colour, from the bottom up. */
export function draw(type: string, side: GarmentSide, hex: string): Drawn[] {
  const view = sidesOf(type).includes(side) ? side : "front", key = `${type}|${view}|${hex}`;
  const hit = cache.get(key); if (hit) return hit;
  const t = tones(hex), body = toHex(t.body), mirror = view === "right";
  const out = shapesOf(type, view).map((s): Drawn => {
    const d = mirror ? flip(s.d) : s.d, X = (p: Pt): Pt => (mirror ? [CANVAS - p[0], p[1]] : p);
    if (s.stops) { const by = s.paint === "shade" ? t.shade : t.light; return { d, gradient: { color: s.paint === "shade" ? "#000000" : "#ffffff", stops: s.stops.map(([o, a]) => [o, Math.round(a * by * 1000) / 1000]), ...(s.matrix ? { round: { matrix: mirror ? over(s.matrix) : s.matrix } } : { from: X(s.from!), to: X(s.to!) }) } }; }   // style-allow: light and shade on cloth
    const o = s.o ?? 1;
    switch (s.paint) {
      case "body": return s.w ? { d, stroke: body, width: s.w } : { d, fill: body };
      case "trim": return { d, fill: toHex(t.dark ? mix(t.body, WHITE, 0.05) : mix(t.body, BLACK, 0.035)) };
      case "inside": return { d, fill: toHex(t.dark ? mix(t.body, BLACK, 0.4) : mix(t.body, BLACK, 0.24)), ...(s.o ? { opacity: s.o } : {}) };
      case "shade": case "light": return { d, stroke: s.paint === "shade" ? "#000000" : "#ffffff", width: s.w ?? 2, opacity: o * t.shade * 0.6 };   // style-allow: light and shade on cloth
      case "outline": return s.w ? { d, stroke: toHex(t.dark ? mix(t.body, WHITE, 0.22) : mix(t.body, BLACK, 0.3)), width: s.w } : { d, stroke: toHex(t.dark ? mix(t.body, BLACK, 0.45) : mix(t.body, BLACK, 0.32)), width: 1.8 };
      case "metal": return s.w ? { d, stroke: t.dark ? "#a9adb3" : "#8d9197", width: s.w, opacity: o } : { d, fill: t.dark ? "#b4b8be" : "#f4f4f2", stroke: "#6e7278", width: 1 };   // style-allow: the colour of zips and rings
      case "cord": return { d, stroke: toHex(t.dark ? mix(t.body, WHITE, s.w ? 0.12 : 0.62) : mix(t.body, BLACK, s.w ? 0.5 : 0.3)), width: s.w ?? 4.2, opacity: o };
      case "stitch": return { d, stroke: t.line, width: s.w ?? 1.3, dash: "3.4 2.6", opacity: Math.round(o * t.lineBy * 1.25 * 1000) / 1000 };
      default: return { d, stroke: t.line, width: s.w ?? 1.6, opacity: Math.round(o * t.lineBy * 1.6 * 1000) / 1000 };
    }
  });
  if (cache.size > 400) cache.clear();
  cache.set(key, out);
  return out;
}

// ------------------------------------------------------------------ print boxes
// Where a print goes, true to scale on a top. The wearer's left is on the right of the front picture.
const TOP_BOX: Record<string, PrintBox> = {
  front: { x: 162.5, y: 142, w: 175, h: 200 }, back: { x: 162.5, y: 118, w: 175, h: 200 }, left_chest: { x: 274, y: 146, w: 50, h: 50 }, right_chest: { x: 176, y: 146, w: 50, h: 50 },
  left_sleeve: { x: 388, y: 137, w: 38, h: 46, turn: -33 }, right_sleeve: { x: 74, y: 137, w: 38, h: 46, turn: 33 },
  "center-chest": { x: 187.5, y: 146, w: 125, h: 110 }, "upper-back": { x: 218, y: 106, w: 64, h: 32 }, "lower-hem": { x: 187.5, y: 396, w: 125, h: 30 }, pocket: { x: 276, y: 158, w: 46, h: 28 }, "neck-label": { x: 232, y: 82, w: 36, h: 20 },
  sleeve: { x: 388, y: 137, w: 38, h: 46, turn: -33 }, "full-sleeve": { x: 388, y: 137, w: 38, h: 46, turn: -33 }
};
const LONG_ARM: Record<string, PrintBox> = {
  left_sleeve: { x: 385, y: 161, w: 34, h: 150, turn: -11 }, right_sleeve: { x: 81, y: 161, w: 34, h: 150, turn: 11 }, "full-sleeve": { x: 391, y: 157, w: 32, h: 210, turn: -11.5 }, sleeve: { x: 373, y: 152, w: 36, h: 56, turn: -10 }
};
const HAT_BOX: Record<string, PrintBox> = {
  front: { x: 175, y: 172, w: 150, h: 104 }, back: { x: 196, y: 196, w: 108, h: 54 }, left_chest: { x: 214, y: 208, w: 120, h: 80 }, right_chest: { x: 166, y: 208, w: 120, h: 80 }, under_brim: { x: 175, y: 146, w: 150, h: 90 }
};
const BOX: Record<string, Record<string, PrintBox>> = {
  "t-shirt": {}, polo: { front: { x: 162.5, y: 214, w: 175, h: 170 }, left_chest: { x: 284, y: 150, w: 50, h: 50 }, right_chest: { x: 166, y: 150, w: 50, h: 50 }, "center-chest": { x: 187.5, y: 214, w: 125, h: 110 } }, "long-sleeve": LONG_ARM, crewneck: { ...LONG_ARM, "lower-hem": { x: 187.5, y: 364, w: 125, h: 30 } },
  hoodie: { left_sleeve: { x: 382, y: 188, w: 34, h: 125, turn: -11 }, right_sleeve: { x: 84, y: 188, w: 34, h: 125, turn: 11 }, "full-sleeve": { x: 391, y: 185, w: 32, h: 210, turn: -11.5 }, sleeve: { x: 373, y: 180, w: 36, h: 56, turn: -10 },
    front: { x: 167.5, y: 182, w: 165, h: 130 }, back: { x: 162.5, y: 172, w: 175, h: 200 }, left_chest: { x: 282, y: 188, w: 50, h: 50 }, right_chest: { x: 168, y: 188, w: 50, h: 50 }, hood: { x: 212.5, y: 54, w: 75, h: 50 },
    "center-chest": { x: 187.5, y: 186, w: 125, h: 100 }, "upper-back": { x: 218, y: 158, w: 64, h: 32 }, "lower-hem": { x: 187.5, y: 390, w: 125, h: 30 }, pocket: { x: 204, y: 346, w: 92, h: 60 }, "neck-label": { x: 232, y: 116, w: 36, h: 18 } },
  jacket: { ...LONG_ARM, front: { x: 260, y: 164, w: 70, h: 110 }, "center-chest": { x: 274, y: 164, w: 50, h: 50 }, left_chest: { x: 274, y: 164, w: 50, h: 50 }, right_chest: { x: 176, y: 164, w: 50, h: 50 }, pocket: { x: 276, y: 168, w: 46, h: 28 }, back: { x: 162.5, y: 160, w: 175, h: 200 }, "upper-back": { x: 218, y: 106, w: 64, h: 32 }, "lower-hem": { x: 262, y: 366, w: 80, h: 30 }, "neck-label": { x: 232, y: 64, w: 36, h: 18 } }
};
const TOTE_BOX: PrintBox = { x: 150, y: 206, w: 200, h: 230 };
// the names the pages use for a place, and the place a product has
const PLACE: Record<string, string> = { "full-front": "front", "left-chest": "left_chest", "right-chest": "right_chest", "hat-front": "front", "hat-side": "left_chest", "hat-back": "back", "tote-front": "front" };
/** The print box of a place (a print location, or a placement of the pages) on a product, in canvas units. */
export function printBox(type: string, place: string): PrintBox | null {
  const p = PLACE[place] ?? place;
  if (HATS.has(type)) return HAT_BOX[p] ?? null;
  if (type === "tote-bag") return p === "front" || p === "back" ? TOTE_BOX : null;
  if (type === "promo") return p === "front" ? { x: 112, y: 262, w: 116, h: 96 } : null;
  if (p === "hood" && type !== "hoodie") return null;
  return BOX[type]?.[p] ?? TOP_BOX[p] ?? null;
}
/** Where a design usually goes on a garment, for a page that names a method but no place. */
export const usualPlace = (type: string, method?: string): string => (HATS.has(type) ? "hat-front" : type === "tote-bag" ? "tote-front" : method === "embroidery" || type === "polo" || type === "jacket" ? "left-chest" : "center-chest");
/** The side of the product one looks at to see a place. */
export function sideOf(type: string, place: string): GarmentSide {
  const p = PLACE[place] ?? place;
  if (HATS.has(type)) return p === "back" ? "back" : p === "left_chest" ? "left" : p === "right_chest" ? "right" : p === "under_brim" ? "under" : "front";
  return p === "back" || p === "upper-back" || p === "hood" ? "back" : "front";
}
/** The whole drawing as SVG text: the designer paints it under the artwork in the picture saved with an order. */
export function garmentSvg(type: string, side: GarmentSide, hex: string, size = CANVAS): string {
  const parts = draw(type, side, hex).map((s, i) => {
    const g = s.gradient;
    if (!g) return `<path d="${s.d}" fill="${s.fill ?? "none"}"${s.stroke ? ` stroke="${s.stroke}" stroke-width="${s.width}" stroke-linecap="round" stroke-linejoin="round"` : ""}${s.dash ? ` stroke-dasharray="${s.dash}"` : ""}${s.opacity === undefined ? "" : ` opacity="${s.opacity}"`}/>`;
    const tag = g.round ? "radialGradient" : "linearGradient", line = g.round ? `cx="0" cy="0" r="1" gradientTransform="matrix(${g.round.matrix.join(" ")})"` : `x1="${g.from![0]}" y1="${g.from![1]}" x2="${g.to![0]}" y2="${g.to![1]}"`;
    return `<${tag} id="g${i}" gradientUnits="userSpaceOnUse" ${line}>${g.stops.map(([o, a]) => `<stop offset="${o}" stop-color="${g.color}" stop-opacity="${a}"/>`).join("")}</${tag}><path d="${s.d}" fill="url(#g${i})"/>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${CANVAS} ${CANVAS}">${parts.join("")}</svg>`;
}

/** Where the middle of a design may stand: whole inside its print while it fits, so nothing is cut off without a word. One that is
 *  larger keeps its middle inside and is `over`: a part of it will not be printed. Any unit, as long as the box and the design share it. */
export function holdIn(b: PrintBox, o: { x: number; y: number; w: number; h: number; rot: number }): { x: number; y: number; over: boolean } {
  const rad = Math.PI / 180, turn = (b.turn ?? 0) * rad, lean = o.rot * rad - turn, cos = Math.cos(turn), sin = Math.sin(turn);
  const mx = b.x + b.w / 2, my = b.y + b.h / 2, dx = o.x - mx, dy = o.y - my;
  const c = Math.abs(Math.cos(lean)), s = Math.abs(Math.sin(lean)), freeX = (b.w - o.w * c - o.h * s) / 2, freeY = (b.h - o.w * s - o.h * c) / 2;
  const slack = Math.min(b.w, b.h) * 0.005, overX = freeX < -slack, overY = freeY < -slack;
  const keep = (n: number, free: number, over: boolean, half: number) => { const most = over ? half : Math.max(0, free); return Math.max(-most, Math.min(most, n)); };
  const x = keep(dx * cos + dy * sin, freeX, overX, b.w / 2), y = keep(-dx * sin + dy * cos, freeY, overY, b.h / 2);
  return { x: mx + x * cos - y * sin, y: my + x * sin + y * cos, over: overX || overY };
}
