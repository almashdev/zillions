import { Alert, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { choosePhoto, takePhoto } from '../design/artwork';
import { pickedOf, packFile, type DField } from '../desk';
import { Button, Note, P } from '../ui';

// A photo or file input of a desk form: the camera, the photo library, or a file from the phone. The server reads the type
// from the bytes again and keeps its own size cap, so this only stops the obvious early.
const MAX_MB = 25;
const FILE_TYPES = ['application/pdf', 'image/png', 'image/jpeg', 'text/csv', 'text/comma-separated-values', 'application/csv', 'text/plain', 'application/vnd.ms-excel'];

async function chooseDocument(only?: string[]): Promise<{ uri: string; name: string; type: string } | null> {
  const r = await DocumentPicker.getDocumentAsync({ type: only ?? FILE_TYPES, copyToCacheDirectory: true, multiple: false });
  const a = r.canceled ? null : r.assets[0];
  if (!a) return null;
  if (a.size && a.size > MAX_MB * 1024 * 1024) { Alert.alert('File too large', `Max ${MAX_MB}MB.`); return null; }
  return { uri: a.uri, name: a.name, type: a.mimeType ?? 'application/octet-stream' };
}

export function UploadInput({ f, label, value, onChange }: { f: DField; label: string; value: string; onChange: (v: string) => void }) {
  const picked = pickedOf(value);
  const csv = f.hint === 'csv' || f.hint === 'pdf';   // a spreadsheet or a PDF: no camera
  const take = async (pick: () => Promise<{ uri: string; name: string; type: string } | null>) => { const p = await pick(); if (p) onChange(packFile(p)); };
  return (
    <View style={{ gap: 8 }}>
      <P>{label}</P>
      {picked ? <Note kind="ok">{`Chosen: ${picked.name}`}</Note> : null}
      {csv ? null : <Button kind="quiet" title="Take a photo" onPress={() => take(takePhoto)} />}
      {csv ? null : <Button kind="quiet" title="Choose a photo" onPress={() => take(choosePhoto)} />}
      {f.kind === 'file' ? <Button kind="quiet" title="Choose a file" onPress={() => take(() => chooseDocument(f.hint === 'pdf' ? ['application/pdf'] : undefined))} /> : null}
    </View>
  );
}
