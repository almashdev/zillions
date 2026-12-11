// Whether this phone holds an investor session, shared by the shell and the investor screens (no React import).
type Listener = (signedIn: boolean) => void;
let signedIn = false;
const listeners = new Set<Listener>();
export const isInvestor = () => signedIn;
export function setInvestorIn(v: boolean) { signedIn = v; listeners.forEach((l) => l(v)); }
export const onInvestor = (l: Listener) => { listeners.add(l); return () => { listeners.delete(l); }; };
