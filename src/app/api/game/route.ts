import { pageField } from '@almash/kit/track';
import { call } from '@/server/db';
import { allowed, callerKey } from '@/server/session';
import { body, dbRefusal, json, refuse, str, tooMany } from '@/server/http';

// The discount game (ported, see db/migrations/0009_leads_games.sql): the database draws the prize before the game is shown and makes the
// code on the claim. One play a day per visitor, one code per email address.
export async function POST(req: Request) {
  const b = await body(req, 4000);
  if (!b) return refuse('The game could not start. Reload the page.');
  try {
    if (b.action === 'start') {
      if (!(await allowed('game_start', 20, '10 minutes'))) return tooMany();
      return json(await call('game_start', { visitor: await callerKey(), path: pageField(b.path) }));
    }
    if (!(await allowed('game_claim', 5, '10 minutes'))) return tooMany();
    if (typeof b.token !== 'string' || !/^[0-9a-f]{64}$/.test(b.token)) return refuse('This game has ended. Reload the page.');
    const r = await call<{ ok: boolean; missing?: string[] }>('game_claim', { token: b.token, first_name: str(b.first_name, 80), email: str(b.email, 200), phone: str(b.phone, 40), marketing: b.marketing === true });
    return json(r, r.ok ? 200 : 422);
  } catch (e) { return dbRefusal(e); }
}
