import { useState } from 'react';
import { Alert, Linking, View } from 'react-native';
import { actFields, fileOf, missing, openLabel, type DAct } from '../desk';
import { useGo } from '../nav';
import { Button, Note, Sheet, success } from '../ui';
import { staffApi, startStaffSignIn } from '../staff-session';
import { sendFile } from '../uploads';
import { FormVoice } from '@almash/kit/native-app/voice-slot';
import { FieldInput } from './Fields';

/** One door action. No inputs: it runs on a tap (after a confirm when the server asks for one). Inputs: a sheet opens with
 *  the fields; what is missing is listed beside the send button, and what was typed stays when the database refuses. */
export function ActButton({ act, path, onDone }: { act: DAct; path: string; onDone: (message: string) => void }) {
  const [open, setOpen] = useState(false); const [busy, setBusy] = useState(false);
  const [vals, setVals] = useState<Record<string, string>>({}); const [err, setErr] = useState<string | null>(null); const [look, setLook] = useState<string | null>(null); const [stepUp, setStepUp] = useState(false);
  const go = useGo();
  const need = missing(act.inputs ?? [], vals);
  async function run() {
    const file = fileOf(act, vals);
    if (act.action === 'proof_upload' && file) {   // a proof goes behind the person; the line over every screen says how it is going
      const f = actFields(act, vals), problem = await sendFile(file, { group: `proof:${f.order_id}`, sender: 'proof', args: { ...f, path, action: act.action, file_name: file.name }, mb: 25 });
      if (problem) { setErr(problem); return; }
      success(); setOpen(false); setVals({}); onDone('The proof is on its way to the customer. You can carry on.');
      return;
    }
    setBusy(true); setErr(null); setLook(null);
    const r = await staffApi.act(path, act.action, actFields(act, vals), file);
    setBusy(false);
    if (!r.ok) { setErr(r.error); setStepUp(r.code === 'step_up'); return; }
    if (r.data.look) { setLook(r.data.message); return; }   // nothing is saved yet: the sheet stays open with what was typed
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
      <Sheet open={open} onClose={() => { setOpen(false); setErr(null); setLook(null); }} title={openLabel(act)}>
        <FormVoice fields={(act.inputs ?? []).map((f) => ({ ...f, id: f.name }))} values={{ ...Object.fromEntries((act.inputs ?? []).map((f) => [f.name, f.value])), ...vals }} onFill={(got) => setVals((s) => ({ ...s, ...got }))} />
        {(act.inputs ?? []).map((f) => <FieldInput key={f.name} f={f} value={vals[f.name] ?? f.value ?? (f.kind === 'check' ? 'false' : '')} onChange={(v) => setVals((s) => ({ ...s, [f.name]: v }))} />)}
        {need.length ? <Note kind="warn">{`Still needed: ${need.join(', ')}.`}</Note> : null}
        {look ? <Note kind="ok">{look}</Note> : null}
        {err ? <Note kind="bad">{err}</Note> : null}
        {again}
        <Button title={act.label} busy={busy} disabled={need.length > 0} onPress={sure} />
      </Sheet>
    </View>
  );
}
