import { useState } from 'react';
import { Button, Field, H1, Note, P, Screen, Skeleton } from '../ui';
import { staffApi, startStaffSignIn, useStaffState } from '../staff-session';

/** /staff-restore (src/app/staff-restore/page.tsx): a paused staff member says why they were away and asks for access back.
 *  The app staff token names who asks (POST /staff/restore); the words are the site's. */
export function StaffRestoreForm() {
  const [note, setNote] = useState(''); const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null); const [err, setErr] = useState<string | null>(null);
  const short = note.trim().length < 5;
  async function send() {
    setBusy(true); setErr(null);
    const r = await staffApi.restore(note.trim());
    setBusy(false);
    if (r.ok) setDone(r.data.message); else setErr(r.error);
  }
  return (
    <>
      <P>Staff access pauses after several days without opening the portal, so an unused account cannot be misused.</P>
      <P>Say in a few words why you were away. An Admin restores your access and you get an email.</P>
      <Field label="Why you were away" value={note} onChangeText={setNote} multiline maxLength={500} />
      {short && !done ? <Note kind="warn">Still needed: Why you were away.</Note> : null}
      {done ? <Note kind="ok">{done}</Note> : null}
      {err ? <Note kind="bad">{err}</Note> : null}
      <Button title="Ask for access back" busy={busy} disabled={short || busy || !!done} onPress={send} />
    </>
  );
}

export function StaffRestore() {
  const { ready, paused } = useStaffState();
  if (!ready) return <Screen><Skeleton rows={3} /></Screen>;
  return (
    <Screen>
      <H1>Your access is paused</H1>
      {paused ? <StaffRestoreForm /> : (
        <>
          <P>Sign in first, so we know who is asking. If your access is paused, this page opens again by itself.</P>
          <Button title="Sign in" onPress={startStaffSignIn} />
        </>
      )}
    </Screen>
  );
}
