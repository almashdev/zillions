import { askRow } from '@almash/kit/native-app/row-first';
import { SITE } from './net-session';
import { needsCustomer, resolve } from './routes';
import { ROUTES, SCREENS } from './registry';
import { useGo, useSignedIn } from './nav';
import { Button, Empty, Screen } from './ui';
import { SignIn } from './screens/SignIn';

/** The screen for an address, drawn inside the current tab or as a page on top. An account or print shop page asks for the sign-in first. */
export function Routed({ address }: { address: string }) {
  const go = useGo(); const signedIn = useSignedIn();
  askRow(address);   // an alert's ?on=<id>: the lists of this page begin with that row
  const m = resolve(ROUTES, address, SITE);
  const C = m ? SCREENS[m.screen] : undefined;
  if (!m || !C) return <Screen><Empty title="Page not found" body="This address is not a page of Zillions." /><Button title="Back to the shop" onPress={() => go('/')} /></Screen>;
  if (!signedIn && needsCustomer(m.params.path)) return <SignIn />;
  return <C {...m.params} rest={m.rest} />;
}
