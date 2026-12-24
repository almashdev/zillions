import { createContext, useContext, useEffect, useRef, useSyncExternalStore } from 'react';
import { isSignedIn, onAuth } from './auth-state';
import { useLatest } from './ui';

// One way to open anything: go('/account/orders/ZIL-1') or go('https://zillions.ink/faq'). The router (App.tsx) decides
// which native screen answers; other sites, mailto and tel go to the phone. Nothing opens a web view.
export const NavContext = createContext<{ go: (address: string) => void; back: () => void }>({ go: () => {}, back: () => {} });
export const useGo = () => useContext(NavContext).go;
export const useBackOne = () => useContext(NavContext).back;

export const useSignedIn = () => useSyncExternalStore(onAuth, isSignedIn);

/** Whether the screen is the one on show (a hidden tab and a page behind another one stay alive, but wait). */
export const ShownContext = createContext(true);
export const useShown = () => useContext(ShownContext);
/** Load again when the person comes back to a screen that stayed alive behind another. */
export function useOnShow(load: () => unknown) {
  const shown = useShown(); const was = useRef(shown); const fn = useLatest(load);
  useEffect(() => { if (shown && !was.current) void fn(); was.current = shown; }, [shown, fn]);
}
