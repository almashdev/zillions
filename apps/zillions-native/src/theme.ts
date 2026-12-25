// Zillions' design tokens for the app, the same values as the site's src/app/globals.css and tailwind.config.ts (black,
// white, Zillions red, square corners; 44 pt targets). Dark mode shows depth with lighter surfaces. Motion and spacing
// come from the kit.
import type { BrandTheme } from '@almash/kit/native-app/theme';

/** The site's three typefaces: display for headings, subheading for labels and buttons, body for text. Loaded in App.tsx. */
export const font = { display: 'zil-Bebas-Neue', sub: 'zil-sub', body: 'zil-body', bodyBold: 'zil-body-bold' } as const;
export const zillionsTheme: BrandTheme = {
  name: 'Zillions',
  light: { ink: '#CC0000', ink2: '#AA0000', bg: '#FFFFFF', card: '#FFFFFF', surface: '#F5F5F5', text: '#0A0A0A', text2: '#555555', line: '#D4D4D4', accent: '#CC0000', accentInk: '#AA0000', ok: '#1E6B3A', warn: '#9A4A00', bad: '#AA0000', onInk: '#FFFFFF' },
  dark: { ink: '#FF4D4D', ink2: '#FF7373', bg: '#0A0A0A', card: '#171717', surface: '#232323', text: '#F5F5F5', text2: '#B3B3B3', line: '#3A3A3A', accent: '#FF4D4D', accentInk: '#FF8080', ok: '#6FCF8F', warn: '#F0A060', bad: '#FF8080', onInk: '#0A0A0A' },
  // the kit's own buttons, sheets and photo picker, drawn as src/ui.tsx draws them
  look: { corner: 0, inner: 0, words: { fontFamily: font.body }, strong: { fontFamily: font.bodyBold }, button: { fontFamily: font.sub, fontSize: 15, textTransform: 'uppercase', letterSpacing: 1.2 } }
};
/** The site's header, footer and hero stay black, and its main buttons stay red with white words, in both modes. */
export const brand = { black: '#0A0A0A', white: '#FFFFFF', red: '#CC0000', redOnDark: '#FF4D4D', whiteSoft: 'rgba(255,255,255,0.8)', whiteLine: 'rgba(255,255,255,0.4)', whiteHair: 'rgba(255,255,255,0.22)' } as const;
/** The site's boxes, fields and buttons have square corners. */
export const radius = { outer: 0, inner: 0 } as const;
export { HIT, motion, space } from '@almash/kit/native-app/theme';
export const type = { tiny: 13, small: 14, label: 15, body: 16, input: 16, h2: 24, h1: 38 } as const;
export type { Colors } from '@almash/kit/native-app/theme';
