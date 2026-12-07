import { useState } from 'react';
import { portal } from '../portal-session';
import { Msg, useAct } from '../portal-ui';
import { Button, Field, H1, Note, P, Screen } from '../ui';

// The investor portal's sign-in (site: /investor/sign-in, kit InvestorSignIn): no password, a one-time link to the address
// on the invitation, which opens this app.
export function InvestorSignIn({ business = 'Zillions' }: { business?: string }) {
  const act = useAct(); const [email, setEmail] = useState(''); const [sent, setSent] = useState(false);
  async function send() {
    if (!/^[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+$/.test(email.trim())) { act.setMsg({ kind: 'bad', text: 'Enter the email address your invitation went to.' }); return; }
    const r = await act.run(() => portal.investorLink(email.trim()));
    if (r.ok) setSent(true);
  }
  return (
    <Screen>
      <H1>{business} investor portal</H1>
      {sent ? <Note kind="ok">If that address belongs to an investor, a sign-in link is on its way. It works once, for 30 minutes.</Note> : null}
      <Field label="Email address" value={email} onChangeText={setEmail} keyboardType="email-address" autoComplete="email" textContentType="emailAddress" autoCapitalize="none" maxLength={254} onSubmitEditing={send} />
      {sent ? null : <Msg m={act.msg} />}
      <Button title="Email me a sign-in link" busy={act.busy} onPress={send} />
      <P quiet>No password: each sign-in is a one-time link sent to the address on your invitation.</P>
    </Screen>
  );
}
