import { useState } from 'react';
import { shop, useLoad } from '../shop-session';
import type { Role } from '../shop-api';
import { CareersApply } from './CareersApply';
import { useGo } from '../nav';
import { Loaded } from '../shop-ui';
import { Badge, Button, Card, Chips, Empty, Enter, H1, H2, P, Screen } from '../ui';

const words = (slug: string) => slug.split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');

// The site's /careers: Zillions roles, and every open role across Almash, from the same feed (src/server/careers.ts).
// A Zillions role has its form here (CareersApply), sent through Zillions to the Almash hub; no applicant data is kept
// here. The hub takes another business's application only from almash.ca, so that button opens the phone's browser.
export function Careers() {
  const go = useGo();
  const [all, setAll] = useState(false);
  const { data, err, busy, reload } = useLoad(() => shop.careers(all), [all]);
  const [role, setRole] = useState<Role | null>(null);
  if (role) return <CareersApply role={role} onBack={() => setRole(null)} />;
  return (
    <Loaded busy={busy} err={err} hasData={!!data} retry={reload}>
      {data ? (
        <Screen onRefresh={reload}>
          <H1>Careers at Zillions</H1>
          <P>Zillions is part of Almash. Choose a role and apply here. Your application goes to the one Almash hiring team.</P>
          <Chips label="Roles" options={[{ value: 0, label: 'Zillions roles' }, { value: 1, label: 'All Almash roles' }]} value={all ? 1 : 0} onChange={(v) => setAll(v === 1)} />
          {data.roles.length > 0 ? data.roles.map((r, i) => {
            const ours = !r.business || r.business === 'zillions';
            return (
              <Enter key={r.id} index={i}>
                <Card>
                  <H2>{r.title}</H2>
                  {all ? <Badge>{words(r.business ?? 'zillions')}</Badge> : null}
                  <P quiet>{[r.location, r.type].filter(Boolean).join(', ')}</P>
                  {r.summary ? <P>{r.summary}</P> : null}
                  {ours ? <Button title={`Apply for ${r.title}`} onPress={() => setRole(r)} /> : <Button kind="quiet" title="Apply on almash.ca" onPress={() => go(r.applyUrl)} />}
                </Card>
              </Enter>
            );
          }) : <Empty title={data.reachable ? 'No open roles today' : 'The list did not load'} body={data.reachable ? 'New roles show here as soon as they open.' : 'Pull down to try again in a minute.'} />}
          {!all ? <Button kind="quiet" title="See all open roles at Almash" onPress={() => setAll(true)} /> : null}
        </Screen>
      ) : null}
    </Loaded>
  );
}
