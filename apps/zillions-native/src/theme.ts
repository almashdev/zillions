// Zillions' design tokens for the app, the same values as the site's src/app/globals.css (black, white, Zillions red;
// motion 120, 200 and 240 ms with ease-in-out; alpha borders; 44 pt targets). Dark mode shows depth with lighter surfaces.
// The names (ink, amber, onInk) are the kit's roles, shared with the other brand apps so the screens port as they are.
export const light = { ink: '#0A0A0A', ink2: '#262626', bg: '#F5F5F5', card: '#FFFFFF', surface: '#E9E9E9', text: '#0A0A0A', text2: '#555555', line: 'rgba(10,10,10,0.13)', amber: '#CC0000', amberInk: '#AA0000', ok: '#1E6B3A', warn: '#9A4A00', bad: '#AA0000', onInk: '#FFFFFF' };
export const dark: typeof light = { ink: '#FF4D4D', ink2: '#FF7373', bg: '#0A0A0A', card: '#171717', surface: '#232323', text: '#F5F5F5', text2: '#B3B3B3', line: 'rgba(245,245,245,0.14)', amber: '#FF4D4D', amberInk: '#FF8080', ok: '#6FCF8F', warn: '#F0A060', bad: '#FF8080', onInk: '#0A0A0A' };
export type Colors = typeof light;
export const isDark = (c: Colors) => c.bg === dark.bg;
export const motion = { t1: 120, t2: 200, t3: 240, stagger: 40 } as const;
export const space = { xs: 4, s: 8, m: 12, l: 16, xl: 24 } as const;
// the site's portals are square-cornered; the app keeps a small radius so touch targets read as buttons
export const radius = { outer: 6, pad: 4, get inner() { return this.outer - this.pad; } };
export const HIT = 44;
/** Text sizes; inputs are 16 or more so iOS never zooms. */
export const type = { small: 13, body: 16, input: 16, h2: 20, h1: 26 } as const;
