// A setup is paid once: the stitch file of a design is made one time for each place and size, so a second colour in the same cart and a
// repeat order do not pay for it again. Screens are made for one order, so they are shared inside a cart and not with an older order.
import type { PrintLocation } from "@/types/database";
import { newArtwork, type SideFiles } from "@/lib/editor/sides";
import type { LineInput } from "./line";

/** What makes two prints use the same stitch file or screens. app.stitched_before compares a past order by the same fields. */
export interface SetupPlace { place: PrintLocation; files: string[]; print_size: string; count: number }
type Line = LineInput & { designKey: string | null; sides: SideFiles[] };

/** The places of a line with the artwork of each. A place with no artwork yet is left out: its design is not known, so its setup is paid. */
export function setupPlaces(l: Line): SetupPlace[] {
  const count = l.printMethod === "embroidery" ? l.stitchCount : l.printMethod === "screen_print" ? l.colorCount : undefined;
  if (!count) return [];
  // one file for every place: a line from before sides were kept, or new artwork sent after the order
  const one = l.sides.length === 0 || newArtwork(l.sides, l.designKey);
  return l.locations.flatMap((place) => {
    const s = l.sides.find((x) => x.location === place);
    const files = one ? [l.designKey] : s?.files.length ? [...s.files].sort() : [s?.render];
    return files.every((k): k is string => !!k) ? [{ place, files, print_size: l.printSize, count }] : [];
  });
}

const idOf = (method: string, p: SetupPlace) => JSON.stringify([method, p.place, p.files, p.print_size, p.count]);

/** For each line, the places that pay no setup: made for a line above it, or (stitch files) for a paid order before. */
export function setupDone(lines: Line[], stitchedBefore: SetupPlace[]): PrintLocation[][] {
  const made = new Set(stitchedBefore.map((p) => idOf("embroidery", p)));
  return lines.map((l) => {
    const places = setupPlaces(l), done = places.filter((p) => made.has(idOf(l.printMethod, p))).map((p) => p.place);
    for (const p of places) made.add(idOf(l.printMethod, p));
    return done;
  });
}
