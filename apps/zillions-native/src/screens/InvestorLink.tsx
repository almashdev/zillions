import { useEffect, useState } from 'react';
import { portal, setInvestorToken } from '../portal-session';
import { setInvestorIn } from '../investor-state';
import { useGo } from '../nav';
import { Button, H1, Note, Screen, Skeleton } from '../ui';

/** The emailed investor link (https://zillions.ink/investor/in/<token>) opened in the app: trade its one-time token for the app's own. */
export function InvestorLink({ token }: { token: string }) {
  const go = useGo(); const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    portal.investorVerify(token).then(async (r) => {
      if (!r.ok) { setProblem('That sign-in link was used or has expired. Ask for a new one.'); return; }
      await setInvestorToken(r.data.token); setInvestorIn(true); go('/investor');
    });
  }, [token]);   // eslint-disable-line react-hooks/exhaustive-deps
  if (!problem) return <Screen><Skeleton rows={3} /></Screen>;
  return <Screen><H1>Investor sign-in</H1><Note kind="bad">{problem}</Note><Button title="Ask for a new link" onPress={() => go('/investor/sign-in')} /></Screen>;
}
