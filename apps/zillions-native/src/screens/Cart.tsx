import { Text, View } from 'react-native';
import { toLines } from '../cart';
import { DesignPictures } from '../design/Garment';
import { METHOD } from '../portal-labels';
import { cad, cart, shop, useCartItems, useLoad } from '../shop-session';
import { useGo } from '../nav';
import { LineTools, ShareCart } from './CartTools';
import { Bar, Line } from '../shop-ui';
import { Badge, Button, Card, Empty, Enter, H1, H2, Kicker, Note, P, Screen, Skeleton, useTheme, Pair } from '../ui';
import { font, space, type } from '../theme';

// The site's /cart: your lines, the subtotal, shipping with the free shipping bar, and on to checkout. The server prices
// the lines again, so a price that changed since you added it shows here.
export function Cart() {
  const { c } = useTheme(); const go = useGo(); const items = useCartItems();
  const sum = useLoad(() => shop.cart(toLines(items)), [JSON.stringify(toLines(items))]);
  const s = sum.data;
  const sub = s ? s.subtotal_cents : items.reduce((a, i) => a + i.line_total_cents, 0);
  const shipping = s?.shipping_cents ?? 0;
  return (
    <Screen wide>
      <Kicker>Your Order</Kicker>
      <H1>Cart</H1>
      {items.length === 0 ? (
        <>
          <Empty title="Your cart is empty" />
          <Button kind="accent" title="Browse Products" onPress={() => go('/catalog')} />
        </>
      ) : (
        <>
          {sum.err ? <Note kind="warn">{sum.err.code === 'offline' ? 'You are offline. Showing the prices from when you added each item.' : sum.err.text}</Note> : null}
          <Pair>
            <>
              {items.map((i, n) => {
                const l = s?.lines[n];
                const line = l?.line_total_cents ?? i.line_total_cents, setup = l?.setup_cents ?? i.setup_cents, unit = l?.unit_cents ?? i.unit_cents, big = l ? Number(l.specs.size_extra_cents ?? 0) : i.size_extra_cents ?? 0;
                return (
                  <Enter key={i.id} index={n}>
                    <Card>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.m }}>
                        <DesignPictures name={i.productName} type={i.productType} hex={i.hex} sides={i.sides} render={i.canvasRenderUrl} />
                        <View style={{ flex: 1, minWidth: 150, gap: space.xs }}>
                          <Text style={{ color: c.text, fontSize: type.body, fontFamily: font.bodyBold }}>{i.productName}</Text>
                          <Text style={{ color: c.text2, fontFamily: font.body, fontSize: type.small }}>
                            {i.color} • {METHOD[i.printMethod] ?? i.printMethod} • {i.locations.map((x) => x.replace('_', ' ')).join(', ')}
                            {i.printMethod === 'screen_print' && i.specs.color_count ? ` • ${i.specs.color_count} ${i.specs.color_count === 1 ? 'colour' : 'colours'}` : ''}{i.printMethod === 'embroidery' && i.specs.stitch_count ? ` • ${(i.specs.stitch_count / 1000).toFixed(0)}k stitches` : ''}
                          </Text>
                          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs }}>
                            {Object.entries(i.sizeBreakdown).filter(([, q]) => q > 0).map(([sz, q]) => <Badge key={sz} kind="ok">{`${sz}: ${q}`}</Badge>)}
                          </View>
                        </View>
                      </View>
                      <Line label={`${i.quantity} pcs total`} value={cad(line)} strong />
                      {setup > big ? <P quiet>incl. {cad(setup - big)} setup</P> : null}
                      {l?.specs.setup_done ? <P quiet>Same design, so its setup is not charged again</P> : null}
                      {big > 0 ? <P quiet>incl. {cad(big)} for 2XL and larger</P> : null}
                      <P quiet>{cad(unit)}/pc</P>
                      <LineTools item={i} offered={s?.offered?.[n] ?? []} />
                      <Button kind="quiet" title={`Remove ${i.productName}`} onPress={() => cart.remove(i.id)} />
                    </Card>
                  </Enter>
                );
              })}
              <ShareCart items={items} />
            </>
            <>
              <Card>
                <H2>Order Summary</H2>
                {sum.busy && !s ? <Skeleton rows={3} /> : (
                  <>
                    <Line label="Subtotal" value={cad(sub)} />
                    <Line label="Shipping" value={s?.shipping?.free ? 'Free' : cad(shipping)} />
                    <Line strong label="Total before tax" value={cad(sub + shipping)} />
                    {s?.shipping && !s.shipping.free ? <><P quiet>{cad(s.shipping.until_free_cents)} more for free shipping</P><Bar pct={s.shipping.progress_pct} /></> : null}
                  </>
                )}
                <Button kind="accent" title="Proceed to Checkout" onPress={() => go('/checkout')} />
                <Button kind="quiet" title="Continue Shopping" onPress={() => go('/catalog')} />
              </Card>
            </>
          </Pair>
        </>
      )}
    </Screen>
  );
}
