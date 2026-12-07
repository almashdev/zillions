import { useState } from 'react';
import { shop, openFile, useLoad } from '../shop-session';
import { useGo } from '../nav';
import { Loaded, Toggles, useSend } from '../shop-ui';
import { Button, Card, Field, H1, H2, Note, P, Photo, Row, Screen, success } from '../ui';

const CLOSED: Record<string, string> = {
  signed: 'This proof is approved and signed. Thank you.', declined: 'You asked for changes to this proof. We will send a new one.',
  expired: 'This link has expired. Open your order page to get a new one.', void: 'This link was replaced by a newer one. Open your order page or the latest email from us.'
};

// The site's /sign/[token]: the artwork approval for one proof, opened by the link in the email (or made fresh from the order
// page). Type your full name to approve the exact text shown, or ask for changes.
export function SignProof({ token }: { token: string }) {
  const go = useGo();
  const { data: p, err, busy, reload } = useLoad(() => shop.proof(token), [token]);
  const [mode, setMode] = useState<'sign' | 'changes'>('sign'); const [name, setName] = useState(''); const [consent, setConsent] = useState(false); const [note, setNote] = useState('');
  const [done, setDone] = useState<string | null>(null); const send = useSend();
  const missing = mode === 'sign' ? [...(name.trim() ? [] : ['your full name']), ...(consent ? [] : ['the tick in the box'])] : note.trim().length < 3 ? ['what to change'] : [];
  async function submit() {
    if (!p) return;
    if (missing.length) { send.setMsg({ kind: 'bad', text: `Add ${missing.join(' and ')} to continue.` }); return; }
    await send.run<unknown>(() => (mode === 'sign' ? shop.proofSign(token, name, consent, p.content_sha256) : shop.proofChanges(token, note)),
      () => { success(); setDone(mode === 'sign' ? 'Thank you. The proof is approved and your order goes into production. A signed copy is kept with your order.' : 'Thank you. We will send a new proof soon.'); });
  }
  return (
    <Loaded busy={busy} err={err} hasData={!!p} retry={reload}>
      {p ? (
        <Screen>
          <P quiet>Order {p.order_number}</P>
          <H1>Proof {p.version}</H1>
          <Card>
            {p.image ? <Photo uri={p.file_url} alt={`Artwork proof ${p.version} for order ${p.order_number}`} ratio={1} /> : <Row title={`Open proof ${p.version} (PDF)`} onPress={() => openFile(`/sign/${token}/proof`)} />}
            {p.note ? <P quiet>{p.note}</P> : null}
          </Card>
          {p.blocks.map((b, i) => (b.t === 'h' ? <H2 key={i}>{b.text}</H2> : <P key={i}>{b.text}</P>))}
          {done ? <Note kind="ok">{done}</Note> : p.status === 'open' ? (
            <Card>
              <Toggles label="Your answer" options={[{ value: 'sign', label: 'Approve' }, { value: 'changes', label: 'Ask for changes' }]} value={[mode]} onToggle={(v) => setMode(v as 'sign' | 'changes')} />
              {mode === 'sign' ? (
                <>
                  <Field label={`Type your full name: ${p.signer_name}`} value={name} onChangeText={setName} autoComplete="name" />
                  <Toggles label="Consent" options={[{ value: 'yes', label: consent ? 'Ticked' : 'Tap to tick' }]} value={consent ? ['yes'] : []} onToggle={() => setConsent(!consent)} />
                  <P quiet>{p.consent_text}</P>
                </>
              ) : <Field label="What should we change?" value={note} onChangeText={setNote} multiline maxLength={2000} style={{ minHeight: 120, textAlignVertical: 'top' }} />}
              {send.msg ? <Note kind={send.msg.kind}>{send.msg.text}</Note> : null}
              {missing.length > 0 ? <P quiet>Still needed: {missing.join(', ')}.</P> : null}
              <Button kind="accent" title={mode === 'sign' ? 'Approve and sign' : 'Send the changes'} busy={send.busy} onPress={submit} />
            </Card>
          ) : <P>{CLOSED[p.status] ?? 'This link is closed.'}</P>}
          <Button kind="quiet" title="Your order page" onPress={() => go(`/order/${p.order_token}`)} />
        </Screen>
      ) : null}
    </Loaded>
  );
}
