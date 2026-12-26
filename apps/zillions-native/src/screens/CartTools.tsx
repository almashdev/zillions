import { useState } from 'react';
import { Share, View } from 'react-native';
import { sizesTotal, type CartItem } from '../cart';
import { cart, shop } from '../shop-session';
import { useGo } from '../nav';
import { Stepper, useSend } from '../shop-ui';
import { Button, Card, Field, H2, P, Said } from '../ui';
import { space } from '../theme';

/** Change the pieces of a cart line by size, or let the team fill in their own sizes by link. */
export function LineTools({ item, offered }: { item: CartItem; offered: string[] }) {
  const go = useGo(); const send = useSend();
  const [draft, setDraft] = useState<Record<string, number> | null>(null);
  const sizes = [...new Set([...offered, ...Object.keys(item.sizeBreakdown)])];
  if (draft) {
    const total = sizesTotal(draft);
    return (
      <View style={{ gap: space.s }}>
        {sizes.map((z) => <Stepper key={z} label={z} value={draft[z] ?? 0} onChange={(n) => setDraft({ ...draft, [z]: n })} />)}
        <Button title={`Save ${total} ${total === 1 ? 'piece' : 'pieces'}`} disabled={total === 0} onPress={() => { cart.setSizes(item.id, draft); setDraft(null); }} />
        <Button kind="quiet" title="Keep it as it was" onPress={() => setDraft(null)} />
      </View>
    );
  }
  const collect = () => send.run(() => shop.sizesMake({ title: item.productName, color: item.color, sizes, cart_line: item }), (d) => { cart.setSizeList(item.id, d.manage_token); go(`/sizes/manage/${d.manage_token}`); });
  return (
    <>
      <Button kind="quiet" title="Change sizes" onPress={() => setDraft({ ...item.sizeBreakdown })} />
      {item.sizeList ? <Button kind="quiet" title="Open the team size list" onPress={() => go(`/sizes/manage/${item.sizeList}`)} /> : sizes.length > 1 ? <Button kind="quiet" title="Collect team sizes" busy={send.busy} onPress={collect} /> : null}
      {send.msg ? <Said ok={send.msg.kind === 'ok'}>{send.msg.text}</Said> : null}
    </>
  );
}

/** One link that holds this cart: open it on another device, or send it to the person who approves the spending. */
export function ShareCart({ items }: { items: CartItem[] }) {
  const send = useSend();
  const [open, setOpen] = useState(false); const [f, setF] = useState({ name: '', email: '', note: '' }); const [url, setUrl] = useState('');
  if (url) return (
    <Card>
      <H2>Your cart has a link</H2>
      <P>Whoever opens it sees the items at today's prices, and can approve, ask for a change or pay. We email you the answer. The link works for 90 days.</P>
      <Button title="Send the link" onPress={() => { void Share.share({ message: url }); }} />
      <Button kind="quiet" title="Make a new link" onPress={() => setUrl('')} />
    </Card>
  );
  return (
    <Card>
      <H2>Need a yes from someone first?</H2>
      <P quiet>Get a link to this cart. Send it to the person who approves it, or keep it to finish later on any device.</P>
      {open ? (
        <>
          <Field label="Your name" value={f.name} onChangeText={(v) => setF({ ...f, name: v })} autoComplete="name" />
          <Field label="Your email, for the answer" value={f.email} onChangeText={(v) => setF({ ...f, email: v })} autoComplete="email" keyboardType="email-address" autoCapitalize="none" />
          <Field label="A note they will read (optional)" value={f.note} onChangeText={(v) => setF({ ...f, note: v })} multiline maxLength={1000} />
          {send.msg ? <Said ok={send.msg.kind === 'ok'}>{send.msg.text}</Said> : null}
          <Button title="Make the link" busy={send.busy} onPress={() => send.run(() => shop.cartLink(items, f), (d) => setUrl(d.url))} />
        </>
      ) : <Button kind="quiet" title="Save or share this cart" onPress={() => setOpen(true)} />}
    </Card>
  );
}
