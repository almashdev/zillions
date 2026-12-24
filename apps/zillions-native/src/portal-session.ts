import * as SecureStore from 'expo-secure-store';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import * as ImagePicker from 'expo-image-picker';
import { createPortalApi, type FileRef, type Upload } from './portal-api';
import { fileNameFrom } from './desk';
import { API, BUILD, net } from './net-session';
import { customerFetch, getToken } from './session';
import { setInvestorIn } from './investor-state';

// The portals' side of the phone: the investor's own token (a separate session from the customer's, in the Keychain or
// Keystore only), the file download and share sheet, and the camera.
const KEY = 'zillions.investor';
const opts: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
let cached: string | null | undefined;
export async function getInvestorToken(): Promise<string | null> { if (cached === undefined) cached = await SecureStore.getItemAsync(KEY, opts); return cached; }
export async function setInvestorToken(t: string | null): Promise<void> { cached = t; if (t) await SecureStore.setItemAsync(KEY, t, opts); else await SecureStore.deleteItemAsync(KEY, opts); }

const BASE = API;
/** The investor's own token is refused (signed out, 14 days passed): drop it, so the sign-in shows. */
const send: typeof net.fetch = async (url, init) => {
  if (!cached || init.headers.authorization !== `Bearer ${cached}`) return customerFetch(url, init);
  const r = await net.fetch(url, init);
  if (r.status === 401) { await setInvestorToken(null); setInvestorIn(false); }
  return r;
};
export const portal = createPortalApi(BASE, BUILD, { customer: getToken, investor: getInvestorToken }, send);

async function headersFor(as: FileRef['as']): Promise<Record<string, string>> {
  const t = as === 'customer' ? await getToken() : as === 'investor' ? await getInvestorToken() : null;
  return t ? { authorization: `Bearer ${t}` } : {};
}
/** An address for a picture the server sends as bytes (a proof, a quality check photo): the Image component adds the token. */
export async function imageSource(f: FileRef): Promise<{ uri: string; headers: Record<string, string> }> { return { uri: `${BASE}${f.path}`, headers: await headersFor(f.as) }; }

/** Download a file the server sends as bytes, then open the phone's share sheet (save, print, send). Returns an error sentence or null. */
export async function openFile(f: FileRef | { url: string }, name: string): Promise<string | null> {
  try {
    const url = 'url' in f ? f.url : `${BASE}${f.path}`;
    const headers = 'url' in f ? {} : await headersFor(f.as);
    const tmp = `${FileSystem.cacheDirectory}download-${Date.now()}`;
    const r = await FileSystem.downloadAsync(url, tmp, { headers });
    if (r.status !== 200) { await FileSystem.deleteAsync(tmp, { idempotent: true }).catch(() => {}); return r.status === 404 ? 'This file was not found.' : 'This file could not be opened. Try again.'; }
    const dest = `${FileSystem.cacheDirectory}${fileNameFrom(r.headers, name)}`;
    await FileSystem.deleteAsync(dest, { idempotent: true }).catch(() => {});
    await FileSystem.moveAsync({ from: tmp, to: dest });
    if (!(await Sharing.isAvailableAsync())) return 'This phone cannot open files from here.';
    await Sharing.shareAsync(dest, { dialogTitle: name });
    return null;
  } catch { return 'No connection. Check your signal and try again.'; }
}

/** A photo from the camera (or the library when asked): a file the upload reads, or null when the person cancels. */
export async function takePhoto(o: { library?: boolean } = {}): Promise<{ upload: Upload | null; problem: string | null }> {
  const perm = o.library ? await ImagePicker.requestMediaLibraryPermissionsAsync() : await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) return { upload: null, problem: o.library ? 'Allow photo access in Settings to choose a picture.' : 'Allow the camera in Settings to take a photo.' };
  const r = o.library
    ? await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 })
    : await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8 });
  const a = r.canceled ? null : r.assets[0];
  if (!a) return { upload: null, problem: null };
  const type = a.mimeType === 'image/png' ? 'image/png' : 'image/jpeg';
  return { upload: { uri: a.uri, name: `photo.${type === 'image/png' ? 'png' : 'jpg'}`, type }, problem: null };
}
