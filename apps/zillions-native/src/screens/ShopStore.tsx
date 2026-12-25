import { useEffect, useState } from 'react';
import { Alert, Linking, View } from 'react-native';
import { money, statusWords } from '../api';
import { portal, takePhoto } from '../portal-session';
import { DOMAIN_DNS } from '../portal-labels';
import { Loaded, longDay, Msg, Pull, useAct, useLoad } from '../portal-ui';
import { useCallback } from 'react';
import type { PlanCard } from '../portal-api';
import { Badge, Button, Card, Field, H1, H2, Note, P } from '../ui';
import { brand, space } from '../theme';
import { APPLE_RELAY_NOTE, isAppleRelay } from '@almash/kit/forms/apple-relay';
import { NotMember } from './ShopHome';

const HEX = /^#[0-9a-fA-F]{6}$/;

// The shop's own branded store: name, colours, logo and prices (our price plus its markup), at a subdomain or its own
// domain (site: /shop/store). Orders placed there come to this shop.
export function ShopStore() {
  const act = useAct(); const plan = useAct();
  const fn = useCallback(() => portal.shopStore(), []);
  const { data: r, err, load } = useLoad(fn);
  const [v, setV] = useState({ slug: '', name: '', tagline: '', primary: brand.red as string, secondary: brand.black as string, markup_pct: '', contact_email: '', contact_phone: '', custom_domain: '' });
  const [logo, setLogo] = useState<{ uri: string; name: string; type: string } | null>(null); const [pic, setPic] = useState<string | null>(null);
  const s = r?.store;
  useEffect(() => {
    if (!r) return;
    setV({ slug: '', name: s?.name ?? r.shop_name, tagline: s?.tagline ?? '', primary: s?.brand_colors?.primary ?? brand.red, secondary: s?.brand_colors?.secondary ?? brand.black, markup_pct: String(s?.markup_pct ?? r.defaults.markup_pct),
      contact_email: s?.contact_email ?? r.shop_email, contact_phone: s?.contact_phone ?? '', custom_domain: s?.custom_domain ?? '' });
  }, [r, s]);
  if (err?.code === 'refused') return <NotMember email="" />;
  const set = (k: keyof typeof v) => (t: string) => setV((x) => ({ ...x, [k]: t }));
  async function save() {
    if (!HEX.test(v.primary) || !HEX.test(v.secondary)) { act.setMsg({ kind: 'bad', text: 'Write each colour like #cc0000.' }); return; }
    const f: Record<string, string> = { name: v.name, tagline: v.tagline, primary: v.primary, secondary: v.secondary, markup_pct: v.markup_pct, contact_email: v.contact_email, contact_phone: v.contact_phone, custom_domain: v.custom_domain };
    if (!s) f.slug = v.slug;
    const x = await act.run(() => portal.saveStore(f, logo));
    if (x.ok) { setLogo(null); load(); }
  }
  async function doPlan(a: NonNullable<PlanCard['act']>) {
    const x = await plan.run(() => portal.shopPlan(a.do), (d) => (d.url ? 'The payment page is open in your browser. Come back here when you are done and pull down.' : d.message));
    if (x.ok && x.data.url) Linking.openURL(x.data.url).catch(() => plan.setMsg({ kind: 'bad', text: 'The payment page did not open. Open Your store on the website to pay.' }));
    else if (x.ok) load();
  }
  const askPlan = (a: NonNullable<PlanCard['act']>) => (a.ask ? Alert.alert(a.label, a.ask, [{ text: 'Cancel', style: 'cancel' }, { text: a.label, onPress: () => { void doPlan(a); } }]) : void doPlan(a));
  return (
    <Loaded ready={!!r} err={err} load={load}>
      <Pull onRefresh={load}>
        <H1>Your store</H1>
        <P quiet>{`Your own branded store with our catalogue, editor, checkout and proofs. Your customers see only your name. You set your prices above ours; we keep a ${s?.platform_fee_pct ?? r?.defaults.platform_fee_pct}% platform fee and the blanks cost, and pay you the rest per job.`}</P>
        {r && r.shop_status !== 'active' && r.shop_status !== 'paused' ? <P>Your store opens once your shop is active.</P> : r ? (
          <>
            <Card>
              <H2>{s ? (s.name ?? 'Store') : 'Open your store'}</H2>
              {s ? <><P>Your store is at {s.origin.replace('https://', '')}{s.is_active ? '' : ' (switched off: write to us)'}.</P><Button kind="quiet" title="Open my store" onPress={() => Linking.openURL(s.origin).catch(() => {})} /></> : null}
              {r.owner ? (
                <>
                  {!s ? <Field label={`Store address: letters, numbers and dashes, at ${r.root}`} value={v.slug} onChangeText={set('slug')} autoCapitalize="none" placeholder="yourshop" /> : null}
                  <Field label="Store name" value={v.name} onChangeText={set('name')} />
                  <Field label="One line about your store (optional)" value={v.tagline} onChangeText={set('tagline')} maxLength={160} />
                  <Field label="Main colour" value={v.primary} onChangeText={set('primary')} autoCapitalize="none" />
                  <Field label="Second colour" value={v.secondary} onChangeText={set('secondary')} autoCapitalize="none" />
                  <P quiet>Logo (PNG or JPEG, up to 2 MB){logo ? ': chosen' : s?.logo_url ? ': on file' : ''}</P>
                  {pic ? <Note kind="bad">{pic}</Note> : null}
                  <Button kind="quiet" title={logo ? 'Choose another logo' : 'Choose a logo'} onPress={async () => { const x = await takePhoto({ library: true }); setPic(x.problem); if (x.upload) setLogo(x.upload); }} />
                  <Field label={`Your markup over our price, in percent (0 to ${r.defaults.markup_max_pct})`} value={v.markup_pct} onChangeText={set('markup_pct')} keyboardType="decimal-pad" />
                  <Field label="Customer email for your store" value={v.contact_email} onChangeText={set('contact_email')} keyboardType="email-address" autoCapitalize="none" />
                  {isAppleRelay(v.contact_email) ? <Note kind="warn">{APPLE_RELAY_NOTE}</Note> : null}
                  <Field label="Customer phone (optional)" value={v.contact_phone} onChangeText={set('contact_phone')} keyboardType="phone-pad" />
                  <Field label="Your own domain (optional, like shop.yourname.com)" value={v.custom_domain} onChangeText={set('custom_domain')} autoCapitalize="none" />
                  <Msg m={act.msg} />
                  <Button title={s ? 'Save the store' : 'Open my store'} busy={act.busy} onPress={save} />
                </>
              ) : <P>Only the shop owner changes the store.</P>}
            </Card>
            {s?.custom_domain ? (
              <Card>
                <H2>Your own domain</H2>
                <P>Domain: {s.custom_domain}{'\n'}DNS: {DOMAIN_DNS[s.domain_status] ?? s.domain_status}{'\n'}Opens your store: {s.domain_live ? 'Yes' : 'Not yet'}</P>
                <P quiet>Your free address {s.free_origin.replace('https://', '')} always works. Your own domain comes with the Pro plan below.</P>
                {s.domain_status !== 'verified' ? (
                  <>
                    <P quiet>First, at the company that holds your domain, add this record, then wait. We check every few minutes and email you when we see it. You pay only once it works:</P>
                    <View style={{ gap: space.xs }}><P>CNAME{'\n'}Name: {s.custom_domain}{'\n'}Value: {s.cname_target}</P><P>TXT (if your domain cannot take a CNAME){'\n'}Name: _zillions-verify.{s.custom_domain}{'\n'}Value: {s.domain_token}</P></View>
                  </>
                ) : null}
              </Card>
            ) : null}
            {r.plan ? (
              <Card>
                <H2>Your plan</H2>
                {r.plan.note ? <Note kind="warn">{r.plan.note}</Note> : null}
                {r.plan.notice ? <Note kind={r.plan.notice.tone === 'warn' ? 'warn' : 'ok'}>{r.plan.notice.text}</Note> : null}
                <Msg m={plan.msg} />
                {r.plan.cards.map((x) => (
                  <Card key={x.key}>
                    <P bold>{x.name}: {x.price}</P>
                    {x.now ? <Badge kind="ok">Your plan</Badge> : null}
                    <P quiet>{x.blurb}</P>
                    {x.lines.map((l) => <P key={l.text} quiet={!l.has}>{l.has ? 'Yes: ' : 'Not included: '}{l.text}</P>)}
                    {r.owner && x.act ? <Button title={x.act.label} kind={x.act.do === 'cancel' ? 'quiet' : 'primary'} busy={plan.busy} onPress={() => askPlan(x.act!)} /> : null}
                  </Card>
                ))}
                <P quiet>You can stop Pro at any time: it stays on to the end of the month you paid for. If a payment fails, it stays on for {s!.domain_grace_days} days while you pay with another card.</P>
                {!r.owner ? <P quiet>Only the shop owner changes the plan.</P> : null}
                {r.plan.receipts.length ? <P quiet>Receipts{'\n'}{r.plan.receipts.join('\n')}</P> : null}
              </Card>
            ) : null}
            <Card>
              <H2>Your customers</H2>
              <P>{r.customers} customer{r.customers === 1 ? '' : 's'}, {r.orders.length} order{r.orders.length === 1 ? '' : 's'}.</P>
              {r.orders.map((o) => <P key={o.number} quiet>{o.number} {statusWords(o.status)}, {money(o.total_cents)}{'\n'}{o.customer_name}, {o.email}{'\n'}{longDay(o.created_at)}</P>)}
            </Card>
          </>
        ) : null}
      </Pull>
    </Loaded>
  );
}
