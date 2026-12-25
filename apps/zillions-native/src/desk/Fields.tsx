import { Button, Card, Field, P } from '../ui';
import { Choices } from '../shop-ui';
import { Toggle } from '../portal-ui';
import type { DField } from '../desk';
import { UploadInput } from './Upload';

/** Lines of the same few fields (a quote): add one, change one, take one out. The value is the list as JSON; what a line
 *  carries besides its fields (its old place) stays with it. */
function Rows({ f, value, onChange }: { f: DField; value: string; onChange: (v: string) => void }) {
  let rows: Array<Record<string, string>> = [];
  try { rows = JSON.parse(value || '[]') as typeof rows; } catch { /* an unreadable list starts empty */ }
  const set = (r: typeof rows) => onChange(JSON.stringify(r));
  const blank = Object.fromEntries((f.cols ?? []).map((c) => [c.name, c.value ?? '']));
  return (
    <>
      {rows.map((r, i) => (
        <Card key={i}>
          <P bold>{`Line ${i + 1}`}</P>
          {(f.cols ?? []).map((c) => <FieldInput key={c.name} f={c} value={r[c.name] ?? ''} onChange={(v) => set(rows.map((x, j) => (j === i ? { ...x, [c.name]: v } : x)))} />)}
          {rows.length > 1 ? <Button kind="quiet" title={`Remove line ${i + 1}`} onPress={() => set(rows.filter((_, j) => j !== i))} /> : null}
        </Card>
      ))}
      <Button kind="quiet" title="Add a line" onPress={() => set([...rows, blank])} />
    </>
  );
}

// One input of a desk form. Text, number, date, email and long text use the kit field; a select is a row of
// boxes or a sheet, a check is a switch (44 pt each). Photos and files are in Upload.tsx.
export function FieldInput({ f, value, onChange }: { f: DField; value: string; onChange: (v: string) => void }) {
  const label = f.required ? f.label : `${f.label} (optional)`;
  if (f.kind === 'select') {
    return <Choices label={label} options={f.options ?? []} value={value} onChange={onChange} />;
  }
  if (f.kind === 'rows') return <Rows f={f} value={value} onChange={onChange} />;
  if (f.kind === 'file' || f.kind === 'photo') return <UploadInput f={f} label={label} value={value} onChange={onChange} />;
  if (f.kind === 'check') return <Toggle label={f.label} value={value === 'true'} onChange={(v) => onChange(v ? 'true' : 'false')} />;
  const kb = f.kind === 'number' ? 'decimal-pad' : f.kind === 'email' ? 'email-address' : 'default';
  return (
    <Field label={label} value={value} onChangeText={onChange} multiline={f.kind === 'long'} keyboardType={kb} autoCapitalize={f.kind === 'email' ? 'none' : 'sentences'} maxLength={f.max}
      placeholder={f.kind === 'date' ? 'YYYY-MM-DD' : f.hint} inputMode={f.kind === 'number' ? 'decimal' : f.kind === 'email' ? 'email' : undefined} />
  );
}
