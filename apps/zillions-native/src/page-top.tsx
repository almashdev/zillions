import { createContext, useContext, useId, useLayoutEffect, useMemo, useState, type ReactNode } from 'react';
import { useBarTitle } from '@almash/kit/native-app/bar';

// The name of a page opened over the tabs: the page says it itself, in large, and the bar says it once that has scrolled away.
// The page's first H1 is the name. A tab has no bar, so nothing here does anything there.
const Ctx = createContext<{ first: string | null; claim: (id: string) => () => void } | null>(null);
export function PageTop({ children }: { children: ReactNode }) {
  const [names, setNames] = useState<string[]>([]);
  const [claim] = useState(() => (id: string) => { setNames((x) => [...x, id]); return () => setNames((x) => x.filter((k) => k !== id)); });
  const first = names[0] ?? null;
  return <Ctx.Provider value={useMemo(() => ({ first, claim }), [first, claim])}>{children}</Ctx.Provider>;
}
/** The words of a title, also when it is made of parts: Order {number}. */
const words = (x: ReactNode): string => (Array.isArray(x) ? x.map(words).join('') : typeof x === 'string' || typeof x === 'number' ? String(x) : '');
/** For the page's own title. */
export function usePageTitle(title: ReactNode): void {
  const top = useContext(Ctx), id = useId(), claim = top?.claim;
  useLayoutEffect(() => claim?.(id), [claim, id]);
  useBarTitle(top?.first === id ? words(title).trim() || null : null, true);
}
