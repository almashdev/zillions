import { View } from 'react-native';
import { useGo, useSignedIn } from '../nav';
import { shop, useLoad } from '../shop-session';
import { useStaff } from '../staff-session';
import { Button, Card, Cols, H1, H2, P, Row, Screen } from '../ui';

// Everything the site's menu and footer lead to that is not a tab.
const GROUPS: Array<[string, Array<[string, string]>]> = [
  ['Services', [['Screen printing', '/services/screen-printing'], ['Embroidery', '/services/embroidery'], ['DTF printing', '/services/dtf'], ['DTG printing', '/services/dtg'], ['Compare methods', '/services'], ['Bundles', '/bundles'], ['Price guides', '/cost'], ['Free tools', '/tools'], ['How it works', '/how-it-works']]],
  ['Help', [['Live chat', '/chat'], ['Contact us', '/contact'], ['Questions and answers', '/faq'], ['Shipping', '/shipping'], ['Cancellations', '/cancellations'], ['Design placement', '/placement'], ['Decoration glossary', '/decoration'], ['Guides', '/guides']]],
  ['Zillions', [['About', '/about'], ['Reviews', '/reviews'], ['Blog', '/blog'], ['Merch by use case', '/for'], ['Apparel brands', '/brands'], ['Careers', '/careers'], ['For print shops', '/for-print-shops']]],
  ['Legal', [['Privacy', '/privacy'], ['Terms', '/terms']]]
];
export function More() {
  const go = useGo(); const signedIn = useSignedIn(); const staff = useStaff(); const { data } = useLoad(() => shop.checkoutInfo(), []);
  return (
    <Screen wide>
      <H1>More</H1>
      {signedIn ? null : (
        <Card>
          <H2>Your account</H2>
          <P quiet>See your orders, approve proofs, follow deliveries and use your rewards.</P>
          <Button title="Sign in" onPress={() => go('/account/login')} />
        </Card>
      )}
      {GROUPS.map(([t, rows]) => <View key={t}><H2>{t}</H2><Cols gap={0} items={t === 'Help' && data?.gifts ? [...rows, ['Gift cards', '/gift-cards'] as [string, string]] : rows} id={([, to]) => to} render={([label, to]) => <Row title={label} onPress={() => go(to)} />} /></View>)}
      {staff ? null : <View><H2>Team and investors</H2><Row title="Staff sign in" onPress={() => go('/staff')} /><Row title="Investor sign in" onPress={() => go('/investor/sign-in')} /></View>}
    </Screen>
  );
}
