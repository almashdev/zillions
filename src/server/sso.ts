import 'server-only';
import { HubKeys, type JtiStore } from '@almash/kit/sso';
import { call } from './db';
import { env } from './env';

let keys: HubKeys | null = null;
export const hubKeys = (): HubKeys => (keys ??= new HubKeys(env.hubInternalUrl ?? 'http://hub.invalid'));
export const jtiStore: JtiStore = { remember: (jti, expiresAt) => call<boolean>('sso_jti_remember', jti, expiresAt) };
export const SSO_COOKIE = env.isProduction ? '__Host-zillions_sso' : 'zil_sso';
export const STAFF_COOKIE = env.isProduction ? '__Host-zillions_staff' : 'zil_staff';
