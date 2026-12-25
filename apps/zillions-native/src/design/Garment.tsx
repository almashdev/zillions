import { memo, useId } from 'react';
import { Image, Text, View } from 'react-native';
import Svg, { Defs, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import type { Side } from '../shop-api';
import { siteFile } from '../shop-session';
import { brand, font, radius, space, type as size, zillionsTheme } from '../theme';
import { useTheme } from '../ui';
import { CANVAS, draw, printBox, sideOf, type GarmentSide } from './garments';

// The product in its colour, drawn from the same shapes as the site (design/garments.ts is a copy the site's script makes).
// The ground is always light, in both themes, so a black garment shows.
export const GROUND = zillionsTheme.light.surface;
/** Cloth whose colour is not known. */
export const PLAIN = '#F2F2F2';   // style-allow: the colour of cloth, not of the app

export const Garment = memo(function Garment({ type, hex, side = 'front', label, box }: { type: string; hex: string; side?: GarmentSide; label?: string; box?: string }) {
  const id = `g${useId().replace(/\W/g, '')}`;
  const shapes = draw(type, side, hex), b = box && sideOf(type, box) === side ? printBox(type, box) : null;
  return (
    <Svg width="100%" height="100%" viewBox={`0 0 ${CANVAS} ${CANVAS}`} {...(label ? { accessible: true, accessibilityRole: 'image' as const, accessibilityLabel: label } : {})}>
      <Defs>
        {shapes.map(({ gradient: g }, i) => {
          if (!g) return null;
          const stops = g.stops.map(([o, a], n) => <Stop key={n} offset={o} stopColor={g.color} stopOpacity={a} />);
          return g.round ? <RadialGradient key={i} id={`${id}x${i}`} gradientUnits="userSpaceOnUse" cx="0" cy="0" r="1" gradientTransform={`matrix(${g.round.matrix.join(' ')})`}>{stops}</RadialGradient>
            : <LinearGradient key={i} id={`${id}x${i}`} gradientUnits="userSpaceOnUse" x1={g.from![0]} y1={g.from![1]} x2={g.to![0]} y2={g.to![1]}>{stops}</LinearGradient>;
        })}
      </Defs>
      {shapes.map((s, i) => (s.gradient ? <Path key={i} d={s.d} fill={`url(#${id}x${i})`} />
        : <Path key={i} d={s.d} fill={s.fill ?? 'none'} stroke={s.stroke} strokeWidth={s.width} strokeDasharray={s.dash} strokeLinecap="round" strokeLinejoin="round" opacity={s.opacity} />))}
      {b ? (
        <G transform={b.turn ? `rotate(${b.turn} ${b.x + b.w / 2} ${b.y + b.h / 2})` : undefined}>
          <Rect x={b.x} y={b.y} width={b.w} height={b.h} rx={3} fill="none" stroke={brand.white} strokeOpacity={0.85} strokeWidth={1.4} />
          <Rect x={b.x} y={b.y} width={b.w} height={b.h} rx={3} fill="none" stroke={brand.red} strokeWidth={1.4} strokeDasharray="6 5" />
        </G>
      ) : null}
    </Svg>
  );
});

/** The pictures of an ordered line: every printed side with its art, or the garment in its colour while there is no art. */
export function DesignPictures({ name, type, hex, sides, render }: { name: string; type?: string | null; hex?: string | null; sides?: Side[]; render?: string | null }) {
  const { c } = useTheme();
  const seen = new Map<string, string[]>();   // places on the same side of the garment share one picture
  for (const s of sides ?? []) if (s.render) seen.set(s.render, [...(seen.get(s.render) ?? []), s.location.replaceAll('_', ' ')]);
  if (seen.size === 0 && render) seen.set(render, []);
  if (seen.size === 0 && !type) return null;
  const frame = { width: 96, height: 96, borderRadius: radius.inner, backgroundColor: GROUND, overflow: 'hidden' as const };
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s, maxWidth: 96 * 2 + space.s }}>
      {[...seen].map(([src, places]) => (
        <View key={src} style={{ width: 96, gap: 2 }}>
          <Image source={{ uri: siteFile(src)! }} accessibilityLabel={[name, places.join(' and ')].filter(Boolean).join(', ')} style={frame} resizeMode="contain" />
          {places.length ? <Text style={{ color: c.text2, fontSize: size.tiny, fontFamily: font.body, textAlign: 'center', textTransform: 'capitalize' }}>{places.join(', ')}</Text> : null}
        </View>
      ))}
      {seen.size === 0 ? <View style={frame}><Garment type={type!} hex={hex ?? PLAIN} label={name} /></View> : null}
    </View>
  );
}
