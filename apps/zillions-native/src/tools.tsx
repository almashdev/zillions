// The tools of the site's pages, native: the price calculator, the method picker, the artwork check, the home page's live
// price, the brand finder and the two application forms. A page names the tool it holds (block `tool`) and the choices it
// opens with. Prices, methods and sentences come from the site (POST /shop/tool), and the artwork check runs here on the
// phone with the site's own rules (artwork-check.ts), because the file must never leave it.
import { useUnsent } from './unsent';
import { startTransition, useEffect, useState, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { FormVoice } from '@almash/kit/native-app/voice-slot';
import { APPLE_RELAY_NOTE, isAppleRelay } from '@almash/kit/forms/apple-relay';
import { checkArtwork, isVector, type Verdict } from './artwork-check';
import { chooseFile, choosePhoto, pixelsOf, type Picked } from './design/artwork';
import { Garment, GROUND } from './design/Garment';
import { useFrame } from './frame';
import { useGo } from './nav';
import { METHOD } from './portal-labels';
import { Toggle } from './portal-ui';
import type { PriceSpec, Tools } from './shop-api';
import { shop, useLoad } from './shop-session';
import { Bar, Choices, Swatch, Toggles, useSend } from './shop-ui';
import { font, HIT, space, type } from './theme';
import { Button, Card, Chips, Empty, Field, H1, H2, Kicker, Note, P, Row, Skeleton, useTheme, Said } from './ui';

type With = Record<string, unknown>;
const str = (v: unknown) => (typeof v === 'string' ? v : undefined);

/** The answer to the choices on the screen, asked again a moment after they change. An answer to older choices never stays. */
function useTool<T extends keyof Tools>(tool: T, choices: With) {
  const now = JSON.stringify(choices); const [asked, setAsked] = useState(now);
  useEffect(() => { const t = setTimeout(() => setAsked(now), 250); return () => clearTimeout(t); }, [now]);
  const r = useLoad(() => shop.tool(tool, JSON.parse(asked) as With), [asked]);
  return { ...r, old: r.busy || asked !== now };
}
/** What a tool says, in a box with the site's red line on top; faint while the next answer is on its way. */
function Answer({ old, err, retry, children }: { old: boolean; err: { text: string } | null; retry: () => void; children: ReactNode }) {
  const { c } = useTheme();
  if (err) return <View style={{ gap: space.s }}><Note kind="bad">{err.text}</Note><Button title="Try again" onPress={retry} /></View>;
  return <View accessibilityLiveRegion="polite" style={{ borderTopWidth: 4, borderTopColor: c.accent, backgroundColor: c.surface, padding: space.l, gap: space.s, opacity: old ? 0.55 : 1 }}>{children}</View>;
}
function Price({ each, after }: { each: string; after: string }) {
  const { c } = useTheme();
  return <Text style={{ color: c.text, fontFamily: font.body, fontSize: type.body }}><Text style={{ fontFamily: font.sub, fontSize: type.h1, lineHeight: 46 }}>{each}</Text>{` ${after}`}</Text>;
}
/** How many: a number to type and the usual amounts to tap. An empty box asks for one piece, as on the site. */
function Quantity({ label, value, quick, onChange }: { label: string; value: number; quick: number[]; onChange: (n: number) => void }) {
  const [words, setWords] = useState(String(value));
  return (
    <View style={{ gap: space.s }}>
      <Field label={label} value={words} keyboardType="number-pad" maxLength={5} selectTextOnFocus onChangeText={(v) => { const d = v.replace(/\D/g, ''); setWords(d); onChange(Math.min(10_000, Math.max(1, Number(d) || 1))); }} onBlur={() => setWords(String(value))} />
      <Chips label={`${label}, usual amounts`} options={quick.map((n) => ({ value: n, label: String(n) }))} value={value} onChange={(n) => { setWords(String(n)); onChange(n); }} />
    </View>
  );
}

function PriceTool({ w }: { w: With }) {
  const go = useGo(); const { c } = useTheme();
  const [spec, setSpec] = useState<Partial<PriceSpec>>({ type: str(w.type), size: str(w.size), quantity: Number(w.quantity) || 50 }); const [method, setMethod] = useState(str(w.method));
  const { data, err, old, reload } = useTool('price', { ...spec, method, brand: str(w.brand) });
  if (!data) return err ? <Answer old={false} err={err} retry={reload}>{null}</Answer> : <Skeleton rows={6} />;
  const { form, answer: a } = data, s: PriceSpec = { ...data.spec, ...(JSON.parse(JSON.stringify(spec)) as Partial<PriceSpec>) }, set = (p: Partial<PriceSpec>) => setSpec({ ...s, ...p });
  return (
    <View style={{ gap: space.l }}>
      <Answer old={old} err={err} retry={reload}>
        <Kicker>{str(w.heading) ?? 'Your price'}</Kicker>
        <Price each={a.each} after="a piece, all in" />
        <P>{`${a.what}: ${a.total} before tax${a.setup}.`}</P>
        <P quiet>{a.delivery}</P>
      </Answer>
      <Quantity label="How many pieces" value={s.quantity} quick={form.quick} onChange={(quantity) => set({ quantity })} />
      {w.pick ? <Choices label="Product" options={form.products.map(({ value, label }) => ({ value, label }))} value={s.type} onChange={(v) => set({ type: v })} /> : null}
      <Choices label="Colours in the design" options={form.colours} value={s.colours} onChange={(colours) => set({ colours })} />
      <Choices label="Size of the design" options={form.sizes} value={s.size} onChange={(size) => set({ size })} />
      <Choices label="Places on the garment" options={form.places} value={s.places} onChange={(places) => set({ places })} />
      <Choices label="Speed" options={form.speeds} value={s.speed} onChange={(speed) => set({ speed })} />
      {form.products.find((p) => p.value === s.type)?.dark ? <Toggle label="The garment is coloured or dark" value={s.dark} onChange={(dark) => set({ dark })} /> : null}
      <View accessibilityRole="radiogroup" accessibilityLabel="The same design with each method" style={{ gap: space.xs }}>
        <Kicker>The same design with each method</Kicker>
        {a.rows.map((r) => { const on = r.method === a.method; return (
          <Pressable key={r.method} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={`${r.label}, ${r.each}${r.lowest ? ', lowest price' : ''}`} onPress={() => setMethod(r.method)}
            style={{ minHeight: HIT, justifyContent: 'center', gap: 6, padding: space.m, borderWidth: 1, borderColor: on ? c.accent : c.line, backgroundColor: on ? c.surface : c.card }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.m }}>
              <Text style={{ flex: 1, color: c.text, fontFamily: on ? font.bodyBold : font.body, fontSize: type.body }}>{r.label}{r.lowest ? <Text style={{ color: c.text2, fontFamily: font.body, fontSize: type.small }}>{'\n'}Lowest price</Text> : null}</Text>
              <Text style={{ color: c.text, fontFamily: font.bodyBold, fontSize: type.body }}>{r.each}</Text>
            </View>
            <Bar still pct={r.pct} />
          </Pressable>
        ); })}
        {a.left_out ? <P quiet>{a.left_out}</P> : null}
      </View>
      {a.next ? <Note kind="ok">{a.next}</Note> : null}
      <Button title="Design yours" onPress={() => go(a.design)} />
      <Button kind="quiet" title="Get this as a quote" onPress={() => go(a.quote)} />
    </View>
  );
}

function PickerTool() {
  const go = useGo(); const [s, setS] = useState({ garment: 'cotton', art: 'flat', quantity: 50 });
  const { data, err, old, reload } = useTool('picker', s);
  if (!data) return err ? <Answer old={false} err={err} retry={reload}>{null}</Answer> : <Skeleton rows={6} />;
  const { form, answer: a } = data;
  return (
    <View style={{ gap: space.l }}>
      <Choices label="1. What are you decorating?" options={form.garments} value={s.garment} onChange={(garment) => setS({ ...s, garment })} />
      <Choices label="2. What does the design look like?" options={form.arts} value={s.art} onChange={(art) => setS({ ...s, art })} />
      <Quantity label="3. How many pieces?" value={s.quantity} quick={form.quick} onChange={(quantity) => setS({ ...s, quantity })} />
      <Answer old={old} err={err} retry={reload}>
        <Kicker>Pick this</Kicker>
        <H1>{a.method}</H1>
        <P>{a.why}</P>
        <Price each={a.each} after={a.line} />
        {a.other ? <P quiet>{a.other}</P> : null}
      </Answer>
      <Button title="Get a quote for this" onPress={() => go(a.quote)} />
      <Button kind="quiet" title={a.about.label} onPress={() => go(a.about.href)} />
    </View>
  );
}

const TONE: Record<Verdict, 'ok' | 'warn' | 'bad'> = { good: 'ok', ok: 'warn', low: 'bad', unknown: 'warn' };
function ArtworkTool() {
  const [file, setFile] = useState<{ name: string; w: number | null; h: number | null } | null>(null); const [inches, setInches] = useState('10');
  const read = async (pick: () => Promise<Picked | null>) => { const f = await pick(); if (!f) return; const s = isVector(f.name) ? null : await pixelsOf(f.uri); setFile({ name: f.name, w: s?.w ?? null, h: s?.h ?? null }); };
  const r = file ? checkArtwork(file.name, file.w, file.h, Math.min(30, Math.max(1, Number(inches) || 10))) : null;
  return (
    <Card>
      <H2>Check your file</H2>
      <P quiet>The file stays on your device. We read its size, nothing is sent.</P>
      <Button kind="quiet" title="Choose a photo" onPress={() => read(choosePhoto)} />
      <Button kind="quiet" title="Choose a file" onPress={() => read(chooseFile)} />
      <Field label="Print width, inches" value={inches} onChangeText={(v) => setInches(v.replace(',', '.').replace(/[^\d.]/g, '').slice(0, 4))} keyboardType="decimal-pad" selectTextOnFocus />
      {r ? <Note kind={TONE[r.verdict]}>{`${file!.name}\n${r.title}. ${r.detail}`}</Note> : <P quiet>Pick a file to see how large it can print.</P>}
    </Card>
  );
}

function LiveTool() {
  const go = useGo(); const { room } = useFrame(); const [s, setS] = useState<{ type?: string; colour?: string; quantity: number }>({ quantity: 50 });
  const { data, err, old, reload } = useTool('live', s);
  if (!data) return err ? <Answer old={false} err={err} retry={reload}>{null}</Answer> : <Skeleton rows={6} />;
  const { form, answer: a, colours, colour } = data, w = Math.min(320, room * 0.7);
  return (
    <View style={{ gap: space.l }}>
      <View style={{ width: w, height: w, alignSelf: 'center', backgroundColor: GROUND }}><Garment type={a.type} hex={a.hex} logo={a.ink} label={`${a.name} with your logo on the front`} /></View>
      <Chips label="Product" options={form.products} value={a.type} onChange={(t) => setS({ ...s, type: t, colour })} />
      <View style={{ gap: space.xs }}><Kicker>Colour: {colour}</Kicker><View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{colours.map((x) => <Swatch key={x.color} hex={x.color_hex} label={x.color} on={x.color === colour} onPress={() => setS({ ...s, colour: x.color })} />)}</View></View>
      <Quantity label="How many pieces" value={s.quantity} quick={form.quick} onChange={(quantity) => setS({ ...s, quantity })} />
      <Answer old={old} err={err} retry={reload}>
        <Price each={a.each} after="each" />
        <P>{`${a.total} ${a.line}`}</P>
        <P quiet>{a.delivery}</P>
      </Answer>
      {data.offer ? <Note kind="ok">{`${data.offer.words} Code ${data.offer.code} at checkout.`}</Note> : null}
      <Button title={a.button} onPress={() => go(a.href)} />
    </View>
  );
}

const letters = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
function BrandsTool({ w }: { w: With }) {
  const go = useGo(); const [q, setQ] = useState(''); const { room, pair, grow } = useFrame();
  const all = Array.isArray(w.brands) ? (w.brands as Array<[string, string]>) : [], hit = all.filter(([, n]) => letters(n).includes(letters(q)));
  const by = new Map<string, Array<[string, string]>>();
  for (const b of hit) { const k = /[A-Z]/i.test(b[1].charAt(0)) ? b[1].charAt(0).toUpperCase() : '0 to 9'; by.set(k, [...(by.get(k) ?? []), b]); }
  // the first letters at once, the other hundred-odd rows after the page has slid in
  const [rest, setRest] = useState(false);
  useEffect(() => { const t = setTimeout(() => startTransition(() => setRest(true)), 450); return () => clearTimeout(t); }, []);
  const width = pair && grow < 1.3 ? '31%' : room / grow < 360 ? '100%' : '48.5%';
  return (
    <View style={{ gap: space.m }}>
      <H2>All {all.length} brands</H2>
      <Field label="Find a brand" value={q} onChangeText={setQ} placeholder="Gildan, Carhartt, New Era" returnKeyType="search" autoCorrect={false} />
      {hit.length === 0 ? <><Empty title="No brand by that name here" /><Button kind="quiet" title="Ask for it on a quote" onPress={() => go(`/quote?style=${encodeURIComponent(q.trim())}`)} /></> : null}
      {[...by].slice(0, rest || q ? undefined : 3).map(([k, list]) => (
        <View key={k} style={{ gap: space.xs }}><H2>{k}</H2><View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: '3%' }}>{list.map(([slug, name]) => <View key={slug} style={{ width }}><Row title={name} onPress={() => go(`/brands/${slug}`)} /></View>)}</View></View>
      ))}
    </View>
  );
}

/** The fields every application has: who, where to reach them, and Apple's note about a hidden address. */
function Person({ name, f, set, left }: { /** they left one of the fields */ left: () => void; name: string; f: { name: string; email: string; phone: string }; set: (p: Partial<{ name: string; email: string; phone: string }>) => void }) {
  return (
    <>
      <Field label={name} value={f.name} onChangeText={(v) => set({ name: v })} onBlur={left} autoComplete="name" />
      <Field label="Email" value={f.email} onChangeText={(v) => set({ email: v })} onBlur={left} keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" />
      {isAppleRelay(f.email) ? <Note kind="warn">{APPLE_RELAY_NOTE}</Note> : null}
      <Field label="Phone (optional)" value={f.phone} onChangeText={(v) => set({ phone: v })} onBlur={left} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" />
    </>
  );
}
function PartnerForm() {
  const [f, setF] = useState({ name: '', email: '', phone: '', organisation: '', audience: '' }); const [sent, setSent] = useState(false); const send = useSend(); const unsent = useUnsent('partner', '/partners', f);
  if (sent) return <Said ok>Thanks, your application is in. We reply by email within two business days.</Said>;
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  return (
    <Card>
      <FormVoice fields={[{ id: 'name', label: 'Your name', kind: 'text' }, { id: 'email', label: 'Email', kind: 'email' }, { id: 'phone', label: 'Phone', kind: 'text' }, { id: 'organisation', label: 'Club, school or company', kind: 'text' }, { id: 'audience', label: 'Who would you send', kind: 'long' }]} values={f} onFill={set} />
      <Person name="Your name" f={f} set={set} left={unsent.left} />
      <Field label="Club, school or company (optional)" value={f.organisation} onChangeText={(organisation) => set({ organisation })} autoComplete="organization" />
      <Field label="Who would you send to us, and roughly how many people?" value={f.audience} onChangeText={(audience) => set({ audience })} multiline />
      {send.msg ? <Said ok={send.msg.kind === 'ok'}>{send.msg.text}</Said> : null}
      <Button title="Send my application" busy={send.busy} onPress={() => send.run(() => shop.lead({ kind: 'partner', name: f.name, email: f.email, phone: f.phone, message: f.audience, detail: { organisation: f.organisation, audience: f.audience } }), () => { unsent.sent(); setSent(true); })} />
    </Card>
  );
}
function ShopForm({ query }: { query: URLSearchParams }) {
  const [f, setF] = useState({ name: '', email: '', phone: '', location: '', equipment: '', capacity: '' }); const [types, setTypes] = useState<string[]>([]); const [sent, setSent] = useState(false); const send = useSend(); const unsent = useUnsent('print_shop', '/for-print-shops', f);
  if (sent) return <Said ok>Application sent. Check your email for a confirmation. A person on our team reads every application and replies within one business day.</Said>;
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  const go = () => (types.length === 0 ? send.setMsg({ kind: 'bad', text: 'Please select at least one decoration type.' })
    : send.run(() => shop.lead({ kind: 'supplier', name: f.name, email: f.email, phone: f.phone, message: '', detail: { business_name: f.name, location: f.location, equipment: f.equipment, decoration_types: types, monthly_capacity: Number(f.capacity) || undefined, ref: query.get('ref')?.toLowerCase() } }), () => { unsent.sent(); setSent(true); }));
  return (
    <Card>
      <FormVoice fields={[{ id: 'name', label: 'Business name', kind: 'text' }, { id: 'email', label: 'Email', kind: 'email' }, { id: 'phone', label: 'Phone', kind: 'text' }, { id: 'location', label: 'Location', kind: 'text' }, { id: 'equipment', label: 'Equipment and setup', kind: 'long' }, { id: 'capacity', label: 'Pieces a month', kind: 'number' }]} values={f} onFill={set} />
      <Person name="Business name" f={f} set={set} left={unsent.left} />
      <Field label="Location" value={f.location} onChangeText={(location) => set({ location })} placeholder="City, Province" />
      <Toggles label="Decoration types" options={Object.entries(METHOD).filter(([k]) => ['screen_print', 'embroidery', 'dtf', 'dtg'].includes(k)).map(([value, label]) => ({ value, label }))} value={types} onToggle={(t) => setTypes((x) => (x.includes(t) ? x.filter((y) => y !== t) : [...x, t]))} />
      <Field label="Equipment and setup" value={f.equipment} onChangeText={(equipment) => set({ equipment })} multiline />
      <Field label="Pieces a month (optional)" value={f.capacity} onChangeText={(v) => set({ capacity: v.replace(/\D/g, '') })} keyboardType="number-pad" placeholder="5000" />
      {send.msg ? <Said ok={send.msg.kind === 'ok'}>{send.msg.text}</Said> : null}
      <Button title="Send my application" busy={send.busy} onPress={go} />
    </Card>
  );
}

/** The tool a page holds; `address` is the page it was opened from, for a form that reads its link. */
export function Tool({ name, with: w, address }: { name: string; with: With; address: string }) {
  switch (name) {
    case 'price': return <PriceTool w={w} />;
    case 'picker': return <PickerTool />;
    case 'artwork': return <ArtworkTool />;
    case 'live': return <LiveTool />;
    case 'brands': return <BrandsTool w={w} />;
    case 'partner-form': return <PartnerForm />;
    case 'shop-form': return <ShopForm query={new URLSearchParams(address.split('?')[1] ?? '')} />;
    default: return null;
  }
}
