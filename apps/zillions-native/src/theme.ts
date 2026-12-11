// Zillions' design tokens for the app, the same values as the site's src/app/globals.css (black, white, Zillions red;
// alpha borders; 44 pt targets). Dark mode shows depth with lighter surfaces. Motion, spacing and type come from the kit.
import type { BrandTheme } from '@almash/kit/native-app/theme';

export const zillionsTheme: BrandTheme = {
  name: 'Zillions',
  light: { ink: '#0A0A0A', ink2: '#262626', bg: '#F5F5F5', card: '#FFFFFF', surface: '#E9E9E9', text: '#0A0A0A', text2: '#555555', line: 'rgba(10,10,10,0.13)', accent: '#CC0000', accentInk: '#AA0000', ok: '#1E6B3A', warn: '#9A4A00', bad: '#AA0000', onInk: '#FFFFFF' },
  dark: { ink: '#FF4D4D', ink2: '#FF7373', bg: '#0A0A0A', card: '#171717', surface: '#232323', text: '#F5F5F5', text2: '#B3B3B3', line: 'rgba(245,245,245,0.14)', accent: '#FF4D4D', accentInk: '#FF8080', ok: '#6FCF8F', warn: '#F0A060', bad: '#FF8080', onInk: '#0A0A0A' }
};
export { HIT, motion, radius, space, type } from '@almash/kit/native-app/theme';
export type { Colors } from '@almash/kit/native-app/theme';
