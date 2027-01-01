import { useCallback, useEffect, useMemo, useLayoutEffect, useRef, useState, type ComponentRef } from 'react';
import { Image, ScrollView, Share, Text, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import Svg from 'react-native-svg';
import { useNavigation } from '@react-navigation/native';
import { noSwipeBack } from '@almash/kit/native-app/hold-page';
import { carrySizes, effectiveSize, initialBreakdown, inkOn, lineOf, METHOD_LABELS, noWords, printSizesFor, SPEEDS, STITCH_BY_SIZE, orderSides, sidesWithArt, STITCH_OPTIONS } from '../design';
import { chooseFile, choosePhoto, previewable, ratioOf, takePhoto, type Picked } from '../design/artwork';
import { Clip, DesignCanvas, PrintSheet, fits, type Layer } from '../design/Canvas';
import { Garment, GROUND, PLAIN } from '../design/Garment';
import { printBox, sideOf, usualPlace } from '../design/garments';
import { family, useDesignFonts } from '../design/fonts';
import type { PrintMethod, PrintSize, Priced, ProductCard, ProductFull, SpeedTier } from '../shop-api';
import { cad, cart, shop, useLoad } from '../shop-session';
import { useGo } from '../nav';
import { useFrame } from '../frame';
import { keepPlace } from '../frame-size';
import { Bar, Choices, Line, Loaded, Stepper, Swatch } from '../shop-ui';
import { Button, Card, Enter, Field, H1, H2, Note, P, Pressy, Row, Screen, Sheet, Skeleton, success, useTheme, Said } from '../ui';
import { font, radius, space, type } from '../theme';
import { sizesTotal } from '../cart';

// style-allow: ink colours a customer picks for text and clip art
const PALETTE = ['#000000', '#FFFFFF', '#CC0000', '#E8590C', '#F2B705', '#2F9E44', '#1C7ED6', '#1B2A6B', '#7048E8', '#D6336C', '#868E96', '#5C3D2E'];
type Fields = { color: string; sizes: Record<string, number>; method: PrintMethod; colorCount: number; stitchCount: number; threadColors: number; printSize: PrintSize; speed: SpeedTier };
let seq = 0;
const lid = () => `l${Date.now()}-${++seq}`;

function Palette({ value, onPick, label }: { value: string; onPick: (hex: string) => void; label: string }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: space.xs }}>
      <Text style={{ fontSize: type.small, fontFamily: font.bodyBold, color: c.text2 }}>{label}: {value.toUpperCase()}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{PALETTE.map((h) => <Swatch key={h} hex={h} label={`${label} ${h}`} on={h.toLowerCase() === value.toLowerCase()} onPress={() => onPick(h)} />)}</View>
    </View>
  );
}

// The site's /product/[id] designer on the phone: colour, sizes and quantities, print method, size and speed with
// the live price from the same pricing code as the site (POST /shop/price), artwork from the camera, photos or files, text
// and clipart on each side of a proof preview (only the sides that carry artwork are printed and priced), then Add to cart. Same words and order as the site's editor.
export function Product({ id, q_color, q_qty, q_method }: { id: string; q_color?: string; q_qty?: string; q_method?: string }) {
  const fontsReady = useDesignFonts();
  const { data: full, err, busy, reload } = useLoad(() => shop.product(id), [id]);
  return (
    <Loaded busy={busy} err={err} hasData={!!full} retry={reload} skeleton={6}>
      {full ? <Designer full={full} fontsReady={fontsReady} link={{ color: q_color, method: q_method, quantity: Number(q_qty) }} /> : null}
    </Loaded>
  );
}

/** Another product with this side's artwork on it, in the same colour where it comes in that. */
function Upsold({ p, color, art }: { p: ProductCard; color: string; art?: string }) {
  const place = usualPlace(p.product_type), b = printBox(p.product_type, place) ?? printBox(p.product_type, 'front'), pct = (n: number) => `${n / 5}%` as const;
  return (
    <View style={{ width: '100%', aspectRatio: 1, backgroundColor: GROUND }}>
      <Garment type={p.product_type} hex={(p.colors.find((x) => x.color === color) ?? p.colors[0])?.hex ?? PLAIN} side={sideOf(p.product_type, place)} />
      {art && b ? <Image source={{ uri: art }} accessibilityLabel={`Your design on ${p.name}`} style={{ position: 'absolute', left: pct(b.x), top: pct(b.y), width: pct(b.w), height: pct(b.h) }} resizeMode="contain" /> : null}
    </View>
  );
}

function Designer({ full, fontsReady, link }: { full: ProductFull; fontsReady: boolean; /** the choices the address carries */ link: { color?: string; method?: string; quantity: number } }) {
  const { c } = useTheme(); const go = useGo();
  const { product } = full; const { pair, height } = useFrame();
  const areas = useMemo(() => orderSides(full.print_areas), [full.print_areas]);
  const first = product.variants.find((v) => v.color === link.color) ?? product.variants[0];
  const opens = (product.methods.find((m) => m === link.method) ?? product.usual_method ?? product.methods[0]) as PrintMethod;
  const [f, setF] = useState<Fields>({ color: first?.color ?? '', sizes: initialBreakdown(first, link.quantity), method: opens, colorCount: 1, stitchCount: 8000, threadColors: 2, printSize: opens === 'embroidery' ? 'medium' : 'large', speed: 'economy' }); // stitching opens at the 8,000 stitches our prices are for
  const set = (p: Partial<Fields>) => setF((x) => ({ ...x, ...p }));
  const [side, setSide] = useState(areas[0]?.location ?? 'front');
  const variant = product.variants.find((v) => v.color === f.color);
  const area = areas.find((a) => a.location === side);
  const [layers, setLayers] = useState<Layer[]>([]); const [sel, setSel] = useState<string | null>(null);
  const [files, setFiles] = useState<Record<string, { name: string; /** once it is with us */ url: string | null; layer: string; file: Picked }>>({});   // the uploaded artwork of each side
  const design = files[side] ?? null;
  const [msg, setMsg] = useState<{ kind: 'ok' | 'bad' | 'warn'; text: string } | null>(null);
  const [text, setText] = useState<{ font: string; color: string | null }>({ font: 'Impact', color: null }); const [clipPick, setClipColor] = useState<string | null>(null); const [fonts, setFonts] = useState(false);
  const textColor = text.color ?? inkOn(variant?.hex), clipColor = clipPick ?? inkOn(variant?.hex);
  const [fileMsg, setFileMsg] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false); const [adding, setAdding] = useState(false); const [added, setAdded] = useState(false);
  const sheets = useRef<Record<string, ComponentRef<typeof View> | null>>({});   // the hidden drawing of each printed side, for its picture
  const qty = sizesTotal(f.sizes);
  const art = [...layers, ...Object.keys(files).map((x) => ({ side: x }))];
  const printed = sidesWithArt(areas, art);
  const hasContent = printed.length > 0;
  const locations = hasContent ? printed : [side];   // before there is artwork, the price is for the side in view
  const notHere = areas.filter((a) => printed.includes(a.location) && !a.available_methods.includes(f.method)).map((a) => a.label);
  const sideName = (l: string) => areas.find((a) => a.location === l)?.label ?? l;
  const viewOf = (l: string) => sideOf(product.product_type, l), hex = variant?.hex ?? PLAIN;   // the chest and the sleeves are on the front
  const view = layers.filter((l) => viewOf(l.side) === viewOf(side));
  const views = [...new Set(printed.map(viewOf))];
  const drawn = printed.filter((p) => layers.some((l) => l.side === p && l.kind !== 'image' && !noWords(l)));   // places with words or clip art
  const select = (l: string | null) => { setSel(l); setLayers((ls) => ls.filter((x) => x.id === l || !noWords(x))); const on = layers.find((x) => x.id === l); if (on) setSide(on.side); };

  const sizeArea = areas.filter((a) => locations.includes(a.location)).sort((a, b) => b.max_width_inches - a.max_width_inches)[0];   // one print size a line: the widest printed side sets what is allowed
  const sizeFor = effectiveSize(f.printSize, sizeArea);
  const spec = useMemo(() => lineOf({ productId: product.id, color: f.color, sizeBreakdown: f.sizes, printMethod: f.method, locations, colorCount: f.colorCount, stitchCount: f.stitchCount, threadColors: f.threadColors, printSize: sizeFor, speedTier: f.speed }), [product.id, f, sizeFor, locations.join()]);   // eslint-disable-line react-hooks/exhaustive-deps
  const key = JSON.stringify(spec);
  const { data: price, err: priceErr, busy: pricing } = useLoad<Priced>(() => new Promise<void>((res) => setTimeout(res, 250)).then(() => shop.price(spec)), [key]);
  const { data: upsell } = useLoad(() => (design ? shop.upsell(product.id) : Promise.resolve({ ok: true as const, data: { rows: [] as ProductCard[] } })), [design?.url, product.id]);


  const ink = inkOn(variant?.hex);
  const nav = useNavigation(); useEffect(() => noSwipeBack(nav), [nav]);   // artwork moved sideways must not close the page
  useEffect(() => setLayers((ls) => (ls.some((l) => l.auto && l.color !== ink) ? ls.map((l) => (l.auto ? { ...l, color: ink } : l)) : ls)), [ink]);   // black on white turns white on black
  const change = useCallback((lid_: string, patch: Partial<Layer>) => setLayers((ls) => ls.map((l) => (l.id === lid_ ? { ...l, ...patch } : l))), []);
  const add = (l: Omit<Layer, 'id' | 'side' | 'x' | 'y' | 'scale' | 'rot'>) => { const n: Layer = { id: lid(), side, ...fits(product.product_type, side, l), ...l }; setLayers((ls) => [...ls, n]); setSel(n.id); return n.id; };

  // the artwork stands on the garment at once and goes to us in the background; the cart waits for it, not the person
  const going = useRef(new Map<string, Promise<string>>());
  function send(p: Picked, at: string, layer: string): Promise<string> {
    const g = going.current.get(p.uri) ?? shop.upload(p, 'design').then((r) => {
      if (r.ok) { setFiles((x) => (x[at]?.layer === layer ? { ...x, [at]: { ...x[at], url: r.data.url } } : x)); return r.data.url; }
      going.current.delete(p.uri);
      if (r.code === 'offline' || r.code === 'rate') { setFileMsg('The connection was lost. Your design is sent when you add it to the cart.'); throw new Error('Your design could not be saved. Check your connection and try again.'); }
      setLayers((ls) => ls.filter((l) => l.id !== layer)); setFiles(({ [at]: was, ...rest }) => (was && was.layer !== layer ? { ...rest, [at]: was } : rest)); setFileMsg(r.error);
      throw new Error(r.error);
    });
    going.current.set(p.uri, g);
    return g;
  }
  async function upload(p: Picked | null) {
    if (!p) return;
    setFileMsg(null);
    if (design?.layer) setLayers((ls) => ls.filter((l) => l.id !== design.layer));
    // a file a phone cannot draw (AI, EPS, PDF, PSD) stands on the garment as a card with its name; the file itself is kept as it was sent
    const layer = previewable(p.type) || /\.(png|jpe?g)$/i.test(p.name) ? add({ kind: 'image', uri: p.uri, ratio: await ratioOf(p.uri) }) : add({ kind: 'image', text: p.name });
    setFiles((x) => ({ ...x, [side]: { name: p.name, url: null, layer, file: p } }));
    success();
    send(p, side, layer).catch(() => {});
  }
  function removeDesign() { if (design?.layer) setLayers((ls) => ls.filter((l) => l.id !== design.layer)); setFiles(({ [side]: _gone, ...rest }) => rest); setSel(null); }

  async function toCart() {
    if (!hasContent) { setMsg({ kind: 'bad', text: 'Please upload a design, add text, or add clipart first.' }); return; }
    if (qty < 1) { setMsg({ kind: 'bad', text: 'Enter a quantity for every item.' }); return; }
    if (!price) { setMsg({ kind: 'bad', text: 'One moment: the price is loading.' }); return; }
    setAdding(true); setMsg(null);
    // one picture of each printed side, the art on the garment, kept on the server; the cart keeps only the addresses
    // and, for a place with words or clip art, the artwork alone at printing size
    const arts: Record<string, string> = {};
    try { for (const l of printed) { const a = files[l]; if (a) arts[l] = a.url ?? await send(a.file, l, a.layer); } }
    catch (e) { setAdding(false); setMsg({ kind: 'bad', text: (e as Error).message }); return; }
    setFileMsg(null);
    const renders: Record<string, string> = {}, prints: Record<string, string> = {};
    try {
      setSel(null); setExporting(true);
      await new Promise((r) => setTimeout(r, 300));   // every printed side draws once, out of view, for its picture
      for (const v of views) {
        const uri = await captureRef(sheets.current[v]!, { format: 'png', quality: 1, result: 'tmpfile' });
        const up = await shop.upload({ uri, name: 'render.png', type: 'image/png' }, 'render');
        if (up.ok) renders[v] = up.data.url;
      }
      // kept when it can be made: without it the printer still has the picture on the garment, and asks for the words
      for (const p of drawn) {
        const up = await shop.upload({ uri: await captureRef(sheets.current[`print ${p}`]!, { format: 'png', quality: 1, result: 'tmpfile' }), name: 'print.png', type: 'image/png' }, 'design');
        if (up.ok) prints[p] = up.data.url;
      }
    } catch { /* told below */ }
    setExporting(false);
    // the pictures are what the printer works from: without them the text and the placement would be lost
    if (views.some((v) => !renders[v])) { setAdding(false); setMsg({ kind: 'bad', text: 'Your design could not be saved. Check your connection and try again.' }); return; }
    const sides = printed.map((location) => ({ location, files: [arts[location], prints[location]].filter((u) => !!u) as string[], render: renders[viewOf(location)]! }));
    cart.add({ ...spec, sides, hex, designFileUrl: sides.find((x) => x.files.length)?.files[0] ?? null, canvasRenderUrl: sides[0]!.render, productName: product.name, productType: product.product_type, image: variant?.images[0] ?? product.image,
      unit_cents: price.unit_cents, setup_cents: price.setup_cents, size_extra_cents: price.size_extra_cents, line_total_cents: price.line_total_cents });
    setAdding(false); setAdded(true); success();
    setMsg({ kind: 'ok', text: `${product.name} added to cart!` });
  }

  // two columns with their own scroll where there is room, one after the other on a phone; a fold or a turn keeps the place
  const one = useRef<ComponentRef<typeof ScrollView>>(null), two = useRef<ComponentRef<typeof ScrollView>>(null);
  const at = useRef<{ pair: boolean; part: 0 | 1; y: number }>({ pair, part: 0, y: 0 }); const firstH = useRef(0);
  useLayoutEffect(() => {
    if (at.current.pair === pair) return;
    const was = at.current; at.current = { ...was, pair };
    const t = setTimeout(() => { const to = keepPlace(was, firstH.current); at.current = { pair, ...to }; (to.part ? two : one).current?.scrollTo({ y: to.y, animated: false }); }, 60);   // after the new columns are measured
    return () => clearTimeout(t);
  }, [pair]);

  const selected = layers.find((l) => l.id === sel) ?? null;
  const [minD, maxD] = price?.delivery_days ?? [0, 0];
  const top = (
    <>
      <H1>Custom {product.name}</H1>
      <P quiet>{product.description}</P>
      <Choices label="Side" options={areas.map((a) => ({ value: a.location, label: printed.includes(a.location) ? `${a.label} \u2713` : a.label }))} value={side} onChange={(l) => { setSide(l); setSel(null); }} />
      {/* never taller than the window, so the whole garment is in view on a phone on its side */}
      <View style={{ width: '100%', maxWidth: Math.max(280, height - 200), alignSelf: 'center' }}><DesignCanvas type={product.product_type} hex={hex} area={area} areas={areas} layers={view} selected={sel} exporting={false} onSelect={select} onChange={change} /></View>
      {view.some((l) => l.over && !noWords(l))   // in place of the help, so the page does not jump under the fingers
        ? <Text accessibilityLiveRegion="polite" style={{ fontFamily: font.bodyBold, fontSize: type.body, lineHeight: 23, color: c.bad }}>Larger than the box: a part will not be printed.</Text>
        : <P quiet>{hasContent ? `Printed on: ${printed.map(sideName).join(', ')}. ` : ''}Drag to move. Pinch with two fingers to resize.</P>}
    </>
  );
  const tools = (
    <>
        <Card>
          <H2>Your design: {sideName(side)}</H2>
          {design ? (
            <>
              <Row title={design.name} detail={design.url ? 'Uploaded' : 'Uploading. You can carry on.'} />
              <Button kind="quiet" title="Remove design" onPress={removeDesign} />
            </>
          ) : (
            <>
              <P quiet>AI, EPS, PDF, PNG, SVG, JPG or PSD, 50 MB at most</P>
              <Button title="Take a photo" onPress={async () => upload(await takePhoto())} />
              <Button kind="quiet" title="Choose a photo" onPress={async () => upload(await choosePhoto())} />
              <Button kind="quiet" title="Choose a file" onPress={async () => upload(await chooseFile())} />
            </>
          )}
          {fileMsg ? <Note kind="bad">{fileMsg}</Note> : null}
        </Card>

        <Card>
          <H2>Text</H2>
          <Button kind="quiet" title={`Font: ${text.font}`} onPress={() => setFonts(true)} />
          <Palette label="Text colour" value={textColor} onPick={(h) => { setText((t) => ({ ...t, color: h })); if (selected?.kind === 'text') change(selected.id, { color: h, auto: false }); }} />
          <Button title="Add text" onPress={() => { add({ kind: 'text', text: 'Your Text Here', font: text.font, color: textColor, auto: !text.color }); }} />
          {!fontsReady ? <P quiet>Loading fonts.</P> : null}
        </Card>

        <Card>
          <H2>Clipart</H2>
          <Palette label="Clipart colour" value={clipColor} onPick={(h) => { setClipColor(h); if (selected?.kind === 'clip') change(selected.id, { color: h, auto: false }); }} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {full.clipart.map((cl) => (
              <Pressy key={cl.id} label={`Add ${cl.label}`} onPress={() => { add({ kind: 'clip', path: cl.path, line: cl.line, color: clipColor, auto: !clipPick }); }}>
                <View style={{ width: 52, height: 52, alignItems: 'center', justifyContent: 'center' }}><Svg width={28} height={28} viewBox="-1 -1 26 26"><Clip path={cl.path} line={cl.line} color={c.text} /></Svg></View>
              </Pressy>
            ))}
          </View>
        </Card>

        {selected ? (
          <Card>
            <H2>{selected.kind === 'text' ? 'Selected text' : selected.kind === 'image' ? 'Selected artwork' : 'Selected clipart'}</H2>
            {selected.kind === 'text' ? <Field label="Text" value={selected.text} onChangeText={(t) => change(selected.id, { text: t })} maxLength={80} /> : null}
            {selected.kind === 'text' ? <Button kind="quiet" title={`Font: ${selected.font}`} onPress={() => setFonts(true)} /> : null}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
              <View style={{ minWidth: 110 }}><Button kind="quiet" title="Smaller" onPress={() => change(selected.id, { scale: Math.max(0.1, selected.scale * 0.85) })} /></View>
              <View style={{ minWidth: 110 }}><Button kind="quiet" title="Larger" onPress={() => change(selected.id, { scale: Math.min(8, selected.scale * 1.15) })} /></View>
              <View style={{ minWidth: 110 }}><Button kind="quiet" title="Rotate left" onPress={() => change(selected.id, { rot: selected.rot - 15 })} /></View>
              <View style={{ minWidth: 110 }}><Button kind="quiet" title="Rotate right" onPress={() => change(selected.id, { rot: selected.rot + 15 })} /></View>
              <View style={{ minWidth: 110 }}><Button kind="quiet" title="Bring to front" onPress={() => setLayers((ls) => [...ls.filter((l) => l.id !== selected.id), selected])} /></View>
              <View style={{ minWidth: 110 }}><Button kind="quiet" title="Delete" onPress={() => { if (design?.layer === selected.id) removeDesign(); setLayers((ls) => ls.filter((l) => l.id !== selected.id)); setSel(null); }} /></View>
            </View>
          </Card>
        ) : null}
    </>
  );
  const choices = (
    <>
        <P quiet>{product.brand.toUpperCase()}</P>
        <H2>Design your {product.name}</H2>

        <View style={{ gap: space.xs }}>
          <Text style={{ fontSize: type.small, fontFamily: font.bodyBold, color: c.text2 }}>Colour: <Text style={{ color: c.text }}>{f.color}</Text></Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {product.variants.map((v) => <Swatch key={v.color} hex={v.hex} label={v.color} on={f.color === v.color} onPress={() => set({ color: v.color, sizes: carrySizes(f.sizes, v) })} />)}
          </View>
        </View>

        {variant && variant.sizes.length > 0 ? (
          <View style={{ gap: space.s }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={{ fontSize: type.small, fontFamily: font.bodyBold, color: c.text2 }}>Sizes & Quantities</Text><Text style={{ fontSize: type.small, fontFamily: font.bodyBold, color: c.text }}>Total: {qty} pcs</Text></View>
            {variant.sizes.map((s) => <Stepper key={s} label={s} value={f.sizes[s] ?? 0} onChange={(n) => set({ sizes: { ...f.sizes, [s]: n } })} />)}
            {full.big_size_extra_cents ? <P quiet>2XL and larger: {cad(full.big_size_extra_cents)} more a piece.</P> : null}
          </View>
        ) : null}

        <Choices label="Print Method" options={product.methods.map((m) => ({ value: m as PrintMethod, label: METHOD_LABELS[m as PrintMethod].label, hint: METHOD_LABELS[m as PrintMethod].desc }))} value={f.method} onChange={(m) => set({ method: m, printSize: m === 'embroidery' ? 'medium' : 'large', stitchCount: 8000 })} />
        {f.method === 'screen_print' ? (<><Choices label={`Ink colours: ${f.colorCount}`} options={[1, 2, 3, 4, 5, 6].map((n) => ({ value: n, label: String(n) }))} value={f.colorCount} onChange={(n) => set({ colorCount: n })} /><P quiet>More colours = higher price. The setup fee is per color and location, and is in the price below.</P></>) : null}
        {f.method === 'embroidery' ? (
          <>
            <Choices label={`Stitch Count: ${f.stitchCount.toLocaleString('en-CA')} stitches`} options={STITCH_OPTIONS.map((s) => ({ value: s, label: `${s / 1000}k` }))} value={f.stitchCount} onChange={(n) => set({ stitchCount: n })} />
            <P quiet>The digitizing fee depends on the stitches, and is in the price below.</P>
            <Choices label={`Thread colours: ${f.threadColors}`} options={[1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({ value: n, label: String(n) }))} value={f.threadColors} onChange={(n) => set({ threadColors: n })} />
            <P quiet>Number of thread colours in your design</P>
          </>
        ) : null}
        <Choices label="Print Size" options={printSizesFor(sizeArea).map((s) => ({ value: s.value, label: s.label, hint: s.desc }))} value={sizeFor} onChange={(s) => set({ printSize: s, stitchCount: STITCH_BY_SIZE[s] ?? f.stitchCount })} />

        {price?.nudge ? <Card><P>Add {price.nudge.more} more to reach {price.nudge.next_qty} units and save {cad(price.nudge.saves_per_piece_cents)}/pc.{price.nudge.less_in_total_cents ? ` ${price.nudge.next_qty} cost ${cad(price.nudge.less_in_total_cents)} less in total than ${price.quantity}.` : ''}</P></Card> : null}

        <Choices label="Production Speed" options={SPEEDS.map((s) => ({ value: s.value, label: s.label, hint: s.modifier }))} value={f.speed} onChange={(s) => set({ speed: s })} />

        <Card>
          {price ? (
            <>
              <Line label={`Garment (${price.quantity} x ${cad(price.garment_unit_cents)})`} value={cad(price.garment_unit_cents * price.quantity)} />
              <Line label={`Decoration (${price.quantity} x ${cad(price.decoration_unit_cents)})${price.speed_multiplier > 1 ? `, incl. +${Math.round((price.speed_multiplier - 1) * 100)}% rush` : price.speed_multiplier < 1 ? `, incl. -${Math.round((1 - price.speed_multiplier) * 100)}% economy` : ''}`} value={cad(price.decoration_unit_cents * price.quantity)} />
              {price.setup_cents > (price.size_extra_cents ?? 0) ? <Line label="Setup fees" value={cad(price.setup_cents - (price.size_extra_cents ?? 0))} /> : null}
              {price.size_extra_cents ? <Line label="2XL and larger" value={cad(price.size_extra_cents)} /> : null}
              <Line strong label="Subtotal" value={cad(price.line_total_cents)} />
              <P quiet>{cad(price.unit_cents)}/pc (incl. decoration). Est. delivery: {minD} to {maxD} business days</P>
              <P quiet>{price.shipping.free ? 'Free shipping unlocked!' : `${cad(price.shipping.until_free_cents)} more for free shipping`} ({cad(price.shipping.threshold_cents)} threshold)</P>
              <Bar still pct={price.shipping.progress_pct} />
            </>
          ) : pricing ? <Skeleton rows={4} /> : <Note kind="bad">{priceErr?.text ?? 'The price could not load.'}</Note>}
        </Card>

        {notHere.length ? <Note kind="warn">{METHOD_LABELS[f.method].label} does not go on: {notHere.join(', ')}. Choose another print method, or take the artwork off that side.</Note> : null}
        {msg?.kind === 'ok' ? <Said ok>{msg.text}</Said> : msg ? <Note kind={msg.kind}>{msg.text}</Note> : null}
        {added ? <><Button title="View cart" onPress={() => go('/cart')} /><Button kind="quiet" title="Keep shopping" onPress={() => go('/catalog')} /></> : null}
        <Button kind={added ? 'quiet' : 'accent'} title={adding ? 'Adding...' : `Add to Cart (${price ? cad(price.line_total_cents) : '...'})`} onPress={toCart} busy={adding} disabled={!hasContent || pricing || qty < 1 || notHere.length > 0} />
        {!hasContent ? <P quiet>Upload a design, add text, or choose clipart above</P> : null}
        <Button kind="quiet" title="Ask about this product" onPress={() => go(`/chat?from=${encodeURIComponent(`/product/${product.slug}`)}`)} />
        <Button kind="quiet" title="Share this product" onPress={() => Share.share({ message: `Custom ${product.name}: ${full.share_url}`, url: full.share_url })} />

        {design && upsell && upsell.rows.length > 0 ? (
          <View style={{ gap: space.m }}>
            <P quiet>Your logo also looks great on</P>
            <H2>More Products</H2>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
              {upsell.rows.map((p, i) => (
                <View key={p.id} style={{ width: '48%' }}>
                  <Enter index={i}>
                    <Pressy onPress={() => go(`/product/${p.slug}`)} label={`${p.name}, from ${cad(p.base_price_cents)}`}>
                      <View style={{ backgroundColor: c.card, borderColor: c.line, borderWidth: 1, borderRadius: radius.outer, padding: space.m, gap: space.xs, alignItems: 'center' }}>
                        <Upsold p={p} color={f.color} art={layers.find((l) => l.id === design.layer)?.uri} />
                        <Text style={{ color: c.text, fontFamily: font.bodyBold, fontSize: type.small, textAlign: 'center' }}>{p.name}</Text>
                        <Text style={{ color: c.text2, fontFamily: font.body, fontSize: type.small }}>from {cad(p.base_price_cents)}</Text>
                      </View>
                    </Pressy>
                  </Enter>
                </View>
              ))}
            </View>
          </View>
        ) : null}
    </>
  );
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flex: 1, flexDirection: 'row' }}>
        <View style={{ flex: 1 }}><Screen list={one} onY={(y) => { at.current = { pair, part: 0, y }; }}><View onLayout={(e) => { if (!pair) firstH.current = e.nativeEvent.layout.height + space.m; }} style={{ gap: space.m }}>{top}{tools}</View>{pair ? null : choices}</Screen></View>
        {pair ? <View style={{ flex: 1 }}><Screen aside list={two} onY={(y) => { at.current = { pair, part: 1, y }; }}>{choices}</Screen></View> : null}
      </View>
      {exporting ? (
        <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ position: 'absolute', left: -10000, top: 0, width: 400 /* style-allow: the off-screen sheet the proof picture is taken from */ }}>
          {areas.filter((a) => drawn.includes(a.location)).map((a) => <PrintSheet key={a.location} ref={(n) => { sheets.current[`print ${a.location}`] = n; }} type={product.product_type} area={a} layers={layers.filter((l) => l.side === a.location)} />)}
          {views.map((v) => <DesignCanvas key={v} ref={(n) => { sheets.current[v] = n; }} type={product.product_type} hex={hex} area={areas.find((a) => viewOf(a.location) === v)} areas={areas} layers={layers.filter((l) => viewOf(l.side) === v)} selected={null} exporting onSelect={() => {}} onChange={() => {}} />)}
        </View>
      ) : null}
      <Sheet open={fonts} onClose={() => setFonts(false)} title="Choose a font">
        <View style={{ maxHeight: 360 }}>
          <ScrollView keyboardShouldPersistTaps="handled">
            {full.fonts.map((fn) => (
              <Pressy key={fn} label={fn} onPress={() => { setText((t) => ({ ...t, font: fn })); if (selected?.kind === 'text') change(selected.id, { font: fn }); setFonts(false); }}>
                <Text style={{ fontFamily: family(fn), fontSize: 20, color: c.text, paddingVertical: space.s }}>{fn}{(selected?.kind === 'text' ? selected.font : text.font) === fn ? '  (chosen)' : ''}</Text>
              </Pressy>
            ))}
          </ScrollView>
        </View>
      </Sheet>
    </View>
  );
}
