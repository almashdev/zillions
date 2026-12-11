import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { attestBody } from '@almash/kit/attest/rn';
import type { createShopApi, Attester } from './shop-api';

// Device attestation for the Careers form: App Attest on iOS, Play Integrity on Android, both through the kit
// (@almash/kit/attest/rn). A phone that cannot attest (a simulator, no Play services) sends no proof; the server decides
// what that means (the `attest` setting: log by default, so nothing is blocked while the checks are tried on real devices).
const extra = (Constants.expoConfig?.extra ?? {}) as { attestCloudProject?: string };

export function makeAttester(api: Pick<ReturnType<typeof createShopApi>, 'attestChallenge' | 'attestRegister'>): Attester {
  const platform = Platform.OS === 'ios' ? 'ios' : Platform.OS === 'android' ? 'android' : null;
  return async (body) => {
    if (!platform) return null;
    const proof = await attestBody({
      platform,
      storeKey: 'zillions.attest',
      cloudProjectNumber: extra.attestCloudProject,
      challenge: async (purpose) => { const r = await api.attestChallenge(purpose); if (!r.ok) throw new Error('attest: no challenge'); return r.data.challenge; },
      register: async (p) => (await api.attestRegister(p)).ok
    }, body);
    return JSON.stringify(proof);
  };
}
