import "server-only";
import { call } from "./db";

/** Reads this person's own alerts: the ones they opened, or those that point at the page they are on (migration 0130). Returns how
 *  many became read; a failure reads none and never stops a page. */
export const alertSeen = (staffId: string, ids: string[], path: string): Promise<number> =>
  call<number>("alert_seen", staffId, `{${ids.join(",")}}`, path).catch(() => 0);
