import { View } from 'react-native';
import { Button, Field, P } from '../ui';
import type { DField } from '../desk';
import { UploadInput } from './Upload';

// One input of a desk form. Text, number, date, email and long text use the kit field; a select and a check are rows of
// buttons (44 pt each). Photos and files are in Upload.tsx.
export function FieldInput({ f, value, onChange }: { f: DField; value: string; onChange: (v: string) => void }) {
  const label = f.required ? f.label : `${f.label} (optional)`;
  if (f.kind === 'select') {
    return (
      <View style={{ gap: 8 }}>
        <P>{label}</P>
        {(f.options ?? []).map((o) => <Button key={o.value} kind={value === o.value ? 'primary' : 'quiet'} title={o.label} onPress={() => onChange(o.value)} />)}
      </View>
    );
  }
  if (f.kind === 'file' || f.kind === 'photo') return <UploadInput f={f} label={label} value={value} onChange={onChange} />;
  if (f.kind === 'check') return <Button kind={value === 'true' ? 'primary' : 'quiet'} title={`${value === 'true' ? 'On: ' : 'Off: '}${f.label}`} onPress={() => onChange(value === 'true' ? 'false' : 'true')} />;
  const kb = f.kind === 'number' ? 'decimal-pad' : f.kind === 'email' ? 'email-address' : 'default';
  return (
    <Field label={label} value={value} onChangeText={onChange} multiline={f.kind === 'long'} keyboardType={kb} autoCapitalize={f.kind === 'email' ? 'none' : 'sentences'} maxLength={f.max}
      placeholder={f.kind === 'date' ? 'YYYY-MM-DD' : f.hint} inputMode={f.kind === 'number' ? 'decimal' : f.kind === 'email' ? 'email' : undefined} />
  );
}
