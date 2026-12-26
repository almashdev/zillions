import { useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { SizeListView } from '../shop-api';
import { day, shop, useLoad } from '../shop-session';
import { Choices, Loaded, Stepper, useSend } from '../shop-ui';
import { Button, Card, Field, H1, H2, Note, P, Screen, Said } from '../ui';

const KEY = 'zillions-size-key';
/** Open the list with this phone's own key, which lets a person change their own answer and only theirs. The server makes the key
 *  the first time and it stays on the phone. */
async function openList(token: string) {
  const r = await shop.sizesMine(token, (await AsyncStorage.getItem(KEY).catch(() => null)) ?? '');
  if (r.ok && r.data.key) await AsyncStorage.setItem(KEY, r.data.key).catch(() => {});
  return r;
}

// The site's /sizes/[token]: a team member picks a size. Nobody signs in and nobody sees another person's entry.
export function MySize({ token }: { token: string }) {
  const { data, err, busy, reload } = useLoad(() => openList(token), [token]);
  const [now, setNow] = useState<SizeListView | null>(null); const [editing, setEditing] = useState(false);
  const l = now ?? data?.list ?? null;
  return (
    <Loaded busy={busy} err={err} hasData={!!l} retry={reload}>
      {l ? (
        <Screen>
          <P quiet>Team order</P>
          <H1>What is your size?</H1>
          <P>{l.title}{l.color ? `, ${l.color}` : ''}.{l.open && l.closes_on ? ` Answer by ${day(l.closes_on)}.` : ''}</P>
          {l.mine && !editing ? (
            <Card>
              <H2>Got it, {l.mine.name}</H2>
              <P>You are down for {l.mine.quantity === 1 ? 'one' : l.mine.quantity} in size {l.mine.size}.{l.open ? '' : ' The list is closed now.'}</P>
              {l.open ? <Button kind="quiet" title="Change my size" onPress={() => setEditing(true)} /> : null}
            </Card>
          ) : l.open ? <Answer token={token} l={l} saved={(v) => { setNow(v); setEditing(false); }} /> : <Note kind="warn">This list is closed. Ask the person who sent you the link.</Note>}
        </Screen>
      ) : null}
    </Loaded>
  );
}

function Answer({ token, l, saved }: { token: string; l: SizeListView; saved: (v: SizeListView) => void }) {
  const send = useSend();
  const [name, setName] = useState(l.mine?.name ?? ''); const [size, setSize] = useState(l.mine?.size ?? ''); const [quantity, setQuantity] = useState(l.mine?.quantity ?? 1);
  return (
    <Card>
      <Field label="Your name" value={name} onChangeText={setName} autoComplete="name" maxLength={80} />
      <Choices label="Your size" options={l.sizes.map((z) => ({ value: z, label: z }))} value={size} onChange={setSize} />
      <Stepper least={1} label="Pieces" value={quantity} onChange={(n) => setQuantity(Math.min(50, Math.max(1, n)))} />
      {send.msg ? <Said ok={send.msg.kind === 'ok'}>{send.msg.text}</Said> : null}
      <Button kind="accent" title="Save my size" busy={send.busy} disabled={!name.trim() || !size} onPress={() => send.run(async () => shop.sizesMine(token, (await AsyncStorage.getItem(KEY).catch(() => null)) ?? '', { name, size, quantity }), (d) => saved(d.list))} />
      <P quiet>Only the person who sent you this link sees your name.</P>
    </Card>
  );
}
