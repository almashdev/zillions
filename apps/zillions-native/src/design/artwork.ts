import { Alert, Image } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';

// Artwork from the phone: the camera, the photo library, or a file (PDF, AI, EPS, PSD, SVG, PNG, JPEG, GIF), the same
// types and the same 50 MB cap as the site's uploader. The server reads the type from the bytes again.
export const MAX_MB = 50;
export const FILE_TYPES = ['image/png', 'image/jpeg', 'image/svg+xml', 'image/gif', 'application/pdf', 'application/postscript', 'image/vnd.adobe.photoshop', 'application/illustrator', 'application/octet-stream'];
export interface Picked { uri: string; name: string; type: string }

const ok = (size: number | undefined | null) => { if (size && size > MAX_MB * 1024 * 1024) { Alert.alert('File too large', `Max ${MAX_MB}MB.`); return false; } return true; };
const fromAsset = (a: ImagePicker.ImagePickerAsset): Picked | null => (ok(a.fileSize) ? { uri: a.uri, name: a.fileName ?? (a.mimeType === 'image/png' ? 'photo.png' : 'photo.jpg'), type: a.mimeType ?? 'image/jpeg' } : null);

export async function takePhoto(): Promise<Picked | null> {
  const p = await ImagePicker.requestCameraPermissionsAsync();
  if (!p.granted) { Alert.alert('Camera is off', 'Allow the camera for Zillions in your phone settings, or choose a photo instead.'); return null; }
  const r = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.9 });
  return r.canceled || !r.assets[0] ? null : fromAsset(r.assets[0]);
}
export async function choosePhoto(): Promise<Picked | null> {
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9 });
  return r.canceled || !r.assets[0] ? null : fromAsset(r.assets[0]);
}
export async function chooseFile(): Promise<Picked | null> {
  const r = await DocumentPicker.getDocumentAsync({ type: FILE_TYPES, copyToCacheDirectory: true, multiple: false });
  const a = r.canceled ? null : r.assets[0];
  return a && ok(a.size) ? { uri: a.uri, name: a.name, type: a.mimeType ?? 'application/octet-stream' } : null;
}
/** The pixel size of a picture on the phone, or null when the phone cannot read it. */
export const pixelsOf = (uri: string) => new Promise<{ w: number; h: number } | null>((res) => Image.getSize(uri, (w, h) => res(w > 0 ? { w, h } : null), () => res(null)));
/** The width over height of a picture on the phone (1 when it cannot be read). */
export const ratioOf = async (uri: string) => { const s = await pixelsOf(uri); return s && s.h > 0 ? s.w / s.h : 1; };
export const previewable = (type: string) => type === 'image/png' || type === 'image/jpeg';
