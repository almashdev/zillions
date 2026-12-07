import { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, Text } from 'react-native';
import type { Update } from '../api';
import { api } from '../session';
import { useGo } from '../nav';
import { Card, Empty, Enter, Note, P, Screen, Skeleton, useTheme } from '../ui';
import { HIT, space } from '../theme';

export function Updates() {
  const { c } = useTheme(); const go = useGo();
  const [rows, setRows] = useState<Update[] | null>(null); const [err, setErr] = useState<string | null>(null);
  const load = useCallback(async () => { const r = await api.updates(true); if (r.ok) { setRows(r.data.rows); setErr(null); } else setErr(r.error); }, []);
  useEffect(() => { Promise.resolve().then(load); }, [load]);
  return (
    <Screen>
      {err ? <Note kind="bad">{err}</Note> : null}
      {rows === null ? <Skeleton rows={5} height={64} /> : (
        <FlatList data={rows} keyExtractor={(r) => String(r.id)} contentContainerStyle={{ gap: space.m }} refreshControl={<RefreshControl refreshing={false} onRefresh={load} />}
          ListEmptyComponent={<Empty title="All caught up" body="Proofs, production, shipping and receipts show here as they happen." />}
          renderItem={({ item, index }) => (
            <Enter index={index}>
              <Pressable accessibilityRole={item.link ? 'link' : undefined} style={{ minHeight: HIT }} onPress={() => item.link && go(item.link)}>
                <Card><Text numberOfLines={3} style={{ fontSize: 16, fontWeight: item.read ? '500' : '700', color: item.urgent ? c.bad : c.text }}>{item.title}</Text>{item.body ? <P quiet>{item.body}</P> : null}</Card>
              </Pressable>
            </Enter>
          )} />
      )}
    </Screen>
  );
}
