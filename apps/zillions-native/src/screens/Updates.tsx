import { useCallback } from 'react';
import type { Update } from '../api';
import { api } from '../session';
import { useGo } from '../nav';
import { longDay, PullList, useLoad } from '../portal-ui';
import { Badge, Card, P } from '../ui';

// The site's /account/updates: what happened on the account, newest first. Opening it marks everything read.
export function Updates() {
  const go = useGo();
  const fn = useCallback(() => api.updates(true), []);
  const { data, err, load } = useLoad(fn);
  return (
    <PullList<Update>
      title="Updates" rows={data?.rows ?? null} load={load} rowKey={(r) => String(r.id)} offline={err?.text}
      match={(r, q) => `${r.title} ${r.body ?? ''}`.toLowerCase().includes(q)}
      empty={{ title: 'All caught up', body: 'Proofs, production, shipping and receipts show here as they happen.' }}
      render={(r) => (
        <Card onPress={r.link ? () => go(r.link!) : undefined} label={r.title}>
          {r.read ? null : <Badge kind={r.urgent ? 'bad' : 'ok'}>New</Badge>}
          <P bold>{r.title}</P>
          {r.body ? <P quiet>{r.body}</P> : null}
          <P quiet>{longDay(r.at)}</P>
        </Card>
      )} />
  );
}
