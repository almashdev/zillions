import { useState } from 'react';
import { useGo } from '../nav';
import { EMAIL_LINK } from '../email-link';
import { portal } from '../portal-session';
import { Msg, useAct } from '../portal-ui';
import { Button, H1, P, Screen } from '../ui';

// The site's /account/email: the link that was sent to a new sign-in email, or to join two accounts. The button does it, not the visit.
export function ConfirmEmail({ q_t, q_join }: { q_t?: string; q_join?: string }) {
  const go = useGo(), act = useAct(), [done, setDone] = useState(false), w = q_join ? EMAIL_LINK.join : EMAIL_LINK.change;
  return (
    <Screen>
      <H1>{(q_t ? w : EMAIL_LINK.broken).title}</H1>
      <P>{(q_t ? w : EMAIL_LINK.broken).text}</P>
      <Msg m={act.msg} />
      {q_t && !done ? <Button kind="accent" title={w.button} busy={act.busy} onPress={async () => { if ((await act.run(() => portal.confirmEmail(q_t))).ok) setDone(true); }} /> : null}
      <Button kind="quiet" title="Your profile" onPress={() => go('/account/profile')} />
    </Screen>
  );
}
