import { createContext, useContext } from 'react';

// One way to open anything: go('/account/orders/ZIL-1') or go('https://zillions.ink/faq'). The router (App.tsx) decides
// which native screen answers; other sites, mailto and tel go to the phone. Nothing opens a web view.
export const NavContext = createContext<{ go: (address: string) => void }>({ go: () => {} });
export const useGo = () => useContext(NavContext).go;
