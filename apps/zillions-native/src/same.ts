/** The old answer when the new one says the same, so a form filled from it keeps what the person typed. */
export const same = <T,>(was: T | null, now: T): T => (was !== null && JSON.stringify(was) === JSON.stringify(now) ? was : now);
