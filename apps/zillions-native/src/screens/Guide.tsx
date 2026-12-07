import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { portal } from '../portal-session';
import { Loaded, Pull, useLoad } from '../portal-ui';
import { BlockView } from './Page';
import { H1, P, Row } from '../ui';
import { space } from '../theme';

// The customer guide (/account/guide) and the print shop guide (/shop/guide): the same sections as the site, from the
// guide files the site builds (docs/guides/content).
export function Guide({ path }: { path: string }) {
  const shop = path.startsWith('/shop');
  const fn = useCallback(() => portal.guide(shop ? 'print-shop' : 'customer'), [shop]);
  const { data, err, load } = useLoad(fn);
  const [open, setOpen] = useState<string | null>(null);
  return (
    <Loaded ready={!!data} err={err} load={load}>
      <Pull onRefresh={load}>
        <H1>{data?.title ?? 'Guide'}</H1>
        <P quiet>{data?.blurb}</P>
        {data?.sections.map((s) => (
          <View key={s.slug} style={{ gap: space.m }}>
            <Row title={s.title} detail={s.blurb || undefined} trailing={open === s.slug ? 'Close' : 'Read'} onPress={() => setOpen(open === s.slug ? null : s.slug)} />
            {open === s.slug ? <View style={{ gap: space.m }}>{s.blocks.map((b, i) => <BlockView key={i} b={b} />)}</View> : null}
          </View>
        ))}
      </Pull>
    </Loaded>
  );
}
