// Made by scripts/app-copies.mjs from src/lib/artwork-check.ts. Do not edit it here.
// The artwork checker: what a customer's file can be printed at. The file never leaves the device; only its name, size
// and pixel size are read. 300 dots an inch prints sharp, 150 is the least we suggest for a photo.
export type Verdict = "good" | "ok" | "low" | "unknown";
export interface ArtCheck { verdict: Verdict; title: string; detail: string; sharpIn: number | null }
const VECTOR = /\.(svg|ai|eps|pdf)$/i; const RASTER = /\.(png|jpe?g|webp|tiff?|psd|heic)$/i;
export const isVector = (name: string) => VECTOR.test(name);
export function checkArtwork(name: string, width: number | null, height: number | null, printIn: number): ArtCheck {
  if (VECTOR.test(name)) return { verdict: "good", title: "Good to print at any size", detail: "A vector file scales without losing sharpness. Turn text into outlines before you send it, so the font cannot change.", sharpIn: null };
  if (!RASTER.test(name)) return { verdict: "unknown", title: "We cannot read this file type here", detail: "Send a PNG, SVG, PDF, AI or EPS file. Attach what you have to your quote and a person looks at it.", sharpIn: null };
  if (!width || !height) return { verdict: "unknown", title: "We cannot read the size of this picture here", detail: "Send it with your order: we check every file before the proof.", sharpIn: null };
  const dpi = Math.round(width / printIn); const sharpIn = Math.floor((width / 300) * 10) / 10;
  if (dpi >= 300) return { verdict: "good", title: `Sharp at ${printIn} inches wide`, detail: `The picture is ${width} by ${height} pixels, ${dpi} dots an inch at that size. It stays sharp up to ${sharpIn} inches wide.`, sharpIn };
  if (dpi >= 150) return { verdict: "ok", title: `Usable at ${printIn} inches wide`, detail: `The picture is ${width} by ${height} pixels, ${dpi} dots an inch at that size. Fine for a photo; small text looks better at 300. It is sharp up to ${sharpIn} inches wide.`, sharpIn };
  return { verdict: "low", title: `Too small for ${printIn} inches wide`, detail: `The picture is ${width} by ${height} pixels, only ${dpi} dots an inch at that size, so the edges will look soft. Print it at ${sharpIn} inches or less, or send a larger file.`, sharpIn };
}
/** The checklist, one list for the page, its JSON-LD and the print. */
export const ART_CHECKLIST: Array<{ title: string; items: string[] }> = [
  { title: "The file", items: ["Send a vector file (SVG, AI, EPS or PDF) if you have one, above all for screen printing and embroidery.", "Otherwise send a PNG at 300 dots an inch at the printed size: 3,000 pixels wide for a 10 inch print.", "Send the original file. A screenshot or a picture saved from a website is usually too small."] },
  { title: "The background", items: ["Save the PNG with a transparent background, or the box around the logo prints too.", "Check the logo on the garment colour: black text disappears on a black hoodie."] },
  { title: "Colours and lines", items: ["Count the ink colours for screen printing. Each one adds a screen.", "Turn text into outlines, so the font cannot change.", "Keep lines and gaps at least 1 point thick for print, and lettering at least a quarter inch tall for embroidery."] },
  { title: "Rights and spelling", items: ["Use artwork you own or have permission to use.", "Read every word, name and number twice before you approve the proof."] }
];
