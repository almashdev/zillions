import { forwardRef, useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Image, PanResponder, PixelRatio, Text, View, type GestureResponderEvent } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { holdPage } from '@almash/kit/native-app/hold-page';
import { areaBox, BLACK_INK } from '../design';
import type { PrintArea } from '../shop-api';
import { useTheme } from '../ui';
import { brand, font, radius, zillionsTheme } from '../theme';
import { family } from './fonts';
import { Garment, GROUND } from './Garment';
import { CANVAS, holdIn, printBox, sideOf } from './garments';

// The proof preview and layer editor: the garment in its colour, the print area as a dashed box, and the customer's artwork,
// text and clipart as layers. One finger moves a layer, two fingers resize it. Each layer belongs to one side.
export interface Layer {
  id: string; side: string; kind: 'image' | 'text' | 'clip';
  x: number; y: number;          // the layer's centre, as fractions of the picture
  scale: number; rot: number;    // 1 is the starting size; degrees
  uri?: string; ratio?: number;  // image: where it is and width / height
  text?: string; font?: string; color?: string; path?: string; line?: boolean;   // clip art made of strokes
  over?: boolean;                // larger than its print: a part of it will not be printed
  auto?: boolean;                // painted in the ink that shows on the garment, until a colour is picked
}
const TEXT_PX = 36 / 500;        // the site's 36 px text on a 500 px canvas

/** Where new artwork starts on a side: high on a tall print, where people wear it, but whole inside it; else in the middle; turned
 *  with a sleeve. Words start at a size that fits the print (an estimate: the letters are not measured yet). */
export function fits(type: string, place: string, l: Pick<Layer, 'kind' | 'text' | 'ratio'>) {
  const b = printBox(type, place) ?? { x: 150, y: 150, w: 200, h: 200, turn: undefined };
  const scale = l.kind === 'text' ? Math.min(1, (b.w * 0.9) / (Math.max(1, l.text?.length ?? 0) * 36 * 0.55), (b.h * 0.9) / 45) : 1;
  const tall = l.kind === 'text' ? 45 * scale : layerSize({ ...l, scale }, 1, { width: b.w, height: b.h }).h;
  return { x: (b.x + b.w / 2) / CANVAS, y: (b.h > 150 && !b.turn ? b.y + Math.max(b.h * 0.3, tall / 2 + b.h * 0.04) : b.y + b.h / 2) / CANVAS, rot: b.turn ?? 0, scale };
}

/** The size of a layer, in pixels, for a canvas of `size` px and a print area box. */
export function layerSize(l: Pick<Layer, 'kind' | 'ratio' | 'scale'>, size: number, box: { width: number; height: number }) {
  if (l.kind === 'image') {
    const r = l.ratio ?? 1;
    const maxW = box.width * 0.8 * size, maxH = box.height * 0.8 * size;   // fit inside 80% of the print area, as the site loads a design
    const w = Math.min(maxW, maxH * r);
    return { w: w * l.scale, h: (w / r) * l.scale };
  }
  if (l.kind === 'clip') { const side = 0.6 * Math.min(box.width, box.height) * size * l.scale; return { w: side, h: side }; }
  return { w: 0, h: 0 };
}

/** One clip art drawing, in strokes or filled. */
export const Clip = ({ path, line, color }: { path?: string; line?: boolean; color: string }) => (line ? <Path d={path} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" /> : <Path d={path} fill={color} />);

/** Stands for a file a phone cannot draw. */
const FileCard = ({ name, width }: { name: string; width: number }) => (
  <View style={{ flex: 1, backgroundColor: brand.white, borderWidth: 1.5, borderStyle: 'dashed', borderColor: brand.red, alignItems: 'center', justifyContent: 'center', padding: width * 0.05 }}>
    <Text numberOfLines={1} style={{ fontFamily: font.bodyBold, fontSize: width * 0.15, color: brand.red }}>{(name.split('.').pop() ?? 'file').toUpperCase().slice(0, 4)}</Text>
    <Text numberOfLines={2} style={{ fontFamily: font.bodyBold, fontSize: width * 0.07, color: brand.black, textAlign: 'center' }}>{name}</Text>
    <Text style={{ fontFamily: font.body, fontSize: width * 0.065, color: zillionsTheme.light.text2, textAlign: 'center' }}>Your file is saved. It prints here, and you see a proof first.</Text>
  </View>
);

function LayerView({ l, size, box, turn, selected, exporting, onSelect, onMove, onPinch, onOver }: { l: Layer; size: number; box: { left: number; top: number; width: number; height: number }; turn: number; selected: boolean; exporting: boolean; onSelect: () => void; onMove: (x: number, y: number) => void; onPinch: (scale: number) => void; onOver?: (over: boolean) => void }) {
  const { c } = useTheme();
  const [words, setWords] = useState({ w: 0, h: 0 });   // the drawn size of a text, so it sits on its centre like the rest
  const s = l.kind === 'text' ? words : layerSize(l, size, box);
  const hold = (x: number, y: number) => holdIn({ x: box.left, y: box.top, w: box.width, h: box.height, turn }, { x, y, w: s.w / size, h: s.h / size, rot: l.rot });
  const live = useRef({ l, size, hold, onMove, onPinch, onSelect });
  live.current = { l, size, hold, onMove, onPinch, onSelect };
  useEffect(() => {   // also after it was made larger, turned or typed in
    if (exporting || !onOver || !s.w) return;
    const k = hold(l.x, l.y);
    if (Math.abs(k.x - l.x) > 0.0005 || Math.abs(k.y - l.y) > 0.0005) onMove(k.x, k.y);
    if (k.over !== !!l.over) onOver(k.over);
  });
  const start = useRef({ x: 0, y: 0, scale: 1, dist: 0 });
  const dist = (e: GestureResponderEvent) => { const t = e.nativeEvent.touches; return t.length > 1 ? Math.hypot(t[0]!.pageX - t[1]!.pageX, t[0]!.pageY - t[1]!.pageY) : 0; };
  const layer = useRef<ComponentRef<typeof View>>(null), letGo = useRef<() => void>(() => undefined);   // the page stands still under a finger on a layer
  useEffect(() => () => letGo.current(), []);
  const pan = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true, onMoveShouldSetPanResponder: () => true, onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: (e) => { letGo.current = holdPage(layer.current); const v = live.current; v.onSelect(); start.current = { x: v.l.x, y: v.l.y, scale: v.l.scale, dist: dist(e) }; },
    onPanResponderMove: (e, g) => {
      const v = live.current, d = dist(e);
      if (d > 0) { if (!start.current.dist) start.current = { ...start.current, dist: d, scale: v.l.scale }; v.onPinch(Math.min(8, Math.max(0.1, start.current.scale * (d / start.current.dist)))); return; }
      const k = v.hold(start.current.x + g.dx / v.size, start.current.y + g.dy / v.size); v.onMove(k.x, k.y);
    },
    onPanResponderRelease: () => letGo.current(), onPanResponderTerminate: () => letGo.current()
  })).current;
  const fs = TEXT_PX * size * l.scale;
  const outline = selected && !exporting ? { borderWidth: 1, borderColor: c.accent, borderStyle: 'dashed' as const } : null;
  const common = { position: 'absolute' as const, left: l.x * size, top: l.y * size, transform: [{ translateX: -s.w / 2 }, { translateY: -s.h / 2 }, { rotate: `${l.rot}deg` }] };
  if (l.kind === 'text') {
    return <View ref={layer} {...pan.panHandlers} accessibilityLabel={`Text: ${l.text}`} onLayout={(e) => { const { width: w, height: h } = e.nativeEvent.layout; if (Math.abs(w - words.w) > 0.5 || Math.abs(h - words.h) > 0.5) setWords({ w, h }); }} style={[common, { width: 'auto', maxWidth: size }, outline]}><Text numberOfLines={1} style={{ fontFamily: family(l.font ?? 'Impact'), fontSize: fs, color: l.color ?? BLACK_INK, fontWeight: 'bold' }}>{l.text}</Text></View>;
  }
  return (
    <View ref={layer} {...pan.panHandlers} accessibilityLabel={l.kind === 'image' ? 'Your artwork' : 'Clipart'} style={[common, { width: s.w, height: s.h }, outline]}>
      {l.kind === 'image' && !l.uri ? <FileCard name={l.text ?? 'Your file'} width={s.w} />
        : l.kind === 'image' ? <Image source={{ uri: l.uri }} style={{ width: '100%', height: '100%' }} resizeMode="contain" />
        : <Svg width="100%" height="100%" viewBox="-1 -1 26 26"><Clip path={l.path} line={l.line} color={l.color ?? BLACK_INK} /></Svg>}
    </View>
  );
}

/** The whole picture behind a frame, turned back by the turn of the frame. */
const Whole = ({ size, left, top, width, height, turn, children }: { size: number; left: number; top: number; width: number; height: number; turn: number; children: ReactNode }) => (
  <View pointerEvents="box-none" style={{ position: 'absolute', left: -left, top: -top, width: size, height: size, transformOrigin: [left + width / 2, top + height / 2, 0], transform: [{ rotate: `${-turn}deg` }] }}>{children}</View>
);

/** Cuts artwork off where the print ends, as the site does: the frame turns with a sleeve, what is in it does not. */
function Cut({ size, box, turn, children }: { size: number; box: { left: number; top: number; width: number; height: number }; turn: number; children: ReactNode }) {
  const left = box.left * size, top = box.top * size, width = box.width * size, height = box.height * size;
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left, top, width, height, overflow: 'hidden', transform: [{ rotate: `${turn}deg` }] }}>
      <Whole size={size} left={left} top={top} width={width} height={height} turn={turn}>{children}</Whole>
    </View>
  );
}

export const DesignCanvas = forwardRef<ComponentRef<typeof View>, { type: string; hex: string; area?: PrintArea; areas?: PrintArea[]; layers: Layer[]; selected: string | null; exporting: boolean; onSelect: (id: string | null) => void; onChange: (id: string, patch: Partial<Layer>) => void }>(
  function DesignCanvas({ type, hex, area, areas, layers, selected, exporting, onSelect, onChange }, ref) {
    const [size, setSize] = useState(320);
    const boxOf = (a?: PrintArea) => (a ? areaBox(a) : { left: 0.25, top: 0.25, width: 0.5, height: 0.5 });
    const box = boxOf(area);
    return (
      <View ref={ref} collapsable={false} onLayout={(e) => setSize(e.nativeEvent.layout.width)}
        style={{ width: '100%', aspectRatio: 1, backgroundColor: GROUND, borderRadius: radius.inner, overflow: 'hidden' }}
        accessibilityLabel="Proof preview of your design on the product">
        <View pointerEvents="none" style={{ position: 'absolute', width: '100%', height: '100%' }}><Garment type={type} hex={hex} side={sideOf(type, area?.location ?? 'front')} box={exporting ? undefined : area?.location} /></View>
        {!exporting ? <View onTouchStart={() => onSelect(null)} style={{ position: 'absolute', width: '100%', height: '100%' }} pointerEvents="box-none" /> : null}
        {layers.map((l) => { const at = boxOf(areas?.find((a) => a.location === l.side) ?? area), turn = printBox(type, l.side)?.turn ?? 0; return (
          <Cut key={l.id} size={size} box={at} turn={turn}>
            <LayerView l={l} size={size} box={at} turn={turn} selected={selected === l.id} exporting={exporting} onSelect={() => onSelect(l.id)} onMove={(x, y) => onChange(l.id, { x, y })} onPinch={(scale) => onChange(l.id, { scale })} onOver={(over) => onChange(l.id, { over })} />
          </Cut>
        ); })}
      </View>
    );
  });

const PRINT_PX = 2400;   // the longer side of a print picture, as the site makes it
/** The artwork of one place alone, on nothing, at printing size: what the printer prints for words and clip art. A sleeve print is upright. */
export const PrintSheet = forwardRef<ComponentRef<typeof View>, { type: string; area: PrintArea; layers: Layer[] }>(function PrintSheet({ type, area, layers }, ref) {
  const box = areaBox(area), size = PRINT_PX / PixelRatio.get() / Math.max(box.width, box.height), width = box.width * size, height = box.height * size;
  return (
    <View ref={ref} collapsable={false} style={{ width, height, overflow: 'hidden' }}>
      <Whole size={size} left={box.left * size} top={box.top * size} width={width} height={height} turn={printBox(type, area.location)?.turn ?? 0}>
        {layers.filter((l) => l.kind !== 'image' || l.uri).map((l) => <LayerView key={l.id} l={l} size={size} box={box} turn={0} selected={false} exporting onSelect={() => {}} onMove={() => {}} onPinch={() => {}} />)}
      </Whole>
    </View>
  );
});
