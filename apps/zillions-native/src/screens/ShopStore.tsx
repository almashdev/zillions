import { useEffect, useState } from 'react';
import { Linking, View } from 'react-native';
import { money, statusWords } from '../api';
import { portal, takePhoto } from '../portal-session';
import { DOMAIN_DNS, DOMAIN_PLAN } from '../portal-labels';
import { Loaded, longDay, Msg, Pull, useAct, useLoad } from '../portal-ui';
import { useCallback } from 'react';
import { Button, Card, Field, H1, H2, Note, P } from '../ui';
import { space } from '../theme';
import { APPLE_RELAY_NOTE, isAppleRelay } from '@almash/kit/forms/apple-relay';
import { NotMember } from './ShopHome';

const BACK: Record<string, [boolean, string]> = { paid: [true, 'Thanks. Your own domain switches on as soon as the payment is confirmed, usually within a minute.'], cancelled: [false, 'No payment was taken. Your store stays at its free address.'], unavailable: [false, 'Card payments are not open yet. Try again soon, or write to us.'] };
const HEX = /^#[0-9a-fA-F]{6}$/;

// The shop's own branded store: name, colours, logo and prices (our price plus its markup), at a subdomain or its own
// domain (site: /shop/store). Orders placed there come to this shop.
export function ShopStore({ q_domain, q_why }: { q_domain?: string; q_why?: string }) {
  const act = useAct(); const dom = useAct();
  const fn = useCallback(() => portal.shopStore(), []);
  const { data: r, err, load } = useLoad(fn);
  const [v, setV] = useState({ slug: '', name: '', tagline: '', primary: '#cc0000', secondary: '#0a0a0a', markup_pct: '', contact_email: '', contact_phone: '', custom_domain: '' });
  const [logo, setLogo] = useState<{ uri: string; name: string; type: string } | null>(null); const [pic, setPic] = useState<string | null>(null);
  const s = r?.store;
  useEffect(() => {
    if (!r) return;
    setV({ slug: '', name: s?.name ?? r.shop_name, tagline: s?.tagline ?? '', primary: s?.brand_colors?.primary ?? '#cc0000', secondary: s?.brand_colors?.secondary ?? '#0a0a0a', markup_pct: String(s?.markup_pct ?? r.defaults.markup_pct),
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
  async function subscribe() { const x = await dom.run(() => portal.domainSubscribe(), () => 'Opening the secure card page.'); if (x.ok) Linking.openURL(x.data.url).catch(() => {}); }
  const back = q_domain && (BACK[q_domain] ?? (q_domain === 'refused' ? [false, q_why ?? 'That did not work. Try again.'] as [boolean, string] : null));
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
                {back ? <Note kind={back[0] ? 'ok' : 'bad'}>{back[1]}</Note> : null}
                <P>Domain: {s.custom_domain}{'\n'}DNS: {DOMAIN_DNS[s.domain_status] ?? s.domain_status}{'\n'}Plan: {s.domain_sub_status ? (DOMAIN_PLAN[s.domain_sub_status] ?? s.domain_sub_status) : `Not started (${money(s.domain_price_cents)} a month)`}
                  {s.domain_sub_status === 'canceling' && s.domain_period_end ? `\nOn until: ${longDay(s.domain_period_end)}` : ''}{s.domain_sub_status === 'past_due' && s.domain_grace_until ? `\nSwitches off on: ${longDay(s.domain_grace_until)}` : ''}</P>
                <P quiet>Your free address {s.free_origin.replace('https://', '')} always works. Your own domain is {money(s.domain_price_cents)} a month, billed by card, and you can stop it at any time: it stays on to the end of the month you paid for. If a payment fails, it stays on for {s.domain_grace_days} days while you update your card.</P>
                {s.domain_status !== 'verified' ? (
                  <>
                    <P quiet>First, at the company that holds your domain, add this record, then wait. We check every few minutes and email you when we see it. You pay only once it works:</P>
                    <View style={{ gap: space.xs }}><P>CNAME{'\n'}Name: {s.custom_domain}{'\n'}Value: {s.cname_target}</P><P>TXT (if your domain cannot take a CNAME){'\n'}Name: _zillions-verify.{s.custom_domain}{'\n'}Value: {s.domain_token}</P></View>
                  </>
                ) : null}
                <Msg m={dom.msg} />
                {r.owner && s.domain_status === 'verified' && (!s.domain_sub_status || s.domain_sub_status === 'ended') ? <><Button title="Switch on my domain" busy={dom.busy} onPress={subscribe} /><P quiet>{money(s.domain_price_cents)} a month, on a secure card page</P></> : null}
                {r.owner && (s.domain_sub_status === 'active' || s.domain_sub_status === 'past_due') ? <Button kind="quiet" title="Stop my own domain" busy={dom.busy} onPress={async () => { const x = await dom.run(() => portal.domainCancel()); if (x.ok) load(); }} /> : null}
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
