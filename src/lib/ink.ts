const light = (hex: string) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number]; return (r * 0.299 + g * 0.587 + b * 0.114) / 255; };
/** An ink that can be read on the garment: the wanted one, or black or white when it is too close to the garment's colour. */
export const inkOn = (garment: string, ink: string) => (Math.abs(light(garment) - light(ink)) > 0.25 ? ink : light(garment) > 0.5 ? "#0A0A0A" : "#FFFFFF");
