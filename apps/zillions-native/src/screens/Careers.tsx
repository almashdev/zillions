import { useState } from 'react';
import { shop, useLoad } from '../shop-session';
import type { Role } from '../shop-api';
import { CareersApply } from './CareersApply';
import { useGo } from '../nav';
import { Loaded } from '../shop-ui';
import { Button, Card, Enter, H1, H2, P, Screen } from '../ui';

// The site's /careers: Zillions roles from the same feed (src/server/careers.ts). Apply is the native form (CareersApply),
// sent through Zillions to the Almash hub; no applicant data is kept here and nobody is sent to a website.
export function Careers() {
  const go = useGo();
  const { data, err, busy, reload } = useLoad(() => shop.careers(), []);
  const [role, setRole] = useState<Role | null>(null);
  if (role) return <CareersApply role={role} onBack={() => setRole(null)} />;
  return (
    <Loaded busy={busy} err={err} hasData={!!data} retry={reload}>
      {data ? (
        <Screen>
          <H1>Careers at Zillions</H1>
          <P>Zillions is part of Almash. Choose a role and apply here. Your application goes to the one Almash hiring team.</P>
          {data.roles.length > 0 ? data.roles.map((r, i) => (
            <Enter key={r.id} index={i}>
              <Card>
                <H2>{r.title}</H2>
                <P quiet>{[r.location, r.type].filter(Boolean).join(', ')}</P>
                {r.summary ? <P>{r.summary}</P> : null}
                <Button kind="accent" title={`Apply for ${r.title}`} onPress={() => setRole(r)} />
              </Card>
            </Enter>
          )) : <Card><P>{data.reachable ? 'There are no open Zillions roles today.' : 'The list of open roles is loading slowly right now.'} You can see every open role across Almash on the central careers page.</P></Card>}
          <Button kind="quiet" title="See all open roles at Almash" onPress={() => go(data.all_roles_url)} />
        </Screen>
      ) : null}
    </Loaded>
  );
}
