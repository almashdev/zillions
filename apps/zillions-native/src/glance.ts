import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { addPushToStartTokenListener } from 'expo-widgets';
import { createGlance, type GlanceAnswer, type HomeWidget, type LiveFactory } from '@almash/kit/native-app/glance';
import { widgetPictures } from '@almash/kit/native-app/glance-pictures';
import { report } from '@almash/kit/native-app/problem';
import { api, getToken, onJobMoved, platform, SITE } from './session';
import { getStaffToken, staffApi } from './staff-session';
import { fcmToken } from './push';
import home from './widgets/glance';
import live from './widgets/live';
import { look } from './widgets/look';

// The Home Screen and Lock Screen widget, and the card on the Lock Screen and in the Dynamic Island (almash REQ-120). The words come from the
// site (src/features/mobile/glance-view.ts). A phone with both sign-ins shows the staff day. A keychain that is still locked throws, which
// leaves everything as it is.
export const glance = createGlance({
  platform, app: Constants.expoConfig?.version ?? '0.0.0', look, home: home as HomeWidget | null, live: live as LiveFactory | null,
  onStartToken: addPushToStartTokenListener,
  phone: async () => (Device.isDevice ? fcmToken() : null),
  async read(p): Promise<GlanceAnswer> {
    const staff = !!(await getStaffToken());
    if (staff || (await getToken())) {
      const r = await (staff ? staffApi : api).glance(p);
      if (r.ok) return r.data;
      if (r.code !== 'auth' && r.code !== 'suspended') return null;
    }
    if (p.token) await api.glanceForget(p.token);
    return 'out';
  },
  async card(c) {
    if (await getStaffToken()) return;   // staff have no card
    const r = await api.glanceCard(c);
    if (!r.ok) throw new Error(`glance card: ${r.code}`);
  },
  pictures: widgetPictures(SITE),
  report: (e, part) => report(e, `glance ${part}`)
});
onJobMoved(() => { void glance.run(true); });
