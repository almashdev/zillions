import { useState } from 'react';
import { Alert, Linking, View } from 'react-native';
import { actFields, fileOf, missing, openLabel, type DAct } from '../desk';
import { useGo } from '../nav';
import { Button, Note, Sheet, success } from '../ui';
import { staffApi, startStaffSignIn } from '../staff-session';
import { FieldInput } from './Fields';

/** One door action. No inputs: it runs on a tap (after a confirm when the server asks for one). Inputs: a sheet opens with
 *  the fields; what is missing is listed beside the send button, and what was typed stays when the database refuses. */
export function ActButton({ act, path, onDone }: { act: DAct; path: string; onDone: (message: string) => void }) {
  const [open, setOpen] = useState(false); const [busy, setBusy] = useState(false);
  const [vals, setVals] = useState<Record<string, string>>({}); const [err, setErr] = useState<string | null>(null); const [stepUp, setStepUp] = useState(false);
  const go = useGo();
  const need = missing(act.inputs ?? [], vals);
  async function run() {
    setBusy(true); setErr(null);
    const r = await staffApi.act(path, act.action, actFields(act, vals), fileOf(act, vals));
    setBusy(false);
    if (!r.ok) { setErr(r.error); setStepUp(r.code === 'step_up'); return; }
    success(); setOpen(false); setVals({}); onDone(act.done ?? r.data.message);
    if (act.go && r.data.path) go(r.data.path);   // the page the action made, or the new address of a search form
    if (r.data.url) Linking.openURL(r.data.url).catch(() => {});   // the phone's browser or phone app, never a web view
  }
  const sure = () => {
    if (act.confirm) { Alert.alert(act.label, act.confirm, [{ text: 'Cancel', style: 'cancel' }, { text: act.label, onPress: () => { void run(); } }]); return; }
    return run();
  };
  const press = () => (act.inputs?.length ? setOpen(true) : sure());
  const again = stepUp ? <Button kind="quiet" title="Sign in again" onPress={startStaffSignIn} /> : null;
  return (
    <View style={{ gap: 4, flexGrow: 1, flexBasis: act.label.length > 24 ? '100%' : 140 }}>
      <Button title={openLabel(act)} kind={act.quiet ? 'quiet' : 'primary'} busy={busy && !open} onPress={press} />
      {err && !open ? <><Note kind="bad">{err}</Note>{again}</> : null}
      <Sheet open={open} onClose={() => { setOpen(false); setErr(null); }} title={openLabel(act)}>
        {(act.inputs ?? []).map((f) => <FieldInput key={f.name} f={f} value={vals[f.name] ?? f.value ?? (f.kind === 'check' ? 'false' : '')} onChange={(v) => setVals((s) => ({ ...s, [f.name]: v }))} />)}
        {need.length ? <Note kind="warn">{`Still needed: ${need.join(', ')}.`}</Note> : null}
        {err ? <Note kind="bad">{err}</Note> : null}
        {again}
        <Button title={act.label} busy={busy} disabled={need.length > 0} onPress={sure} />
      </Sheet>
    </View>
  );
}
