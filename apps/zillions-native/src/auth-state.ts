// Whether this phone holds a customer token, shared by the shell and the account screens (no React import).
type Listener = (signedIn: boolean) => void;
let signedIn = false;
const listeners = new Set<Listener>();
export const isSignedIn = () => signedIn;
export function setSignedIn(v: boolean) { signedIn = v; listeners.forEach((l) => l(v)); }
export const setSignedOut = () => setSignedIn(false);
export const onAuth = (l: Listener) => { listeners.add(l); return () => { listeners.delete(l); }; };
