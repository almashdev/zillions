import { withPostal } from '../postal';
import { useEffect, useState } from 'react';
import { dollars, profileFields, toCents } from '../portal-api';
import { portal } from '../portal-session';
import { METHOD, PROVINCES } from '../portal-labels';
import { Loaded, Msg, Pick, Pull, Toggle, useAct } from '../portal-ui';
import { Button, Card, Field, H1, H2, P, Screen } from '../ui';
import { NotMember, useShop } from './ShopHome';

type M = Record<string, { on: boolean; rate: string; extra: string; setup: string }>;
// The shop's own profile: the address blanks are delivered to, methods and rates, capacity and the provinces it ships to
// (site: /shop/profile). Only the owner changes it.
export function ShopProfile() {
  const act = useAct();
  const { data, err, load, copy } = useShop();
  const [v, setV] = useState({ contact_name: '', phone: '', line1: '', line2: '', city: '', province: 'ON', postal_code: '', capacity_per_day: '100', turnaround_days: '', service_provinces: '' });
  const [m, setM] = useState<M>({});
  const home = data?.home;
  useEffect(() => {
    if (!home) return;
    const a = home.shop.address ?? {};
    setV({ contact_name: home.shop.contact_name ?? '', phone: home.shop.phone ?? '', line1: a.line1 ?? '', line2: a.line2 ?? '', city: a.city ?? '', province: a.province ?? 'ON', postal_code: a.postal_code ?? '',
      capacity_per_day: String(home.shop.capacity_per_day ?? 100), turnaround_days: home.shop.turnaround_days === null ? '' : String(home.shop.turnaround_days), service_provinces: home.shop.service_provinces.join(', ') });
    setM(Object.fromEntries(Object.keys(METHOD).map((k) => { const r = home.rates.find((x) => x.method === k); return [k, { on: home.shop.capabilities.includes(k), rate: dollars(r?.unit_cents), extra: dollars(r?.extra_location_cents), setup: dollars(r?.setup_cents) }]; })));
  }, [home]);
  if (data && !home) return <NotMember email={data.email} />;
  if (copy) return <Screen><H1>Profile and rates</H1><P>Your profile opens again with a signal.</P></Screen>;
  const set = (k: keyof typeof v) => (t: string) => setV((x) => ({ ...x, [k]: t }));
  const setMethod = (k: string, p: Partial<M[string]>) => setM((x) => ({ ...x, [k]: { ...x[k]!, ...p } }));
  async function save() {
    for (const [k, x] of Object.entries(m)) if (x.on && toCents(x.rate) === null) { act.setMsg({ kind: 'bad', text: `Give your price per piece for ${METHOD[k]}, like 4.50.` }); return; }
    const r = await act.run(() => portal.shopProfile(profileFields({ ...v, methods: m })));
    if (r.ok) load();
  }
  return (
    <Loaded ready={!!data} err={err} load={load}>
      <Pull onRefresh={load}>
        <H1>Profile and rates</H1>
        <P quiet>Jobs match your method, area and room. Rates are what we pay you per piece.</P>
        {home?.shop.role !== 'owner' ? <P>Only the shop owner changes the profile. Ask them, or write to us.</P> : (
          <>
            <Card>
              <H2>Contact</H2>
              <Field label="Contact person" value={v.contact_name} onChangeText={set('contact_name')} autoComplete="name" />
              <Field label="Phone" value={v.phone} onChangeText={set('phone')} keyboardType="phone-pad" autoComplete="tel" />
            </Card>
            <Card>
              <H2>Delivery address for blanks</H2>
              <Field label="Street" value={v.line1} onChangeText={set('line1')} autoComplete="address-line1" />
              <Field label="Unit (optional)" value={v.line2} onChangeText={set('line2')} autoComplete="address-line2" />
              <Field label="Postal code" value={v.postal_code} onChangeText={(t) => setV((x) => withPostal(x, t))} autoCapitalize="characters" autoComplete="postal-code" />
              <Field label="City" value={v.city} onChangeText={set('city')} />
              <Pick label="Province" value={v.province} options={PROVINCES.map((p) => [p, p] as [string, string])} onChange={set('province')} />
            </Card>
            <H2>Methods and your price per piece to Zillions (blanks are supplied)</H2>
            {Object.entries(METHOD).map(([k, label]) => (
              <Card key={k}>
                <Toggle label={label} value={m[k]?.on ?? false} onChange={(on) => setMethod(k, { on })} />
                <Field label={`${label} per piece ($)`} value={m[k]?.rate ?? ''} onChangeText={(t) => setMethod(k, { rate: t })} keyboardType="decimal-pad" />
                <Field label={`${label} each extra location ($)`} value={m[k]?.extra ?? ''} onChangeText={(t) => setMethod(k, { extra: t })} keyboardType="decimal-pad" />
                <Field label={`${label} setup per job ($)`} value={m[k]?.setup ?? ''} onChangeText={(t) => setMethod(k, { setup: t })} keyboardType="decimal-pad" />
              </Card>
            ))}
            <Card>
              <H2>Capacity and area</H2>
              <Field label="Pieces a day" value={v.capacity_per_day} onChangeText={set('capacity_per_day')} keyboardType="number-pad" />
              <Field label="Days to print a job" value={v.turnaround_days} onChangeText={set('turnaround_days')} keyboardType="number-pad" />
              <Field label="Ships to (provinces, empty for all Canada)" value={v.service_provinces} onChangeText={set('service_provinces')} autoCapitalize="characters" />
            </Card>
            <Msg m={act.msg} />
            <Button title="Save" busy={act.busy} onPress={save} />
          </>
        )}
      </Pull>
    </Loaded>
  );
}
