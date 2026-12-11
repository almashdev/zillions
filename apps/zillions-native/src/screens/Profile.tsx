import { useCallback, useEffect, useState } from 'react';
import { portal } from '../portal-session';
import { useGo } from '../nav';
import { Loaded, Msg, Pull, useAct, useLoad } from '../portal-ui';
import { Button, Field, H1, P, Row } from '../ui';

// Name and phone, so a person on the team can reach the customer about an order (site: /account/profile). The email is the
// sign-in and changes only through Support.
export function Profile() {
  const go = useGo(); const act = useAct();
  const fn = useCallback(() => portal.profile(), []);
  const { data, err, load } = useLoad(fn);
  const [name, setName] = useState(''); const [phone, setPhone] = useState('');
  useEffect(() => { if (data) { setName(data.name ?? ''); setPhone(data.phone?.startsWith('+1') ? data.phone.slice(2) : (data.phone ?? '')); } }, [data]);
  return (
    <Loaded ready={!!data} err={err} load={load}>
      <Pull onRefresh={load}>
        <P quiet>{data?.email}</P>
        <H1>Your profile</H1>
        <P>We use these to reach you about an order. To change your email, write to us.</P>
        <Button kind="quiet" title="Write to us" onPress={() => go('/contact')} />
        <Field label="Name" value={name} onChangeText={setName} maxLength={120} autoComplete="name" textContentType="name" />
        <Field label="Phone (10 digits)" value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" />
        <Msg m={act.msg} />
        <Button title="Save" busy={act.busy} onPress={() => act.run(() => portal.saveProfile({ name, phone }))} />
        <Row title="Your orders" onPress={() => go('/account/orders')} />
        <Row title="Notifications" onPress={() => go('/account/notifications')} />
        <Row title="Your guide" onPress={() => go('/account/guide')} />
        <Row title="Delete your account" onPress={() => go('/account/updates')} />
      </Pull>
    </Loaded>
  );
}
