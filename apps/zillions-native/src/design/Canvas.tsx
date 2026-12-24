import { forwardRef, useEffect, useRef, useState, type ComponentRef } from 'react';
import { Image, PanResponder, Text, View, type GestureResponderEvent } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { areaBox } from '../design';
import type { PrintArea } from '../shop-api';
import { useTheme } from '../ui';
import { radius } from '../theme';
import { family } from './fonts';

// The proof preview and layer editor: the product picture, the print area as a dashed box, and the customer's artwork,
// text and clipart as layers. One finger moves a layer, two fingers resize it. Each layer belongs to one side.
export interface Layer {
  id: string; side: string; kind: 'image' | 'text' | 'clip';
  x: number; y: number;          // the layer's centre, as fractions of the picture
  scale: number; rot: number;    // 1 is the starting size; degrees
  uri?: string; ratio?: number;  // image: where it is and width / height
  text?: string; font?: string; color?: string; path?: string;
}
const TEXT_PX = 36 / 500;        // the site's 36 px text on a 500 px canvas
const CLIP = 192 / 500;          // clipart: a 24 unit drawing scaled 8 times on 500 px

/** The size of a layer, in pixels, for a canvas of `size` px and a print area box. */
export function layerSize(l: Layer, size: number, box: { width: number; height: number }) {
  if (l.kind === 'image') {
    const r = l.ratio ?? 1;
    const maxW = box.width * 0.8 * size, maxH = box.height * 0.8 * size;   // fit inside 80% of the print area, as the site loads a design
    const w = Math.min(maxW, maxH * r);
    return { w: w * l.scale, h: (w / r) * l.scale };
  }
  if (l.kind === 'clip') return { w: CLIP * size * l.scale, h: CLIP * size * l.scale };
  return { w: 0, h: 0 };
}

function LayerView({ l, size, box, selected, exporting, onSelect, onMove, onPinch }: { l: Layer; size: number; box: { left: number; top: number; width: number; height: number }; selected: boolean; exporting: boolean; onSelect: () => void; onMove: (x: number, y: number) => void; onPinch: (scale: number) => void }) {
  const { c } = useTheme();
  const live = useRef({ l, size, box, onMove, onPinch, onSelect });
  live.current = { l, size, box, onMove, onPinch, onSelect };
  const start = useRef({ x: 0, y: 0, scale: 1, dist: 0 });
  const dist = (e: GestureResponderEvent) => { const t = e.nativeEvent.touches; return t.length > 1 ? Math.hypot(t[0]!.pageX - t[1]!.pageX, t[0]!.pageY - t[1]!.pageY) : 0; };
  const pan = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true, onMoveShouldSetPanResponder: () => true, onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: (e) => { const v = live.current; v.onSelect(); start.current = { x: v.l.x, y: v.l.y, scale: v.l.scale, dist: dist(e) }; },
    onPanResponderMove: (e, g) => {
      const v = live.current, d = dist(e);
      if (d > 0) { if (!start.current.dist) start.current = { ...start.current, dist: d, scale: v.l.scale }; v.onPinch(Math.min(8, Math.max(0.1, start.current.scale * (d / start.current.dist)))); return; }
      const keep = (n: number, lo: number, len: number) => Math.min(lo + len, Math.max(lo, n));   // the centre stays in the print area
      v.onMove(keep(start.current.x + g.dx / v.size, v.box.left, v.box.width), keep(start.current.y + g.dy / v.size, v.box.top, v.box.height));
    }
  })).current;
  const [words, setWords] = useState({ w: 0, h: 0 });   // the drawn size of a text, so it sits on its centre like the rest
  const s = l.kind === 'text' ? words : layerSize(l, size, box);
  const fs = TEXT_PX * size * l.scale;
  const outline = selected && !exporting ? { borderWidth: 1, borderColor: c.accent, borderStyle: 'dashed' as const } : null;
  const common = { position: 'absolute' as const, left: l.x * size, top: l.y * size, transform: [{ translateX: -s.w / 2 }, { translateY: -s.h / 2 }, { rotate: `${l.rot}deg` }] };
  if (l.kind === 'text') {
    return <View {...pan.panHandlers} accessibilityLabel={`Text: ${l.text}`} onLayout={(e) => { const { width: w, height: h } = e.nativeEvent.layout; if (Math.abs(w - words.w) > 0.5 || Math.abs(h - words.h) > 0.5) setWords({ w, h }); }} style={[common, { width: 'auto', maxWidth: size }, outline]}><Text numberOfLines={1} style={{ fontFamily: family(l.font ?? 'Impact'), fontSize: fs, color: l.color ?? '#000000', fontWeight: 'bold' }}>{l.text}</Text></View>;
  }
  return (
    <View {...pan.panHandlers} accessibilityLabel={l.kind === 'image' ? 'Your artwork' : 'Clipart'} style={[common, { width: s.w, height: s.h }, outline]}>
      {l.kind === 'image' ? <Image source={{ uri: l.uri }} style={{ width: '100%', height: '100%' }} resizeMode="contain" />
        : <Svg width="100%" height="100%" viewBox="0 0 24 24"><Path d={l.path} fill={l.color ?? '#000000'} /></Svg>}
    </View>
  );
}

export const DesignCanvas = forwardRef<ComponentRef<typeof View>, { image: string | null; tint?: string; area?: PrintArea; areas?: PrintArea[]; layers: Layer[]; selected: string | null; exporting: boolean; onSelect: (id: string | null) => void; onChange: (id: string, patch: Partial<Layer>) => void }>(
  function DesignCanvas({ image, tint, area, areas, layers, selected, exporting, onSelect, onChange }, ref) {
    const { c } = useTheme();
    const [size, setSize] = useState(320);
    const boxOf = (a?: PrintArea) => (a ? areaBox(a) : { left: 0.25, top: 0.25, width: 0.5, height: 0.5 });
    const box = boxOf(area);
    const [bad, setBad] = useState(false);
    useEffect(() => setBad(false), [image]);
    return (
      <View ref={ref} collapsable={false} onLayout={(e) => setSize(e.nativeEvent.layout.width)}
        style={{ width: '100%', aspectRatio: 1, backgroundColor: image && !bad ? c.surface : tint ?? c.surface, borderRadius: radius.inner, overflow: 'hidden' }}
        accessibilityLabel="Proof preview of your design on the product">
        {image && !bad ? <Image source={{ uri: image }} onError={() => setBad(true)} style={{ position: 'absolute', width: '100%', height: '100%' }} resizeMode="contain" /> : null}
        {!exporting ? <View pointerEvents="none" style={{ position: 'absolute', left: box.left * size, top: box.top * size, width: box.width * size, height: box.height * size, borderWidth: 1.5, borderColor: '#CC0000', borderStyle: 'dashed' }} /> : null}
        {!exporting ? <View onTouchStart={() => onSelect(null)} style={{ position: 'absolute', width: '100%', height: '100%' }} pointerEvents="box-none" /> : null}
        {layers.map((l) => (
          <LayerView key={l.id} l={l} size={size} box={boxOf(areas?.find((a) => a.location === l.side) ?? area)} selected={selected === l.id} exporting={exporting} onSelect={() => onSelect(l.id)} onMove={(x, y) => onChange(l.id, { x, y })} onPinch={(scale) => onChange(l.id, { scale })} />
        ))}
      </View>
    );
  });
