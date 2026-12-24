import { Field } from '../ui';
import { Choices } from '../shop-ui';
import { Toggle } from '../portal-ui';
import type { DField } from '../desk';
import { UploadInput } from './Upload';

// One input of a desk form. Text, number, date, email and long text use the kit field; a select is a row of
// boxes or a sheet, a check is a switch (44 pt each). Photos and files are in Upload.tsx.
export function FieldInput({ f, value, onChange }: { f: DField; value: string; onChange: (v: string) => void }) {
  const label = f.required ? f.label : `${f.label} (optional)`;
  if (f.kind === 'select') {
    return <Choices label={label} options={f.options ?? []} value={value} onChange={onChange} />;
  }
  if (f.kind === 'file' || f.kind === 'photo') return <UploadInput f={f} label={label} value={value} onChange={onChange} />;
  if (f.kind === 'check') return <Toggle label={f.label} value={value === 'true'} onChange={(v) => onChange(v ? 'true' : 'false')} />;
  const kb = f.kind === 'number' ? 'decimal-pad' : f.kind === 'email' ? 'email-address' : 'default';
  return (
    <Field label={label} value={value} onChangeText={onChange} multiline={f.kind === 'long'} keyboardType={kb} autoCapitalize={f.kind === 'email' ? 'none' : 'sentences'} maxLength={f.max}
      placeholder={f.kind === 'date' ? 'YYYY-MM-DD' : f.hint} inputMode={f.kind === 'number' ? 'decimal' : f.kind === 'email' ? 'email' : undefined} />
  );
}
