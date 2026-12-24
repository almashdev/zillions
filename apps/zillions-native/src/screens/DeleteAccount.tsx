import { useCallback, useState } from 'react';
import { api } from '../session';
import { Loaded, longDay, Msg, useAct, useLoad } from '../portal-ui';
import { Button, Card, H1, P, Screen } from '../ui';

// Delete the account from inside the app (the site's section at the end of /account/updates): one request, then Support
// removes it within 30 days; it can be taken back until then.
export function DeleteAccount() {
  const act = useAct(); const [sure, setSure] = useState(false);
  const fn = useCallback(() => api.updates(), []);
  const { data, err, load } = useLoad(fn);
  const send = async (d: 'request' | 'withdraw') => { const r = await act.run(() => api.deletion(d), () => (d === 'request' ? 'We have your request.' : 'Your account stays.')); if (r.ok) { setSure(false); await load(); } };
  return (
    <Loaded ready={!!data} err={err} load={load}>
      <Screen onRefresh={load}>
        <H1>Delete your account</H1>
        {data?.deletion_requested_at ? (
          <>
            <P>We have your request from {longDay(data.deletion_requested_at)}. Our team removes your account and personal details within 30 days and emails you when it is done. Records of paid orders are kept as the law requires.</P>
            <Msg m={act.msg} />
            <Button kind="quiet" title="Keep my account" busy={act.busy} onPress={() => send('withdraw')} />
          </>
        ) : (
          <>
            <P>This removes your account, saved designs and contact details. Records of paid orders are kept as the law requires. Orders in progress are finished first.</P>
            <Msg m={act.msg} />
            {sure ? (
              <Card>
                <P bold>Delete your Zillions account?</P>
                <Button title="Yes, delete my account" busy={act.busy} onPress={() => send('request')} />
                <Button kind="quiet" title="No, keep it" onPress={() => setSure(false)} />
              </Card>
            ) : <Button kind="quiet" title="Delete my account" onPress={() => { act.setMsg(null); setSure(true); }} />}
          </>
        )}
      </Screen>
    </Loaded>
  );
}
