import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { openFile, portal } from '../portal-session';
import { useGo, useSignedIn } from '../nav';
import { AuthImage, Loaded, Msg, Pull, Toggle, useAct, useLoad } from '../portal-ui';
import { SIGN_CLOSED } from '../portal-labels';
import { Button, Card, Field, H1, H2, Note, P, useTheme } from '../ui';
import { space } from '../theme';

// Signing by link, one screen for the three agreements the site signs by typing a name: the artwork proof
// (/sign/[token]), the print shop partner agreement (/shop/agreement/[token]) and the investment agreement
// (/investor/sign/[token]). The text is rebuilt on the server from the stored version and checked against its key.
const DONE: Record<string, string> = {
  proof: 'Thank you. The proof is approved and your order goes into production. A signed copy is kept with your order.',
  shop: 'Signed. Thank you. A signed copy is kept with your shop and we email you a confirmation.',
  investment: 'Signed. Thank you. We email you a copy, and your investor page shows the investment once the money arrives.'
};
export function SignDoc({ token }: { token: string }) {
  const { c } = useTheme(); const go = useGo(); const act = useAct();
  const fn = useCallback(() => portal.signFacts(token), [token]);
  const { data: f, err, load } = useLoad(fn);
  const [name, setName] = useState(''); const [consent, setConsent] = useState(false); const [note, setNote] = useState('');
  const [mode, setMode] = useState<'sign' | 'changes'>('sign'); const [done, setDone] = useState<string | null>(null);
  const signedIn = useSignedIn(); const [file, setFile] = useState<string | null>(null);
  const missing = !f ? [] : mode === 'sign' ? [...(name.trim() ? [] : ['your full name']), ...(consent ? [] : ['your agreement (the switch)'])] : note.trim().length < 3 ? ['what to change'] : [];
  async function send() {
    if (!f) return;
    if (missing.length) { act.setMsg({ kind: 'bad', text: `Add ${missing.join(' and ')} to continue.` }); return; }
    const r = mode === 'sign' ? await act.run(() => portal.sign({ token, name, consent, content: f.content_sha256 })) : await act.run(() => portal.signChanges(token, note));
    if (r.ok) setDone(mode === 'sign' ? DONE[f.kind]! : 'Thank you. We will send a new proof soon.');
  }
  const closed = f && f.status !== 'open' ? (f.kind === 'proof' ? (SIGN_CLOSED[f.status] ?? 'This link is closed.') : f.status === 'signed' ? 'This agreement is signed. Thank you.' : f.kind === 'shop' ? 'This link is closed. Open Agreement in the portal for a new one.' : 'This link is closed. Ask your Zillions contact for a new one.') : null;
  return (
    <Loaded ready={!!f} err={err} load={load}>
      <Pull onRefresh={load}>
        {f?.proof ? <P quiet>Order {f.proof.order_number}</P> : null}
        <H1>{f?.proof ? `Proof ${f.proof.version}` : (f?.title ?? '')}</H1>
        {f?.proof ? (
          <Card>
            {f.proof.image ? <AuthImage file={portal.proofImage(token)} alt={`Artwork proof ${f.proof.version} for order ${f.proof.order_number}`} ratio={1} /> : null}
            <Button kind="quiet" title={f.proof.image ? 'Save or share the proof' : 'Open the proof (PDF)'} onPress={async () => { setFile(await openFile(portal.proofImage(token), `proof-${f.proof!.version}`)); }} />
            {file ? <Note kind="bad">{file}</Note> : null}
            {f.proof.note ? <P>{f.proof.note}</P> : null}
          </Card>
        ) : null}
        <Card>
          {f?.blocks.map((b, i) => (b.t === 'h' ? <H2 key={i}>{b.text}</H2> : <View key={i} style={b.t === 'li' ? { borderLeftWidth: 4, borderLeftColor: c.accent, paddingLeft: space.m } : undefined}><P>{b.text}</P></View>))}
        </Card>
        {done ? <Note kind="ok">{done}</Note> : closed ? <Note kind="warn">{closed}</Note> : (
          <Card>
            {f?.kind === 'proof' ? (
              <View style={{ flexDirection: 'row', gap: space.s }}>
                <View style={{ flex: 1 }}><Button kind={mode === 'sign' ? 'primary' : 'quiet'} title="Approve" onPress={() => setMode('sign')} /></View>
                <View style={{ flex: 1 }}><Button kind={mode === 'changes' ? 'primary' : 'quiet'} title="Ask for changes" onPress={() => setMode('changes')} /></View>
              </View>
            ) : null}
            {mode === 'sign' ? (
              <>
                <Field label={`Type your full name: ${f?.signer_name ?? ''}`} value={name} onChangeText={setName} autoComplete="name" textContentType="name" />
                <Toggle label={f?.consent_text ?? ''} value={consent} onChange={setConsent} />
              </>
            ) : <Field label="What should we change?" value={note} onChangeText={setNote} multiline maxLength={2000} style={{ minHeight: 120 }} />}
            <Msg m={act.msg} />
            {missing.length > 0 ? <P quiet>Still needed: {missing.join(', ')}.</P> : null}
            <Button title={mode === 'sign' ? (f?.kind === 'proof' ? 'Approve and sign' : 'Sign the agreement') : 'Send the changes'} busy={act.busy} onPress={send} />
          </Card>
        )}
        {f?.proof ? <Button kind="quiet" title="Your order page" onPress={() => go(signedIn ? `/account/orders/${f.proof!.order_number}` : `/order/${f.proof!.order_token}`)} /> : f?.kind === 'shop' ? <Button kind="quiet" title="Back to your jobs" onPress={() => go('/shop')} /> : null}
      </Pull>
    </Loaded>
  );
}
