import { editPixels, type Box, type Edit, type Pixels, type Refusal } from "@/lib/artwork-pixels";

// The browser side of the picture tools: reads a picture's pixels, and runs the pixel maths in short turns so a phone keeps answering.
const LONGEST = 3000, TURN_MS = 12, MOST = 16_000_000;   // MOST: the pixels an iPhone's canvas can hold
export const loadPicture = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error("picture")); i.src = src; });
/** Chrome makes the file of toBlob only when the page is idle, and gives up waiting after five seconds: on a busy phone a tap on a picture
 *  tool seemed to do nothing. A picture of up to a million pixels is quick to write, so it is written at once. */
const AT_ONCE = 1_000_000;
export const toBlob = (el: HTMLCanvasElement) => new Promise<Blob>((ok, no) => {
  const done = (b: Blob | null) => (b ? ok(b) : no(new Error("The picture of your design could not be made.")));
  if (el.width * el.height > AT_ONCE) { el.toBlob(done, "image/png"); return; }
  const [head, data] = el.toDataURL("image/png").split(",");
  done(data && head === "data:image/png;base64" ? new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type: "image/png" }) : null);
});

export interface Source { src: string; image: HTMLImageElement; pixels: Pixels; /** Pixels read for each pixel of the original. */ scale: number }
export async function readPicture(src: string, longest = LONGEST): Promise<Source> {
  const i = await loadPicture(src), scale = Math.min(1, longest / Math.max(i.naturalWidth, i.naturalHeight));
  const el = document.createElement("canvas"); el.width = Math.max(1, Math.round(i.naturalWidth * scale)); el.height = Math.max(1, Math.round(i.naturalHeight * scale));
  const g = el.getContext("2d", { willReadFrequently: true })!; g.imageSmoothingQuality = "high"; g.drawImage(i, 0, 0, el.width, el.height);
  return { src, image: i, pixels: g.getImageData(0, 0, el.width, el.height), scale };
}

export type Made = { ok: true; blob: Blob; /** What is left, in pixels of the original. */ crop: Box; full: boolean } | { ok: false; why: Refusal };
/** The edited picture as a PNG, or null when a newer change made this one useless. */
export async function makePicture({ image, pixels, scale }: Source, edit: Edit, stale: () => boolean): Promise<Made | null> {
  const work = editPixels(pixels, edit); let turn = performance.now();
  for (;;) {
    const r = work.next();
    if (r.done) {
      if (!r.value.ok) return r.value;
      const { pixels: p, crop: c, full } = r.value, crop = { x: c.x / scale, y: c.y / scale, w: c.w / scale, h: c.h / scale }, el = document.createElement("canvas"), g = el.getContext("2d")!;
      if (scale < 1 && !edit.clear && !edit.ink) {   // only cut: every pixel of a large original stays
        const fit = Math.min(1, Math.sqrt(MOST / (crop.w * crop.h))); el.width = Math.floor(crop.w * fit); el.height = Math.floor(crop.h * fit);
        g.imageSmoothingQuality = "high"; g.drawImage(image, crop.x, crop.y, crop.w, crop.h, 0, 0, el.width, el.height);
      } else { el.width = p.width; el.height = p.height; const sheet = g.createImageData(p.width, p.height); sheet.data.set(p.data); g.putImageData(sheet, 0, 0); }
      return { ok: true, blob: await toBlob(el), crop, full };
    }
    if (performance.now() - turn > TURN_MS) { await new Promise((next) => setTimeout(next)); if (stale()) return null; turn = performance.now(); }
  }
}

export const REFUSED: Record<Refusal | "full" | "unread", string> = {
  busy: "This picture has a busy background. Send it as it is and we clean it for the proof.",
  clear: "This picture has no background to remove.",
  empty: "That takes the whole picture away, so we left it as it was.",
  full: "There is no empty margin to cut away.",
  unread: "We could not change this picture. Send it as it is and we clean it for the proof."
};
