import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { deleteToken, getInitialNotification, getMessaging, getToken, onMessage, onNotificationOpenedApp, onTokenRefresh, registerDeviceForRemoteMessages } from '@react-native-firebase/messaging';
import { api, getToken as customerToken, platform } from './session';
import { getStaffToken, staffApi } from './staff-session';
import { alertsFor, type AlertsKept } from './alerts-for';
import { net } from './net-session';
import { brand } from './theme';

// Phone alerts: the site sends through Firebase Cloud Messaging on both platforms (@almash/kit/push; iPhone through
// APNs with the key in Firebase), so the app registers its FCM token, not the raw APNs one. The topics and quiet hours
// are the customer's notification choices on the server.
Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: true }) });

const CHANNEL = 'alerts';   // the Android channel the server names (kit push/fcm.ts); without it a phone shows alerts quietly under "Miscellaneous"
const makeChannel = () => (platform === 'android' ? Notifications.setNotificationChannelAsync(CHANNEL, { name: 'Zillions updates', importance: Notifications.AndroidImportance.HIGH, lightColor: brand.red }).catch(() => null) : Promise.resolve(null));
const KEPT = 'zillions.alerts.for';
const kept = async () => (await AsyncStorage.getItem(KEPT).catch(() => null)) as AlertsKept;
const keep = (k: AlertsKept) => (k ? AsyncStorage.setItem(KEPT, k) : AsyncStorage.removeItem(KEPT)).catch(() => {});
const device = () => Device.modelName ?? 'Phone';

async function fcmToken(): Promise<string> {
  if (platform === 'ios') await registerDeviceForRemoteMessages(getMessaging());
  return getToken(getMessaging());
}
/** Who the alerts are for: the customer's client or the staff client, each with its own token on the server. */
type Who = { pushRegister: (token: string, platform: 'ios' | 'android', device: string) => Promise<{ ok: true } | { ok: false; error: string }>; pushRemove: (token: string | null) => Promise<unknown> };

export async function turnOnAlerts(who: Who = api): Promise<{ ok: boolean; message: string }> {
  if (!Device.isDevice) return { ok: false, message: 'Alerts work on a phone, not a simulator.' };
  await makeChannel();
  const cur = await Notifications.getPermissionsAsync();
  const p = cur.granted ? cur : await Notifications.requestPermissionsAsync();
  if (!p.granted) return { ok: false, message: 'Alerts are off for Zillions in your phone settings. Turn them on there, then try again.' };
  const t = await fcmToken().catch(() => null);
  if (!t) return { ok: false, message: 'This phone could not get an alert address. Check your connection and try again.' };
  const r = await who.pushRegister(t, platform, device());
  if (r.ok) await keep(who === staffApi ? 'staff' : 'customer');
  return r.ok ? { ok: true, message: 'Alerts are on for this phone.' } : { ok: false, message: r.error };
}
let turn: Promise<unknown> = Promise.resolve();
/** Keep the alerts with the person they are for (alerts-for.ts): at every start, and when someone signs in or out, however the sign-in ended.
 *  Registering again also keeps alerts from stopping silently when Firebase gives the phone a new address. */
export function followAlerts(): Promise<unknown> {
  turn = turn.catch(() => {}).then(async () => {
    if (!Device.isDevice) return;
    const next = alertsFor(await kept(), !!(await customerToken()), !!(await getStaffToken()));
    if (next === null) return;
    if (next === 'forget') { await keep('forget'); await deleteToken(getMessaging()); await keep(null); return; }
    if (!(await Notifications.getPermissionsAsync()).granted) return;
    await makeChannel();
    const r = await (next === 'staff' ? staffApi : api).pushRegister(await fcmToken(), platform, device());
    if (r.ok) await keep(next);
  });
  return turn.catch(() => {});
}
/** Firebase gave this phone a new address for alerts. */
export const watchAlertAddress = (): (() => void) => (Device.isDevice ? onTokenRefresh(getMessaging(), () => { void followAlerts(); }) : () => {});
/** Before a sign-out, while the token still works: the server forgets this phone. followAlerts finishes it when this could not. */
export async function leaveAlerts(who: Who = api): Promise<void> {
  if (Device.isDevice) await who.pushRemove(await fcmToken().catch(() => null)).catch(() => {});
}
export async function turnOffAlerts(who: Who = api): Promise<{ ok: boolean; message: string }> {
  const t = Device.isDevice ? await fcmToken().catch(() => null) : null;
  await who.pushRemove(t);
  await keep('off');
  return net.get().online ? { ok: true, message: 'Alerts are off for this phone.' } : { ok: false, message: 'No connection. Check your signal and try again.' };
}

const urlOf = (data: unknown): string | null => { const u = (data as { url?: unknown } | undefined)?.url; return typeof u === 'string' && u ? u : null; };
/** Tapped alerts open their page, whether the app was closed, behind another app or open. Android hands an alert that
 *  arrives while the app is open to the app, so it is shown here; the iPhone shows its own. */
export function openedAlerts(open: (url: string) => void): () => void {
  if (!Device.isDevice) return () => {};
  const m = getMessaging(); const go = (d: unknown) => { const u = urlOf(d); if (u) open(u); };
  getInitialNotification(m).then((x) => go(x?.data)).catch(() => {});
  const offs = [onNotificationOpenedApp(m, (x) => go(x.data))];
  const local = Notifications.addNotificationResponseReceivedListener((r) => go(r.notification.request.content.data));
  if (platform === 'android') offs.push(onMessage(m, async (x) => { if (x.notification) await Notifications.scheduleNotificationAsync({ content: { title: x.notification.title ?? 'Zillions', body: x.notification.body ?? '', data: x.data ?? {} }, trigger: { channelId: CHANNEL } }).catch(() => {}); }));
  return () => { offs.forEach((f) => f()); local.remove(); };
}
