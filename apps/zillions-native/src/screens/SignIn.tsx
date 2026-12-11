import { useState } from 'react';
import { KeyboardAvoidingView, Platform } from 'react-native';
import { Button, Field, H1, Note, P, Screen, success } from '../ui';
import { api } from '../session';
import { useGo } from '../nav';

// Zillions has no passwords: the customer asks for a link, and the link in the email opens this app (universal links),
// which trades its one-time token for the app's own (App.tsx).
export function SignIn({ problem }: { problem?: string | null }) {
  const open = useGo();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false); const [sent, setSent] = useState(false); const [err, setErr] = useState<string | null>(problem ?? null);
  async function go() {
    if (!email.trim()) { setErr('Add your email address.'); return; }
    setBusy(true); setErr(null);
    const r = await api.askLink(email.trim());
    setBusy(false);
    if (!r.ok) { setErr(r.error); return; }
    setSent(true); success();
  }
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        <H1>Sign in to Zillions</H1>
        <P quiet>Your orders, proofs, tracking and Zillions Rewards in one place.</P>
        {sent ? (
          <>
            <Note kind="ok">Check your email. Open the link on this phone within 15 minutes and Zillions opens signed in.</Note>
            <Button kind="quiet" title="Send another link" onPress={() => setSent(false)} />
          </>
        ) : (
          <>
            <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoComplete="email" textContentType="emailAddress" autoCapitalize="none" inputMode="email" enterKeyHint="send" onSubmitEditing={go} />
            {err ? <Note kind="bad">{err}</Note> : null}
            <Button title="Email me a sign-in link" onPress={go} busy={busy} />
          </>
        )}
        <Button kind="quiet" title="Investor sign-in" onPress={() => open('/investor/sign-in')} />
        <Button kind="quiet" title="Design something new on zillions.ink" onPress={() => open('/catalog')} />
      </Screen>
    </KeyboardAvoidingView>
  );
}
