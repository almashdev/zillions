// Who is signed in as staff on this phone (no React import, so node --test can load it). The token itself is kept in
// the Keychain or Keystore by staff-session.ts; this holds what the server said about the person.
import type { StaffMe } from './desk';

type Listener = (me: StaffMe | null) => void;
let current: StaffMe | null = null;
const listeners = new Set<Listener>();
export const staffMe = () => current;
export function setStaffMe(m: StaffMe | null) { current = m; listeners.forEach((l) => l(m)); }
export const onStaff = (l: Listener) => { listeners.add(l); return () => { listeners.delete(l); }; };
