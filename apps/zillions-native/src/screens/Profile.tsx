import { useCallback, useEffect, useState } from 'react';
import { portal } from '../portal-session';
import { useGo } from '../nav';
import { Loaded, Msg, Pull, useAct, useLoad } from '../portal-ui';
import { Button, Field, H1, H2, P, Row } from '../ui';

// Name and phone, so a person on the team can reach the customer about an order (site: /account/profile). A new
// sign-in email counts once it is confirmed from that address.
export function Profile() {
  const go = useGo(); const act = useAct(), mail = useAct(); const [email, setEmail] = useState('');
  const fn = useCallback(() => portal.profile(), []);
  const { data, err, load } = useLoad(fn);
  const [name, setName] = useState(''); const [phone, setPhone] = useState('');
  useEffect(() => { if (data) { setName(data.name ?? ''); setPhone(data.phone?.startsWith('+1') ? data.phone.slice(2) : (data.phone ?? '')); } }, [data]);
  return (
    <Loaded ready={!!data} err={err} load={load}>
      <Pull onRefresh={load}>
        <P quiet>{data?.email}</P>
        <H1>Your profile</H1>
        <P>We use these to reach you about an order.</P>
        <Field label="Name" value={name} onChangeText={setName} maxLength={120} autoComplete="name" textContentType="name" />
        <Field label="Phone (10 digits)" value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" />
        <Msg m={act.msg} />
        <Button title="Save" busy={act.busy} onPress={() => act.run(() => portal.saveProfile({ name, phone }))} />
        <H2>Your email</H2>
        <P>To sign in with another address, write it here. We send a link there, and it changes when you confirm it.</P>
        <Field label="New email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" maxLength={200} />
        <Msg m={mail.msg} />
        <Button kind="quiet" title="Send the link" busy={mail.busy} disabled={!email.trim()} onPress={() => mail.run(() => portal.askEmail(email))} />
        <Row title="Your orders" onPress={() => go('/account/orders')} />
        <Row title="Notifications" onPress={() => go('/account/notifications')} />
        <Row title="Your guide" onPress={() => go('/account/guide')} />
        <Row title="Delete your account" onPress={() => go('/account/delete')} />
      </Pull>
    </Loaded>
  );
}
