import { useState } from 'react';
import { useGo } from '../nav';
import { portal } from '../portal-session';
import { Msg, useAct } from '../portal-ui';
import { Button, H1, P, Screen } from '../ui';

// The site's /account/email: the link that was sent to a new sign-in email. The button changes it, not the visit.
export function ConfirmEmail({ q_t }: { q_t?: string }) {
  const go = useGo(), act = useAct(), [done, setDone] = useState(false);
  return (
    <Screen>
      <H1>{q_t ? 'Confirm your new email' : 'This link is not complete'}</H1>
      <P>{q_t ? 'Press the button and you sign in with this address from now on. Other devices are signed out.' : 'Open it again from the email, or ask for a new one in your profile.'}</P>
      <Msg m={act.msg} />
      {q_t && !done ? <Button kind="accent" title="Confirm this address" busy={act.busy} onPress={async () => { if ((await act.run(() => portal.confirmEmail(q_t))).ok) setDone(true); }} /> : null}
      <Button kind="quiet" title="Your profile" onPress={() => go('/account/profile')} />
    </Screen>
  );
}
