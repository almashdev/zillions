import { SITE } from './session';
import { resolve } from './routes';
import { ROUTES, SCREENS } from './registry';
import { H1, P, Screen } from './ui';

/** The screen for an address, drawn inside the current screen (tabs use it) or as a stack page. */
export function Routed({ address }: { address: string }) {
  const m = resolve(ROUTES, address, SITE);
  const C = m ? SCREENS[m.screen] : undefined;
  if (!m || !C) return <Screen><H1>Not in the app</H1><P quiet>This page is not available here. Go back and try another.</P></Screen>;
  return <C {...m.params} rest={m.rest} />;
}

