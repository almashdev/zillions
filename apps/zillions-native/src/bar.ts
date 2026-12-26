import { useMemo } from 'react';
import { Share } from 'react-native';
import type { BarConfig, BarItem } from '@almash/kit/native-app/bar';
import { BAR_MAP, barLinks } from './bar-map';
import { SITE } from './net-session';

/** The kit's bar for the pages over the tabs: the system's own on an iPhone, the drawn one on Android. */
export function useBar(roles: string, pieces: number, nav: { go: (address: string) => void; back: () => void; start: () => void; canGoBack: () => boolean; deep: () => boolean }): BarConfig {
  const { go, back, start, canGoBack, deep } = nav;
  return useMemo(() => ({
    map: BAR_MAP, back, canGoBack, home: () => go('/'),
    buttons: (at): Record<string, BarItem | null> => {
      const to = barLinks('path' in at ? at.path : '/', roles.split(','), SITE);
      const link = (label: string, address: string | null, look: Partial<BarItem> = {}) => (address ? { label, ...look, onPress: () => go(address) } : null);
      return {
        alerts: link('Alerts', to.alerts), today: link('Today', to.today, { sf: 'calendar', icon: 'calendar' }),
        cart: pieces ? link('Cart', to.cart, { badge: pieces }) : null, help: link(to.help === '/contact' ? 'Contact us' : 'Guide', to.help),
        share: to.share ? { label: 'Share', onPress: () => { void Share.share({ message: to.share! }).catch(() => {}); } } : null,
        start: deep() ? { label: 'Back to the start', sf: 'house', icon: 'home', onPress: start } : null
      };
    }
  }), [roles, pieces, go, back, start, canGoBack, deep]);
}
