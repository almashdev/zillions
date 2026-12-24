import { Platform } from 'react-native';
import { useFonts } from 'expo-font';
import { Anton_400Regular } from '@expo-google-fonts/anton/400Regular';
import { Bangers_400Regular } from '@expo-google-fonts/bangers/400Regular';
import { BebasNeue_400Regular } from '@expo-google-fonts/bebas-neue/400Regular';
import { Boogaloo_400Regular } from '@expo-google-fonts/boogaloo/400Regular';
import { Lobster_400Regular } from '@expo-google-fonts/lobster/400Regular';
import { Montserrat_700Bold } from '@expo-google-fonts/montserrat/700Bold';
import { Oswald_700Bold } from '@expo-google-fonts/oswald/700Bold';
import { Pacifico_400Regular } from '@expo-google-fonts/pacifico/400Regular';
import { PermanentMarker_400Regular } from '@expo-google-fonts/permanent-marker/400Regular';
import { PlayfairDisplay_700Bold } from '@expo-google-fonts/playfair-display/700Bold';
import { PressStart2P_400Regular } from '@expo-google-fonts/press-start-2p/400Regular';
import { Raleway_700Bold } from '@expo-google-fonts/raleway/700Bold';
import { Righteous_400Regular } from '@expo-google-fonts/righteous/400Regular';
import { RussoOne_400Regular } from '@expo-google-fonts/russo-one/400Regular';
import { SpecialElite_400Regular } from '@expo-google-fonts/special-elite/400Regular';

// The designer's fonts (the site's FONTS list, served with the product). The Google fonts are bundled in the app, so the
// proof preview, and the render the printer gets, show the same letters on every phone. The six system fonts use the
// phone's closest face; Impact is not on phones, so it uses Anton, which is drawn the same way.
const sys = (ios: string, android: string) => Platform.select({ ios, default: android }) as string;
const BUNDLED: Record<string, number | string> = {
  'Bebas Neue': BebasNeue_400Regular as unknown as string, Oswald: Oswald_700Bold as unknown as string, Montserrat: Montserrat_700Bold as unknown as string, 'Playfair Display': PlayfairDisplay_700Bold as unknown as string,
  Lobster: Lobster_400Regular as unknown as string, Pacifico: Pacifico_400Regular as unknown as string, Anton: Anton_400Regular as unknown as string, 'Russo One': RussoOne_400Regular as unknown as string,
  Bangers: Bangers_400Regular as unknown as string, 'Permanent Marker': PermanentMarker_400Regular as unknown as string, 'Special Elite': SpecialElite_400Regular as unknown as string, Raleway: Raleway_700Bold as unknown as string,
  Righteous: Righteous_400Regular as unknown as string, Boogaloo: Boogaloo_400Regular as unknown as string, 'Press Start 2P': PressStart2P_400Regular as unknown as string
};
const key = (name: string) => `zil-${name.replace(/\s+/g, '-')}`;
const SYSTEM: Record<string, string> = {
  Arial: sys('Arial', 'sans-serif'), 'Arial Black': sys('Arial-BoldMT', 'sans-serif-medium'), Georgia: sys('Georgia', 'serif'), Impact: key('Anton'),
  'Times New Roman': sys('Times New Roman', 'serif'), 'Courier New': sys('Courier New', 'monospace'), Verdana: sys('Verdana', 'sans-serif')
};
/** The family name to draw a font of the site's list with. */
export const family = (font: string): string => (BUNDLED[font] ? key(font) : SYSTEM[font] ?? sys('Arial', 'sans-serif'));
/** Loads the bundled fonts once; `ready` is false until they are in. */
export function useDesignFonts(): boolean {
  const [ready] = useFonts(Object.fromEntries(Object.entries(BUNDLED).map(([n, f]) => [key(n), f])) as Record<string, never>);
  return ready;
}
