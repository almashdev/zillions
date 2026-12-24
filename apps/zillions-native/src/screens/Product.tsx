import { useCallback, useEffect, useMemo, useLayoutEffect, useRef, useState, type ComponentRef } from 'react';
import { Image, ScrollView, Share, Text, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import Svg, { Path } from 'react-native-svg';
import { carrySizes, effectiveSize, initialBreakdown, inkOn, lineOf, METHOD_LABELS, printSizesFor, SPEEDS, STITCH_BY_SIZE, orderSides, sidesWithArt, STITCH_OPTIONS, viewOf } from '../design';
import { chooseFile, choosePhoto, previewable, ratioOf, takePhoto, type Picked } from '../design/artwork';
import { DesignCanvas, type Layer } from '../design/Canvas';
import { family, useDesignFonts } from '../design/fonts';
import type { PrintMethod, PrintSize, Priced, ProductCard, ProductFull, SpeedTier } from '../shop-api';
import { cad, cart, shop, siteFile, useLoad } from '../shop-session';
import { useGo } from '../nav';
import { useFrame } from '../frame';
import { keepPlace } from '../frame-size';
import { Bar, Choices, Line, Loaded, Stepper, Swatch } from '../shop-ui';
import { Button, Card, Enter, Field, H1, H2, Note, P, Pressy, Row, Screen, Sheet, Skeleton, success, useTheme } from '../ui';
import { font, radius, space, type } from '../theme';
import { sizesTotal } from '../cart';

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
export function Product({ id }: { id: string }) {
  const fontsReady = useDesignFonts();
  const { data: full, err, busy, reload } = useLoad(() => shop.product(id), [id]);
  return (
    <Loaded busy={busy} err={err} hasData={!!full} retry={reload} skeleton={6}>
      {full ? <Designer full={full} fontsReady={fontsReady} /> : null}
    </Loaded>
  );
}

function Designer({ full, fontsReady }: { full: ProductFull; fontsReady: boolean }) {
  const { c } = useTheme(); const go = useGo();
  const { product } = full; const { pair, height } = useFrame();
  const areas = useMemo(() => orderSides(full.print_areas), [full.print_areas]);
  const first = product.variants[0];
  const [f, setF] = useState<Fields>({ color: first?.color ?? '', sizes: initialBreakdown(first), method: product.methods[0] as PrintMethod ?? 'screen_print', colorCount: 1, stitchCount: 8000, threadColors: 2, printSize: 'large', speed: 'economy' });
  const set = (p: Partial<Fields>) => setF((x) => ({ ...x, ...p }));
  const [side, setSide] = useState(areas[0]?.location ?? 'front');
  const variant = product.variants.find((v) => v.color === f.color);
  const area = areas.find((a) => a.location === side);
  const [layers, setLayers] = useState<Layer[]>([]); const [sel, setSel] = useState<string | null>(null);
  const [files, setFiles] = useState<Record<string, { name: string; url: string; layer: string | null }>>({});   // the uploaded artwork of each side
  const design = files[side] ?? null;
  const [uploading, setUploading] = useState(false); const [msg, setMsg] = useState<{ kind: 'ok' | 'bad' | 'warn'; text: string } | null>(null);
  const [text, setText] = useState<{ font: string; color: string | null }>({ font: 'Impact', color: null }); const [clipPick, setClipColor] = useState<string | null>(null); const [fonts, setFonts] = useState(false);
  const textColor = text.color ?? inkOn(variant?.hex), clipColor = clipPick ?? inkOn(variant?.hex);
  const [fileMsg, setFileMsg] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false); const [adding, setAdding] = useState(false); const [added, setAdded] = useState(false);
  const sheet = useRef<ComponentRef<typeof View>>(null);
  const qty = sizesTotal(f.sizes);
  const art = [...layers, ...Object.keys(files).map((x) => ({ side: x }))];
  const printed = sidesWithArt(areas, art);
  const hasContent = printed.length > 0;
  const locations = hasContent ? printed : [side];   // before there is artwork, the price is for the side in view
  const notHere = areas.filter((a) => printed.includes(a.location) && !a.available_methods.includes(f.method)).map((a) => a.label);
  const sideName = (l: string) => areas.find((a) => a.location === l)?.label ?? l;
  const view = layers.filter((l) => viewOf(l.side) === viewOf(side));
  const views = [...new Set(printed.map(viewOf))];
  const select = (l: string | null) => { setSel(l); const on = layers.find((x) => x.id === l); if (on) setSide(on.side); };

  const spec = useMemo(() => lineOf({ productId: product.id, color: f.color, sizeBreakdown: f.sizes, printMethod: f.method, locations, colorCount: f.colorCount, stitchCount: f.stitchCount, threadColors: f.threadColors, printSize: f.printSize, speedTier: f.speed }), [product.id, f, locations.join()]);   // eslint-disable-line react-hooks/exhaustive-deps
  const key = JSON.stringify(spec);
  const { data: price, err: priceErr, busy: pricing } = useLoad<Priced>(() => new Promise<void>((res) => setTimeout(res, 250)).then(() => shop.price(spec)), [key]);
  const { data: upsell } = useLoad(() => (design ? shop.upsell(product.id) : Promise.resolve({ ok: true as const, data: { rows: [] as ProductCard[] } })), [design?.url, product.id]);

  useEffect(() => { if (f.method === 'embroidery') { const s = STITCH_BY_SIZE[f.printSize]; if (s !== undefined) setF((x) => ({ ...x, stitchCount: s })); } }, [f.printSize, f.method]);
  const sizeArea = areas.filter((a) => locations.includes(a.location)).sort((a, b) => b.max_width_inches - a.max_width_inches)[0];   // one print size a line: the widest printed side sets what is allowed
  const sizeFor = effectiveSize(f.printSize, sizeArea);
  useEffect(() => { if (sizeFor !== f.printSize) setF((x) => ({ ...x, printSize: sizeFor })); }, [sizeFor, f.printSize]);

  const change = useCallback((lid_: string, patch: Partial<Layer>) => setLayers((ls) => ls.map((l) => (l.id === lid_ ? { ...l, ...patch } : l))), []);
  const box = area ? { x: (area.canvas_x_pct + area.canvas_width_pct / 2) / 100, y: (area.canvas_y_pct + area.canvas_height_pct / 2) / 100 } : { x: 0.5, y: 0.5 };
  const add = (l: Omit<Layer, 'id' | 'side' | 'x' | 'y' | 'scale' | 'rot'>) => { const n: Layer = { id: lid(), side, x: box.x, y: box.y, scale: 1, rot: 0, ...l }; setLayers((ls) => [...ls, n]); setSel(n.id); return n.id; };

  async function upload(p: Picked | null) {
    if (!p) return;
    setUploading(true); setFileMsg(null);
    const r = await shop.upload(p, 'design');
    setUploading(false);
    if (!r.ok) { setFileMsg(r.error); return; }
    if (design?.layer) setLayers((ls) => ls.filter((l) => l.id !== design.layer));
    const layer = previewable(p.type) || r.data.previewable ? add({ kind: 'image', uri: p.uri, ratio: await ratioOf(p.uri) }) : null;
    setFiles((x) => ({ ...x, [side]: { name: p.name, url: r.data.url, layer } }));
    success();
  }
  function removeDesign() { if (design?.layer) setLayers((ls) => ls.filter((l) => l.id !== design.layer)); setFiles(({ [side]: _gone, ...rest }) => rest); setSel(null); }

  async function toCart() {
    if (!hasContent) { setMsg({ kind: 'bad', text: 'Please upload a design, add text, or add clipart first.' }); return; }
    if (qty < 1) { setMsg({ kind: 'bad', text: 'Enter a quantity for every item.' }); return; }
    if (!price) { setMsg({ kind: 'bad', text: 'One moment: the price is loading.' }); return; }
    setAdding(true); setMsg(null);
    // the render is the picture of the design on the product, kept on the server; the cart keeps only its address
    let render: string | null = null;
    try {
      setSel(null); setExporting(true);
      await new Promise((r) => setTimeout(r, 300));   // every printed side draws once, side by side, for the picture
      const uri = await captureRef(sheet, { format: 'png', quality: 1, result: 'tmpfile' });
      const up = await shop.upload({ uri, name: 'render.png', type: 'image/png' }, 'render');
      if (up.ok) render = up.data.url;
    } catch { render = null; }
    setExporting(false);
    // the picture is what the printer works from: without it the text and the placement would be lost
    if (!render) { setAdding(false); setMsg({ kind: 'bad', text: 'Your design could not be saved. Check your connection and try again.' }); return; }
    cart.add({ ...spec, designFileUrl: printed.map((l) => files[l]?.url).find(Boolean) ?? null, canvasRenderUrl: render, productName: product.name, productType: product.product_type, image: variant?.images[0] ?? product.image,
      unit_cents: price.unit_cents, setup_cents: price.setup_cents, line_total_cents: price.line_total_cents });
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
  const picture = siteFile(variant?.images[0]);
  const top = (
    <>
      <H1>Custom {product.name}</H1>
      <P quiet>{product.description}</P>
      <Choices label="Side" options={areas.map((a) => ({ value: a.location, label: printed.includes(a.location) ? `${a.label} \u2713` : a.label }))} value={side} onChange={(l) => { setSide(l); setSel(null); }} />
      {/* never taller than the window, so the whole garment is in view on a phone on its side */}
      <View style={{ width: '100%', maxWidth: Math.max(280, height - 200), alignSelf: 'center' }}><DesignCanvas image={picture} tint={variant?.hex} area={area} areas={areas} layers={view} selected={sel} exporting={false} onSelect={select} onChange={change} /></View>
      <P quiet>{hasContent ? `Printed on: ${printed.map(sideName).join(', ')}. ` : ''}Drag to move. Pinch with two fingers to resize.</P>
    </>
  );
  const tools = (
    <>
        <Card>
          <H2>Your design: {sideName(side)}</H2>
          {design ? (
            <>
              <Row title={design.name} detail="Uploaded" />
              <Button kind="quiet" title="Remove design" onPress={removeDesign} />
            </>
          ) : (
            <>
              <P quiet>.ai .eps .pdf .png .svg .jpg .jpeg .psd, max 50MB</P>
              <Button title="Take a photo" onPress={async () => upload(await takePhoto())} busy={uploading} />
              <Button kind="quiet" title="Choose a photo" onPress={async () => upload(await choosePhoto())} disabled={uploading} />
              <Button kind="quiet" title="Choose a file" onPress={async () => upload(await chooseFile())} disabled={uploading} />
              {fileMsg ? <Note kind="bad">{fileMsg}</Note> : null}
            </>
          )}
        </Card>

        <Card>
          <H2>Text</H2>
          <Button kind="quiet" title={`Font: ${text.font}`} onPress={() => setFonts(true)} />
          <Palette label="Text color" value={textColor} onPick={(h) => { setText((t) => ({ ...t, color: h })); if (selected?.kind === 'text') change(selected.id, { color: h }); }} />
          <Button title="Add text" onPress={() => { add({ kind: 'text', text: 'Your Text Here', font: text.font, color: textColor }); }} />
          {!fontsReady ? <P quiet>Loading fonts.</P> : null}
        </Card>

        <Card>
          <H2>Clipart</H2>
          <Palette label="Clipart color" value={clipColor} onPick={(h) => { setClipColor(h); if (selected?.kind === 'clip') change(selected.id, { color: h }); }} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {full.clipart.map((cl) => (
              <Pressy key={cl.id} label={`Add ${cl.label}`} onPress={() => { add({ kind: 'clip', path: cl.path, color: clipColor }); }}>
                <View style={{ width: 52, height: 52, alignItems: 'center', justifyContent: 'center' }}><Svg width={28} height={28} viewBox="0 0 24 24"><Path d={cl.path} fill={c.text} /></Svg></View>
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
          <Text style={{ fontSize: type.small, fontFamily: font.bodyBold, color: c.text2 }}>Color: <Text style={{ color: c.text }}>{f.color}</Text></Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {product.variants.map((v) => <Swatch key={v.color} hex={v.hex} label={v.color} on={f.color === v.color} onPress={() => set({ color: v.color, sizes: carrySizes(f.sizes, v) })} />)}
          </View>
        </View>

        {variant && variant.sizes.length > 0 ? (
          <View style={{ gap: space.s }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={{ fontSize: type.small, fontFamily: font.bodyBold, color: c.text2 }}>Sizes & Quantities</Text><Text style={{ fontSize: type.small, fontFamily: font.bodyBold, color: c.text }}>Total: {qty} pcs</Text></View>
            {variant.sizes.map((s) => <Stepper key={s} label={s} value={f.sizes[s] ?? 0} onChange={(n) => set({ sizes: { ...f.sizes, [s]: n } })} />)}
          </View>
        ) : null}

        <Choices label="Print Method" options={product.methods.map((m) => ({ value: m as PrintMethod, label: METHOD_LABELS[m as PrintMethod].label, hint: METHOD_LABELS[m as PrintMethod].desc }))} value={f.method} onChange={(m) => set({ method: m })} />
        {f.method === 'screen_print' ? (<><Choices label={`Ink Colors: ${f.colorCount}`} options={[1, 2, 3, 4, 5, 6].map((n) => ({ value: n, label: String(n) }))} value={f.colorCount} onChange={(n) => set({ colorCount: n })} /><P quiet>More colors = higher price. The setup fee is per color and location, and is in the price below.</P></>) : null}
        {f.method === 'embroidery' ? (
          <>
            <Choices label={`Stitch Count: ${f.stitchCount.toLocaleString('en-CA')} stitches`} options={STITCH_OPTIONS.map((s) => ({ value: s, label: `${s / 1000}k` }))} value={f.stitchCount} onChange={(n) => set({ stitchCount: n })} />
            <P quiet>The digitizing fee depends on the stitches, and is in the price below.</P>
            <Choices label={`Thread Colors: ${f.threadColors}`} options={[1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({ value: n, label: String(n) }))} value={f.threadColors} onChange={(n) => set({ threadColors: n })} />
            <P quiet>Number of thread colors in your design</P>
          </>
        ) : null}
        <Choices label="Print Size" options={printSizesFor(sizeArea).map((s) => ({ value: s.value, label: s.label, hint: s.desc }))} value={sizeFor} onChange={(s) => set({ printSize: s })} />

        {price?.nudge ? <Card><P>Add {price.nudge.more} more to reach {price.nudge.next_qty} units and save {cad(price.nudge.saves_per_piece_cents)}/pc.{price.nudge.less_in_total_cents ? ` ${price.nudge.next_qty} cost ${cad(price.nudge.less_in_total_cents)} less in total than ${price.quantity}.` : ''}</P></Card> : null}

        <Choices label="Production Speed" options={SPEEDS.map((s) => ({ value: s.value, label: s.label, hint: s.modifier }))} value={f.speed} onChange={(s) => set({ speed: s })} />

        <Card>
          {price ? (
            <>
              <Line label={`Garment (${price.quantity} x ${cad(price.garment_unit_cents)})`} value={cad(price.garment_unit_cents * price.quantity)} />
              <Line label={`Decoration (${price.quantity} x ${cad(price.decoration_unit_cents)})${price.speed_multiplier > 1 ? `, incl. +${Math.round((price.speed_multiplier - 1) * 100)}% rush` : price.speed_multiplier < 1 ? `, incl. -${Math.round((1 - price.speed_multiplier) * 100)}% economy` : ''}`} value={cad(price.decoration_unit_cents * price.quantity)} />
              {price.setup_cents > 0 ? <Line label="Setup fees" value={cad(price.setup_cents)} /> : null}
              <Line strong label="Subtotal" value={cad(price.line_total_cents)} />
              <P quiet>{cad(price.unit_cents)}/pc (incl. decoration). Est. delivery: {minD} to {maxD} business days</P>
              <P quiet>{price.shipping.free ? 'Free shipping unlocked!' : `${cad(price.shipping.until_free_cents)} more for free shipping`} ({cad(price.shipping.threshold_cents)} threshold)</P>
              <Bar pct={price.shipping.progress_pct} />
            </>
          ) : pricing ? <Skeleton rows={4} /> : <Note kind="bad">{priceErr?.text ?? 'The price could not load.'}</Note>}
        </Card>

        {notHere.length ? <Note kind="warn">{METHOD_LABELS[f.method].label} does not go on: {notHere.join(', ')}. Choose another print method, or take the artwork off that side.</Note> : null}
        {msg ? <Note kind={msg.kind}>{msg.text}</Note> : null}
        <Button kind="accent" title={adding ? 'Adding...' : `Add to Cart (${price ? cad(price.line_total_cents) : '...'})`} onPress={toCart} busy={adding} disabled={!hasContent || pricing || qty < 1 || notHere.length > 0} />
        {!hasContent ? <P quiet>Upload a design, add text, or choose clipart above</P> : null}
        <Button kind="quiet" title="Share this product" onPress={() => Share.share({ message: `Custom ${product.name}: ${full.share_url}`, url: full.share_url })} />
        {added ? <><Button title="View cart" onPress={() => go('/cart')} /><Button kind="quiet" title="Keep shopping" onPress={() => go('/catalog')} /></> : null}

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
                        <View style={{ width: '100%', aspectRatio: 1, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' }}>
                          {design.layer && layers.find((l) => l.id === design.layer)?.uri ? <Image source={{ uri: layers.find((l) => l.id === design.layer)!.uri }} accessibilityLabel={`Your design on ${p.name}`} style={{ width: '55%', height: '55%' }} resizeMode="contain" /> : <Text style={{ color: c.text2 }}>{p.product_type.replace('-', ' ')}</Text>}
                        </View>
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
        {pair ? <View style={{ flex: 1 }}><Screen list={two} onY={(y) => { at.current = { pair, part: 1, y }; }}>{choices}</Screen></View> : null}
      </View>
      {exporting ? (
        <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ position: 'absolute', left: -10000, top: 0 }}>
          <View ref={sheet} collapsable={false} style={{ flexDirection: 'row', backgroundColor: '#FFFFFF' }}>
            {views.map((v) => <View key={v} style={{ width: 360 }}><DesignCanvas image={picture} tint={variant?.hex} area={areas.find((a) => a.location === v)} areas={areas} layers={layers.filter((l) => viewOf(l.side) === v)} selected={null} exporting onSelect={() => {}} onChange={() => {}} /><Text style={{ textAlign: 'center', color: '#0A0A0A', fontFamily: font.sub, fontSize: 16, paddingVertical: 6 }}>{sideName(v)}</Text></View>)}
          </View>
        </View>
      ) : null}
      <Sheet open={fonts} onClose={() => setFonts(false)} title="Choose a font">
        <View style={{ maxHeight: 360 }}>
          <ScrollView>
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
