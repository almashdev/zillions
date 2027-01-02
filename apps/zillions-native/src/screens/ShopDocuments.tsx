import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { pickedOf } from '../desk';
import { UploadInput } from '../desk/Upload';
import type { ShopPaper } from '../portal-api';
import { openFile, portal } from '../portal-session';
import { Loaded, longDay, Msg, Pick, Pull, useAct, useLoad } from '../portal-ui';
import { Badge, Button, Card, Field, H1, H2, P } from '../ui';
import { space } from '../theme';
import { NotMember } from './ShopHome';

const KIND = { asked: 'warn', review: 'accent', approved: 'ok', returned: 'bad', replaced: 'accent', ended: 'bad' } as const;
const FILE = { name: 'file', label: 'PDF, PNG or JPEG, 20 MB at most', kind: 'file' as const, required: true };
const waits = (d: ShopPaper) => d.status === 'asked' || d.status === 'returned' || d.status === 'ended';

function SendPaper({ paper, kinds, done }: { paper?: ShopPaper; kinds: Record<string, string>; done: () => void }) {
  const act = useAct();
  const [file, setFile] = useState(''), [kind, setKind] = useState(paper?.kind ?? 'insurance'), [title, setTitle] = useState(''), [ends, setEnds] = useState('');
  async function send() {
    const f = pickedOf(file);
    if (!f) { act.setMsg({ kind: 'bad', text: 'Choose a file first.' }); return; }
    const r = await act.run(() => portal.sendPaper({ kind, title: paper?.title ?? title, expires_on: ends }, f), (d) => d.message);
    if (r.ok) { setFile(''); setTitle(''); setEnds(''); done(); }
  }
  return (
    <View style={{ gap: space.s }}>
      {paper ? null : <Pick label="What it is" value={kind} options={Object.entries(kinds)} onChange={setKind} />}
      {!paper && kind === 'other' ? <Field label="Its name" value={title} onChangeText={setTitle} maxLength={120} /> : null}
      <Field label={kind === 'insurance' ? 'Ends on' : 'Ends on (if it has an end)'} value={ends} onChangeText={setEnds} placeholder="YYYY-MM-DD" keyboardType="numbers-and-punctuation" autoCapitalize="none" />
      <UploadInput f={FILE} label={FILE.label} value={file} onChange={setFile} />
      <Msg m={act.msg} />
      <Button title="Send it" busy={act.busy} onPress={send} />
    </View>
  );
}

// The papers of the shop: what we asked for, what we are checking, and what is approved until when (site: /shop/documents).
export function ShopDocuments() {
  const look = useAct();
  const fn = useCallback(() => portal.shopPapers(), []);
  const { data, err, load } = useLoad(fn);
  if (err?.code === 'refused') return <NotMember email="" />;
  return (
    <Loaded ready={!!data} err={err} load={load}>
      <Pull onRefresh={load}>
        <H1>Documents</H1>
        <P quiet>Insurance, tax form and other papers. Only your shop and our team see them.</P>
        <Msg m={look.msg} />
        {data && data.items.length === 0 ? <P>Nothing here yet. We email you when we need a document.</P> : null}
        {data?.items.map((d) => (
          <Card key={d.id}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.s }}><P bold>{d.title}</P><Badge kind={KIND[d.status]}>{d.words}</Badge></View>
            {d.status === 'asked' && d.note ? <P>{d.note}</P> : null}
            {d.status === 'returned' ? <P>What to change: {d.reason}</P> : null}
            {d.expires_on ? <P quiet>{d.status === 'ended' ? 'Ended' : 'Ends'} on {longDay(d.expires_on)}.</P> : null}
            {d.file ? <Button kind="quiet" title="See the file" onPress={async () => { const e = await openFile(portal.shopPaper(d.id), d.filename ?? 'document'); look.setMsg(e ? { kind: 'bad', text: e } : null); }} /> : null}
            {waits(d) && data.owner ? <SendPaper paper={d} kinds={data.kinds} done={load} /> : null}
          </Card>))}
        {data?.owner ? <Card><H2>Send a document</H2><SendPaper kinds={data.kinds} done={load} /></Card> : data ? <P>The owner of the shop sends documents.</P> : null}
      </Pull>
    </Loaded>
  );
}
