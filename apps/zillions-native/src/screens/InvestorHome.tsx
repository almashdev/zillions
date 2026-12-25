import { useCallback } from 'react';
import { View } from 'react-native';
import { portal, setInvestorToken } from '../portal-session';
import { setInvestorIn } from '../investor-state';
import { useGo } from '../nav';
import type { InvestorHome as Home } from '../portal-api';
import { Loaded, longDay, Pull, useLoad } from '../portal-ui';
import { Button, Card, H1, H2, P, useTheme } from '../ui';
import { space } from '../theme';
import { InvestorSignIn } from './InvestorSignIn';
import { DocRows } from './InvestorDocuments';

/** The signed-in investor's home, or the sign-in form when the session is gone (shared by the three investor tabs). */
export function useInvestorHome() {
  const fn = useCallback(() => portal.investorHome(), []);
  const r = useLoad(fn);
  const gone = r.err?.code === 'auth';
  if (gone) { setInvestorToken(null).then(() => setInvestorIn(false)); }
  return { ...r, gone };
}

export function Feed({ business, feed, compact }: { business: string; feed: Home['feed']; compact?: boolean }) {
  const go = useGo(); const { c } = useTheme();
  return (
    <Card>
      <H2>What's new at {business}</H2>
      {feed.length === 0 ? <P quiet>The first release notes appear here as they are written.</P> : (
        <>
          {!compact ? <P quiet>What each release of the {business} platform added, in plain words, newest first.</P> : null}
          {feed.map((f) => <View key={f.id} style={{ gap: space.s, borderTopWidth: 1, borderTopColor: c.line, paddingTop: space.m }}><P bold>{f.title}</P><P quiet>{f.date ? longDay(f.date) : 'built, going live soon'}</P>{f.points.slice(0, compact ? 3 : undefined).map((p) => <P key={p} quiet>• {p}</P>)}</View>)}
        </>
      )}
      {compact ? <Button kind="quiet" title="Every update" onPress={() => go('/investor/updates')} /> : null}
    </Card>
  );
}

// The investor's dashboard: latest documents and what the last releases added (site: /investor).
export function InvestorHome() {
  const go = useGo();
  const { data, err, load, gone } = useInvestorHome();
  if (gone) return <InvestorSignIn />;
  return (
    <Loaded ready={!!data} err={err} load={load}>
      <Pull onRefresh={load}>
        {data ? (
          <>
            <H1>Hello {data.me.name.split(/\s+/)[0]}</H1>
            <P quiet>Your {data.business} documents and what each release added.</P>
            <Card><H2>Latest documents</H2><DocRows library={data.library} limit={4} /><Button kind="quiet" title="Every document" onPress={() => go('/investor/documents')} /></Card>
            <Feed business={data.business} feed={data.feed.slice(0, 3)} compact />
            <Button kind="quiet" title="Sign out" onPress={async () => { await portal.investorSignOut(); await setInvestorToken(null); setInvestorIn(false); }} />
          </>
        ) : null}
      </Pull>
    </Loaded>
  );
}
