import { shop, useLoad } from '../shop-session';
import { useGo } from '../nav';
import { Loaded } from '../shop-ui';
import { Button, Card, Enter, H1, H2, P, Screen } from '../ui';

// The site's /careers: Zillions roles from the same feed (src/server/careers.ts). Apply opens the central Almash
// application with the role chosen: that application lives on almash.ca, not in Zillions, and no applicant data is kept here.
export function Careers() {
  const go = useGo();
  const { data, err, busy, reload } = useLoad(() => shop.careers(), []);
  return (
    <Loaded busy={busy} err={err} hasData={!!data} retry={reload}>
      {data ? (
        <Screen>
          <H1>Careers at Zillions</H1>
          <P>Zillions is part of Almash. Applications for every role go through one Almash application, so you fill it in once.</P>
          {data.roles.length > 0 ? data.roles.map((r, i) => (
            <Enter key={r.id} index={i}>
              <Card>
                <H2>{r.title}</H2>
                <P quiet>{[r.location, r.type].filter(Boolean).join(', ')}</P>
                {r.summary ? <P>{r.summary}</P> : null}
                <Button kind="accent" title={`Apply for ${r.title}`} onPress={() => go(r.applyUrl)} />
              </Card>
            </Enter>
          )) : <Card><P>{data.reachable ? 'There are no open Zillions roles today.' : 'The list of open roles is loading slowly right now.'} You can see every open role across Almash on the central careers page.</P></Card>}
          <Button kind="quiet" title="See all open roles at Almash" onPress={() => go(data.all_roles_url)} />
        </Screen>
      ) : null}
    </Loaded>
  );
}
