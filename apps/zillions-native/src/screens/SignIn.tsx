import { createContext, useContext, useState } from 'react';
import { linkToken } from '../api';
import { Button, Card, Field, H1, Note, P, Row, Screen, success } from '../ui';
import { api, openSignInLink } from '../session';
import { useGo, useSignedIn } from '../nav';

/** Why the last sign-in link did not work, when it was opened from an email. */
export const SignInProblem = createContext<string | null>(null);

// Zillions has no passwords: the customer asks for a link, and the link in the email opens this app (universal links),
// which trades its one-time token for the app's own (App.tsx). When the email opens somewhere else, the link can be
// copied and pasted here.
export function SignIn() {
  const go = useGo(); const signedIn = useSignedIn(); const problem = useContext(SignInProblem);
  const [email, setEmail] = useState(''); const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false); const [sent, setSent] = useState(false); const [err, setErr] = useState<string | null>(null);
  async function ask() {
    if (!email.trim()) { setErr('Add your email address.'); return; }
    setBusy(true); setErr(null);
    const r = await api.askLink(email.trim());
    setBusy(false);
    if (!r.ok) { setErr(r.error); return; }
    setSent(true); success();
  }
  async function paste() {
    if (!linkToken(link)) { setErr('That is not a Zillions sign-in link. Copy the whole address behind the button in the email.'); return; }
    setErr(null); setBusy(true); await openSignInLink(link.trim()); setBusy(false);
  }
  if (signedIn) return <Screen><H1>You are signed in</H1><Button title="Your orders" onPress={() => go('/account/orders')} /></Screen>;
  return (
    <Screen>
      <H1>Sign in to Zillions</H1>
      <P quiet>Your orders, proofs, tracking and Zillions Rewards in one place. New here? The same link makes your account.</P>
      {problem && !sent && !err ? <Note kind="bad">{problem}</Note> : null}
      {sent ? (
        <>
          <Note kind="ok">Check your email. Open the link on this phone within 15 minutes and Zillions opens signed in.</Note>
          {err ? <Note kind="bad">{err}</Note> : null}
          <Card>
            <P bold>The link opened somewhere else?</P>
            <P quiet>Press and hold the button in the email, copy the link, then paste it here.</P>
            <Field label="Sign-in link" value={link} onChangeText={setLink} autoCapitalize="none" autoCorrect={false} keyboardType="url" />
            <Button title="Sign in with this link" onPress={paste} busy={busy} disabled={!link.trim()} />
          </Card>
          <Button kind="quiet" title="Send another link" onPress={() => { setSent(false); setErr(null); }} />
        </>
      ) : (
        <>
          <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoComplete="email" textContentType="emailAddress" autoCapitalize="none" autoCorrect={false} enterKeyHint="send" onSubmitEditing={ask} />
          {err ? <Note kind="bad">{err}</Note> : null}
          <Button title="Email me a sign-in link" onPress={ask} busy={busy} />
        </>
      )}
      <Row title="Print shops" detail="Sign in with the email your shop gave us." />
      <Row title="Investors" detail="The investor portal has its own sign-in." onPress={() => go('/investor/sign-in')} />
      <Row title="Zillions team" detail="Staff and Admin sign in here." onPress={() => go('/staff')} />
    </Screen>
  );
}
