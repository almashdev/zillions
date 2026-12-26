import { useState } from 'react';
import { Share, View } from 'react-native';
import { fromSite, sizesTotal } from '../cart';
import type { SizeListManage } from '../shop-api';
import { cart, shop, siteFile, useLoad } from '../shop-session';
import { useGo } from '../nav';
import { Choices, Line, Loaded, Stepper, useSend } from '../shop-ui';
import { Badge, Button, Card, Field, H1, H2, Note, P, Screen, Said } from '../ui';
import { space } from '../theme';

// The site's /sizes/manage/[token]: the organizer's private page. Send the link, see who answered, use the sizes in the cart
// or on the quote.
export function SizeManage({ token }: { token: string }) {
  const go = useGo(); const send = useSend();
  const { data, err, busy, reload, set } = useLoad(() => shop.sizesManage(token, 'manage'), [token]);
  const l = data?.list;
  const act = (what: Parameters<typeof shop.sizesManage>[1], b: Record<string, unknown> = {}, then?: (x: SizeListManage) => void) => send.run(() => shop.sizesManage(token, what, b), (d) => { set(d); then?.(d.list); });
  const use = () => act('use', {}, (x) => {
    if (!x.used_sizes || !x.cart_line) return;
    const line = x.cart_line;
    if (cart.get().some((i) => i.id === line.id && i.productId === line.productId)) cart.setSizes(line.id, x.used_sizes);
    else cart.add({ ...fromSite({ ...line, sizeBreakdown: x.used_sizes, lineTotal: line.unitPrice * sizesTotal(x.used_sizes) + line.setupFees }), sizeList: token });
    go('/cart');
  });
  return (
    <Loaded busy={busy} err={err} hasData={!!l} retry={reload}>
      {l ? (
        <Screen>
          <P quiet>Team sizes{l.quote_number ? `, quote ${l.quote_number}` : ''}</P>
          <H1>{l.title}</H1>
          <P>{l.color ? `${l.color}. ` : ''}Each person opens the link and picks a size. You see the count here.</P>
          {l.used_at && l.used_sizes ? <Note kind="ok">{l.quote_token ? 'These sizes are on your quote' : 'These sizes are in your cart'}: {Object.entries(l.used_sizes).map(([s, n]) => `${s} x ${n}`).join(', ')}.</Note> : null}
          {l.open ? <Button title="Send the team link" onPress={() => { void Share.share({ message: `Pick your size for ${l.title}: ${siteFile(`/sizes/${l.token}`)}` }); }} /> : null}
          <Card>
            <H2>{l.pieces} {l.pieces === 1 ? 'piece' : 'pieces'}{l.target ? ` of ${l.target}` : ''}, {l.answers.length} {l.answers.length === 1 ? 'person' : 'people'}</H2>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{l.sizes.filter((z) => l.counts[z]).map((z) => <Badge key={z} kind="ok">{`${z}: ${l.counts[z]}`}</Badge>)}</View>
            {l.target !== null && l.pieces > 0 && l.pieces !== l.target ? <P quiet>Your quote is for {l.target} pieces. {l.pieces < l.target ? `${l.target - l.pieces} more to go.` : `Take off ${l.pieces - l.target}, or reply to our email and we change the quote.`}</P> : null}
            {send.msg ? <Said ok={send.msg.kind === 'ok'}>{send.msg.text}</Said> : null}
            {!l.used_at || l.open ? <Button kind="accent" title={l.quote_token ? 'Use these sizes on my quote' : 'Put these sizes in my cart'} busy={send.busy} disabled={l.pieces === 0 || (l.target !== null && l.pieces !== l.target)} onPress={use} /> : null}
            <Button kind="quiet" title={l.open ? 'Close the list' : 'Open the list again'} disabled={send.busy} onPress={() => act(l.open ? 'close' : 'open')} />
            <Button kind="quiet" title="See new answers" disabled={send.busy} onPress={() => act('manage')} />
          </Card>
          <H2>Who answered</H2>
          {l.answers.length === 0 ? <P>Nobody yet. Names show here as people answer.</P> : l.answers.map((a) => <Card key={a.id}><Line label={a.name} value={`${a.quantity} x ${a.size}`} />{l.open ? <Button kind="quiet" title={`Remove ${a.name}`} disabled={send.busy} onPress={() => act('remove', { id: a.id })} /> : null}</Card>)}
          {l.status === 'open' ? <Add l={l} busy={send.busy} add={(b, done) => { void act('add', b, done); }} /> : null}
          <Button kind="quiet" title={l.quote_token ? 'Back to your quote' : 'Open your cart'} onPress={() => go(l.quote_token ? `/q/${l.quote_token}` : '/cart')} />
        </Screen>
      ) : null}
    </Loaded>
  );
}

function Add({ l, busy, add }: { l: SizeListManage; busy: boolean; add: (b: Record<string, unknown>, done: () => void) => void }) {
  const [name, setName] = useState(''); const [size, setSize] = useState(''); const [quantity, setQuantity] = useState(1);
  return (
    <Card>
      <H2>Add a person</H2>
      <Field label="Name" value={name} onChangeText={setName} maxLength={80} />
      <Choices label="Size" options={l.sizes.map((z) => ({ value: z, label: z }))} value={size} onChange={setSize} />
      <Stepper least={1} label="Pieces" value={quantity} onChange={(n) => setQuantity(Math.min(50, Math.max(1, n)))} />
      <Button title="Add" busy={busy} disabled={!name.trim() || !size} onPress={() => add({ name, size, quantity }, () => { setName(''); setSize(''); setQuantity(1); })} />
      {!name.trim() || !size ? <P quiet>Type the name and pick a size.</P> : null}
    </Card>
  );
}
