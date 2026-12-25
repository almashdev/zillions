import { useState } from 'react';
import { View } from 'react-native';
import { Button, Card, Cols, H1, H2, Note, P, Row, Screen, Skeleton } from '../ui';
import { useGo } from '../nav';
import { leaveAlerts, turnOffAlerts, turnOnAlerts } from '../push';
import { staffApi, staffSignOut, useStaffState, startStaffSignIn } from '../staff-session';
import { dropFiles } from '../uploads';
import { StaffSignIn } from './DeskView';

/** The Work tab: the pages this function opens first. */
export function Work() {
  const go = useGo(); const { me, ready } = useStaffState();
  if (!ready) return <Screen><Skeleton rows={4} /></Screen>;
  if (!me) return <StaffSignIn />;
  return (
    <Screen wide>
      <H1>Work</H1>
      <P quiet>{`${me.name}, ${me.role}`}</P>
      <Card><Cols gap={0} items={me.work} id={(w) => w.path} render={(w) => <Row title={w.label} onPress={() => go(w.path)} />} /></Card>
    </Screen>
  );
}

/** The Menu tab: every staff page the role may open (the site's header menu), the hub standing, and sign out. */
export function Menu() {
  const go = useGo(); const { me, ready } = useStaffState();
  const [msg, setMsg] = useState<{ ok: boolean; message: string } | null>(null);
  if (!ready) return <Screen><Skeleton rows={4} /></Screen>;
  if (!me) return <StaffSignIn />;
  return (
    <Screen wide>
      <H1>Menu</H1>
      {me.hub_ok ? null : <P quiet>The sign-in service is not answering. Money steps wait until it is back.</P>}
      <Card><Cols gap={0} items={me.nav} id={(n) => n.path} render={(n) => <Row title={n.label} onPress={() => go(n.path)} />} /></Card>
      <Card>
        <H2>Phone alerts</H2>
        <P quiet>A message on this phone when something is waiting for you.</P>
        {msg ? <Note kind={msg.ok ? 'ok' : 'bad'}>{msg.message}</Note> : null}
        <Button title="Turn alerts on" onPress={async () => setMsg(await turnOnAlerts(staffApi))} />
        <Button kind="quiet" title="Stop alerts on this phone" onPress={async () => setMsg(await turnOffAlerts(staffApi))} />
      </Card>
      <View style={{ gap: 8 }}>
        <Button kind="quiet" title="Sign in again" onPress={startStaffSignIn} />
        <Button kind="quiet" title="Sign out of staff" onPress={async () => { await leaveAlerts(staffApi); await dropFiles('staff'); await staffSignOut(); }} />
      </View>
    </Screen>
  );
}
