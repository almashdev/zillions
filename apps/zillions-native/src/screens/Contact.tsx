import { useState } from 'react';
import { useGo } from '../nav';
import { shop, useLoad } from '../shop-session';
import { Done, useSend } from '../shop-ui';
import { useUnsent } from '../unsent';
import { Button, Card, Field, H1, Kicker, Note, P, Screen, Said } from '../ui';
import { APPLE_RELAY_NOTE, isAppleRelay } from '@almash/kit/forms/apple-relay';
import { FormVoice } from '@almash/kit/native-app/voice-slot';

const VOICE = [{ id: 'name', label: 'Name', kind: 'text' }, { id: 'email', label: 'Email', kind: 'email' }, { id: 'phone', label: 'Phone', kind: 'text' }, { id: 'message', label: 'Message', kind: 'long' }] as const;
// The site's /contact: name, email, phone and message; what is missing is listed beside Send and nothing typed is lost.
export function Contact() {
  const go = useGo();
  const { data: info } = useLoad(() => shop.contact(), []);
  const email = info?.email, phone = info?.phone;
  const [f, setF] = useState({ name: '', email: '', phone: '', message: '' });
  const [sent, setSent] = useState(false);
  const send = useSend(f); const unsent = useUnsent('contact', '/contact', f);
  if (sent) return <Done title="Message Sent" body="Thanks for reaching out. We'll get back to you as soon as possible." />;
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  return (
    <Screen>
      <Kicker>Get in Touch</Kicker>
      <H1>Contact Us</H1>
      <P quiet>Questions about an order, custom work, or anything else, send us a message and we'll follow up shortly.</P>
      <Button title="Chat with us" onPress={() => go('/chat')} />
      {email ? <Button kind="quiet" title={email} onPress={() => go(`mailto:${email}`)} /> : null}
      {phone ? <Button kind="quiet" title={phone} onPress={() => go(`tel:${phone}`)} /> : null}
      <Card>
        <FormVoice fields={VOICE} values={f} onFill={(got) => setF((x) => ({ ...x, ...got }))} />
        <Field label="Name *" value={f.name} onChangeText={set('name')} onBlur={unsent.left} autoComplete="name" textContentType="name" />
        <Field label="Email *" value={f.email} onChangeText={set('email')} onBlur={unsent.left} keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" />
        {isAppleRelay(f.email) ? <Note kind="warn">{APPLE_RELAY_NOTE}</Note> : null}
        <Field label="Phone" value={f.phone} onChangeText={set('phone')} onBlur={unsent.left} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" />
        <Field label="Message *" value={f.message} onChangeText={set('message')} multiline numberOfLines={5} style={{ minHeight: 120, textAlignVertical: 'top' }} placeholder="Tell us what you need..." />
        {send.msg ? <Said ok={send.msg.kind === 'ok'}>{send.msg.text}</Said> : null}
        <Button kind="accent" title="Send Message" busy={send.busy} onPress={() => send.run(() => shop.lead({ kind: 'contact', ...f }), () => { unsent.sent(); setSent(true); })} />
      </Card>
    </Screen>
  );
}
