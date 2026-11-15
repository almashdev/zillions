// A print shop store's accent colour as the CSS variables the Tailwind palette reads (tailwind.config.ts brand.red).
// The dark shade is 80% of the colour; on dark backgrounds a lighter mix with white keeps the contrast.
export function accentVars(hex: string): Record<string, string> | null {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) return null;
  const [r, g, b] = [m[1]!, m[2]!, m[3]!].map((x) => parseInt(x, 16)) as [number, number, number];
  const mix = (c: number, t: number, w: number) => Math.round(c * (1 - w) + t * w);
  return {
    "--brand-accent": `${r} ${g} ${b}`,
    "--brand-accent-dark": `${Math.round(r * 0.8)} ${Math.round(g * 0.8)} ${Math.round(b * 0.8)}`,
    "--brand-accent-on-dark": `${mix(r, 255, 0.35)} ${mix(g, 255, 0.35)} ${mix(b, 255, 0.35)}`
  };
}
