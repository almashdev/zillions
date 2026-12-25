import { useEffect, useRef, useState } from 'react';
import * as Device from 'expo-device';
import { Button, H1, Note, P, Screen, Skeleton } from '../ui';
import { useGo } from '../nav';
import { signedIn } from '../uploads';
import { finishStaffSignIn } from '../staff-session';

/** /staff/app-return?code=...: the universal link the site's /staff/app-link sends the phone to. The one-time code becomes the app's staff token. */
export function StaffReturn({ q_code }: { q_code?: string }) {
  const go = useGo();
  const [state, setState] = useState<'working' | 'ok' | string>('working');
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    if (!q_code || !/^[A-Za-z0-9_-]{43}$/.test(q_code)) { setState('This sign-in expired or was already used. Start again from the app.'); return; }
    finishStaffSignIn(q_code, Device.modelName ?? 'Phone').then((r) => { if (r.ok) signedIn('staff'); setState(r.ok ? 'ok' : r.error); });
  }, [q_code]);
  if (state === 'working') return <Screen><Skeleton rows={3} /></Screen>;
  return (
    <Screen>
      <H1>{state === 'ok' ? 'Signed in' : 'Sign-in did not finish'}</H1>
      {state === 'ok' ? <P quiet>You are signed in on this phone for 12 hours at a time.</P> : <Note kind="bad">{state}</Note>}
      <Button title={state === 'ok' ? 'Open Today' : 'Back'} onPress={() => go('/staff')} />
    </Screen>
  );
}
