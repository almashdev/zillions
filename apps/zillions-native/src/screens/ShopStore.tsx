import { useEffect, useState } from 'react';
import { Linking, View } from 'react-native';
import { money, statusWords } from '../api';
import { choosePicture, portal } from '../portal-session';
import { DOMAIN_DNS } from '../portal-labels';
import { Loaded, longDay, Msg, Pull, useAct, useLoad } from '../portal-ui';
import { useCallback } from 'react';
import { Button, Card, Field, H1, H2, Note, P } from '../ui';
import { brand, space } from '../theme';
import { APPLE_RELAY_NOTE, isAppleRelay } from '@almash/kit/forms/apple-relay';
import { NotMember } from './ShopHome';

const HEX = /^#[0-9a-fA-F]{6}$/;

// The shop's own branded store: name, colours, logo and prices (our price plus its markup), at a subdomain or its own
// domain (site: /shop/store). Orders placed there come to this shop.
export function ShopStore() {
  const act = useAct();
  const fn = useCallback(() => portal.shopStore(), []);
  const { data: r, err, load } = useLoad(fn);
  const [v, setV] = useState({ slug: '', name: '', tagline: '', primary: brand.red as string, secondary: brand.black as string, markup_pct: '', contact_email: '', contact_phone: '', custom_domain: '' });
  const [logo, setLogo] = useState<{ uri: string; name: string; type: string } | null>(null);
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
  return (
    <Loaded ready={!!r} err={err} load={load}>
      <Pull onRefresh={load}>
        <H1>Your store</H1>
        <P quiet>{`You set your prices. We keep a ${s?.platform_fee_pct ?? r?.defaults.platform_fee_pct}% platform fee and the blanks cost.`}</P>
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
                  <Button kind="quiet" title={logo ? 'Choose another logo' : 'Choose a logo'} onPress={async () => { const x = await choosePicture(); if (x) setLogo(x); }} />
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
                <P quiet>Your free address {s.free_origin.replace('https://', '')} always works.</P>
                {s.domain_status !== 'verified' ? (
                  <>
                    <P quiet>First, at the company that holds your domain, add this record, then wait. We check every few minutes and email you when we see it:</P>
                    <View style={{ gap: space.xs }}><P>CNAME{'\n'}Name: {s.custom_domain}{'\n'}Value: {s.cname_target}</P><P>TXT (if your domain cannot take a CNAME){'\n'}Name: _zillions-verify.{s.custom_domain}{'\n'}Value: {s.domain_token}</P></View>
                  </>
                ) : null}
              </Card>
            ) : null}
            {r.plan_name ? (
              // No price, link or payment here: store rules do not allow an app to sell or point to a plan sold outside it.
              <Card>
                <H2>Your plan</H2>
                <P>{r.plan_name}</P>
                <P quiet>Plans are managed on your account page on the website.</P>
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
