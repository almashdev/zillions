import { useEffect } from 'react';
import { portal } from '../portal-session';
import { Loaded, longDay, Pull } from '../portal-ui';
import { Badge, Button, Card, H1, H2, P } from '../ui';
import { Feed, useInvestorHome } from './InvestorHome';
import { InvestorSignIn } from './InvestorSignIn';
import { openDoc } from './InvestorDocuments';
import { useState } from 'react';

// Document notices and what each release added; opening the page marks the notices read (site: /investor/updates).
export function InvestorUpdates() {
  const { data, err, load, gone } = useInvestorHome();
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => { if (data && data.me.unread > 0) portal.investorRead(); }, [data]);
  if (gone) return <InvestorSignIn />;
  return (
    <Loaded ready={!!data} err={err} load={load}>
      <Pull onRefresh={load}>
        <H1>Updates</H1>
        {problem ? <P>{problem}</P> : null}
        {data && data.me.notices.length > 0 ? (
          <Card>
            <H2>Document notices</H2>
            {data.me.notices.map((n) => (
              <Card key={`${n.item}-${n.version}`}>
                <P>{n.read ? '' : <Badge>New</Badge>} {n.title}, version {n.version}</P><P quiet>{longDay(n.at)}</P>
                <Button kind="quiet" title="Open" onPress={async () => setProblem(await openDoc({ id: n.item, title: n.title, version: n.version, file_kind: 'pdf' }))} />
              </Card>
            ))}
          </Card>
        ) : null}
        {data ? <Feed business={data.business} feed={data.feed} /> : null}
      </Pull>
    </Loaded>
  );
}
