import { useCallback, useEffect, useState } from 'react';
import { Linking, RefreshControl, ScrollView, Text } from 'react-native';
import type { Rewards as R } from '../api';
import { api, SITE } from '../session';
import { Button, Card, Empty, Enter, H1, Note, P, Screen, Skeleton, useTheme } from '../ui';

export function Rewards() {
  const { c } = useTheme();
  const [r, setR] = useState<R | null>(null); const [err, setErr] = useState<string | null>(null);
  const load = useCallback(async () => { const x = await api.rewards(); if (x.ok) { setR(x.data); setErr(null); } else setErr(x.error); }, []);
  useEffect(() => { Promise.resolve().then(load); }, [load]);
  return (
    <ScrollView refreshControl={<RefreshControl refreshing={false} onRefresh={load} />}>
      <Screen>
        <H1>Zillions Rewards</H1>
        {err ? <Note kind="bad">{err}</Note> : null}
        {r === null ? <Skeleton rows={3} /> : !r.on ? <Empty title="Rewards are resting" body="Zillions Rewards is paused for now. Your points are kept." /> : (
          <>
            <Card>
              <Text style={{ fontSize: 26, fontWeight: '700', color: c.text }}>{r.balance.toLocaleString('en-CA')} points</Text>
              <P quiet>{r.tier.name}{r.next ? `: ${r.next.needs.toLocaleString('en-CA')} more points in 12 months for ${r.next.name}` : ''}</P>
            </Card>
            <Button title="Use points or get a merch kit" onPress={() => Linking.openURL(`${SITE}/account/rewards`)} />
            {r.history.length === 0 ? <P quiet>Every delivered order earns a point for each dollar of products.</P> : r.history.slice(0, 20).map((h, i) => (
              <Enter key={`${h.at}${i}`} index={i}><Card><Text style={{ fontSize: 16, color: c.text }}>{h.points > 0 ? '+' : ''}{h.points.toLocaleString('en-CA')} · {h.label}</Text></Card></Enter>
            ))}
          </>
        )}
      </Screen>
    </ScrollView>
  );
}
