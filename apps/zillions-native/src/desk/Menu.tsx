import { View } from 'react-native';
import { Button, Card, H1, P, Row, Screen, Skeleton } from '../ui';
import { useGo } from '../nav';
import { staffSignOut, useStaffState, startStaffSignIn } from '../staff-session';
import { StaffSignIn } from './DeskView';

/** The Work tab: the pages this function opens first. */
export function Work() {
  const go = useGo(); const { me, ready } = useStaffState();
  if (!ready) return <Screen><Skeleton rows={4} /></Screen>;
  if (!me) return <StaffSignIn />;
  return (
    <Screen>
      <H1>Work</H1>
      <P quiet>{`${me.name}, ${me.role}`}</P>
      <Card>{me.work.map((w) => <Row key={w.path} title={w.label} onPress={() => go(w.path)} />)}</Card>
    </Screen>
  );
}

/** The Menu tab: every staff page the role may open (the site's header menu), the hub standing, and sign out. */
export function Menu() {
  const go = useGo(); const { me, ready } = useStaffState();
  if (!ready) return <Screen><Skeleton rows={4} /></Screen>;
  if (!me) return <StaffSignIn />;
  return (
    <Screen>
      <H1>Menu</H1>
      {me.hub_ok ? null : <P quiet>The sign-in service is not answering. Money steps wait until it is back.</P>}
      <Card>{me.nav.map((n) => <Row key={n.path} title={n.label} onPress={() => go(n.path)} />)}</Card>
      <View style={{ gap: 8 }}>
        <Button kind="quiet" title="Sign in again" onPress={startStaffSignIn} />
        <Button kind="quiet" title="Sign out of staff" onPress={staffSignOut} />
      </View>
    </Screen>
  );
}
