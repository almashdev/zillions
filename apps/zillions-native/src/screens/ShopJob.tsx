import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { money } from '../api';
import type { ShopJob as Job } from '../portal-api';
import { openFile, portal, takePhoto } from '../portal-session';
import { JOB_ISSUE, SHOP_JOB_STATUS, METHOD, PO_STATUS, SHOP_NEXT, canPrint, isSourcing, shopIssue } from '../portal-labels';
import { AuthImage, Loaded, longDay, Msg, Pick, Pull, Toggle, useAct, useLoad } from '../portal-ui';
import { Badge, Button, Card, Field, H1, H2, Kicker, Note, P, Pair } from '../ui';
import { space } from '../theme';

const ISSUES: Array<[string, string]> = ['misprint', 'late', 'damaged', 'blanks_short', 'other'].map((k) => [k, JOB_ISSUE[k]!]);
const DONE = ['shipped', 'delivered', 'cancelled'];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// One job for the shop: what to print, the blanks on the way, the approved artwork once the customer signed it, the quality
// check with camera photos, where to ship it, and the next step (site: /shop/jobs/[id]).
export function ShopJob({ id }: { id: string }) {
  const step = useAct(); const issue = useAct(); const file = useAct();
  const fn = useCallback(() => portal.shopJob(id), [id]);
  const { data: j, err, load } = useLoad(fn);
  const [carrier, setCarrier] = useState(''); const [tracking, setTracking] = useState(''); const [checks, setChecks] = useState<string[]>([]);
  const [kind, setKind] = useState('misprint'); const [note, setNote] = useState('');
  const next = j ? SHOP_NEXT[j.status] : undefined; const done = j ? DONE.includes(j.status) : false;
  const t = j?.ship_to;
  async function download(which: 'proof' | 'design' | 'render', name: string) { const e = await openFile(portal.shopFile(id, which), name); file.setMsg(e ? { kind: 'bad', text: e } : null); }
  async function run(b: Parameters<typeof portal.shopAct>[1], a: ReturnType<typeof useAct>) { const r = await a.run(() => portal.shopAct(id, b)); if (r.ok) load(); }
  return (
    <Loaded ready={!!j} err={err} load={load}>
      <Pull wide onRefresh={load}>
        {j ? (
          <>
            <Kicker>{SHOP_JOB_STATUS[j.status] ?? j.status}{canPrint(j) ? ', ready to print' : ''}</Kicker>
            <H1>{j.reprint ? 'Reprint' : 'Job'} {j.number}</H1>
            <P>{j.item}</P>
            {j.issue && !isSourcing(j.issue) ? <Card><Note kind="warn">{shopIssue(j.issue)}</Note><P>{j.issue_note} Our production team is on it.</P></Card> : null}
            <Pair>
              <>
                <Card>
                  <H2>What to print</H2>
                  <P>Product: {j.product_name}, {j.color}{'\n'}Method: {METHOD[j.print_method] ?? j.print_method}{'\n'}Locations: {j.locations.map((l) => l.replace(/_/g, ' ')).join(', ')}{'\n'}Sizes: {j.sizes.map((z) => `${z.size} ${z.qty}`).join(', ')}{'\n'}Pieces: {j.quantity}{'\n'}Print by: {longDay(j.print_due)}{'\n'}Ship by: {longDay(j.ship_due)}</P>
                  {j.ready_to_print ? (
                    <>
                      {j.proof ? <Button kind="quiet" title={`Approved proof ${j.proof.version}`} onPress={() => download('proof', `proof-${j.number}`)} /> : null}
                      {j.design_key ? <Button kind="quiet" title="Artwork file" onPress={() => download('design', `artwork-${j.number}`)} /> : null}
                      {j.render_key ? <Button kind="quiet" title="Mock-up" onPress={() => download('render', `mockup-${j.number}`)} /> : null}
                      <Msg m={file.msg} />
                    </>
                  ) : <P quiet>The artwork files appear here once the customer approves the proof. Do not print before then.</P>}
                </Card>
                <Card>
                  <H2>Blanks</H2>
                  {j.blanks ? (
                    <>
                      <P bold>Purchase order {j.blanks.po_number}</P><Badge>{PO_STATUS[j.blanks.status] ?? j.blanks.status}</Badge>
                      <P>{j.blanks.expected_on ? `Arriving ${longDay(j.blanks.expected_on)}.` : 'No arrival date yet.'}{j.blanks.tracking ? ` Tracking ${j.blanks.carrier ?? ''} ${j.blanks.tracking}.` : ''}</P>
                      {j.blanks.lines.map((l, i) => <P key={i} quiet>{l.qty} x {l.style} {l.color}, size {l.size}</P>)}
                      <P quiet>Count them on arrival. Short, wrong or damaged? Report it below the same day.</P>
                    </>
                  ) : <P quiet>We are sourcing the blanks. You get an email when they ship.</P>}
                </Card>
                {j.qc?.enabled && j.status !== 'cancelled' ? <QcCard job={j} upload={!['delivered', 'cancelled'].includes(j.status)} reload={load} /> : null}
              </>
              <>
                {t ? <Card><H2>Ship to</H2><P>{[t.name, t.line1, t.line2, t.city, t.province, t.postal_code].filter(Boolean).join(', ')}</P><P quiet>Plain packaging: no flyers, prices or other branding in the box.</P></Card> : null}
                <Card><H2>History</H2>{(j.events ?? []).filter((e) => !(e.kind.startsWith('issue:') && isSourcing(e.kind.slice(6)))).map((e, i) => <P key={i} quiet>{longDay(e.at)} {e.kind.replace(/[_:]/g, ' ')}{e.note ? `: ${e.note}` : ''}</P>)}</Card>
                <Card>
                  <H2>You are paid</H2>
                  <H1>{money(j.payout_cents)}</H1>
                  {j.white_label && j.revenue_cents !== undefined ? <P quiet>Your store sold it for {money(j.revenue_cents)}. Blanks {money(j.blanks_cost_cents ?? 0)}. Platform fee {money(j.platform_fee_cents ?? 0)}.</P> : null}
                  <P quiet>Scheduled when you mark it shipped.</P>
                </Card>
                {!done && next ? (
                  <Card>
                    <H2>Next step</H2>
                    {next.to === 'printed' && j.qc?.enabled && !j.qc.checked_at ? (
                      <View style={{ gap: space.xs }}><P>Quality check</P>{j.qc.checks.map((c) => <Toggle key={c.code} label={cap(c.label)} value={checks.includes(c.code)} onChange={(v) => setChecks((x) => (v ? [...x, c.code] : x.filter((y) => y !== c.code)))} />)}</View>
                    ) : null}
                    {next.to === 'shipped' ? <><Field label="Carrier" value={carrier} onChangeText={setCarrier} /><Field label="Tracking number" value={tracking} onChangeText={setTracking} autoCapitalize="characters" /></> : null}
                    <Msg m={step.msg} />
                    <Button title={next.label} busy={step.busy} onPress={() => run({ step: next.to, carrier, tracking, checks }, step)} />
                  </Card>
                ) : null}
                {j.status === 'shipped' ? <Card><H2>Delivered?</H2><Msg m={step.msg} /><Button kind="quiet" title="Mark delivered" busy={step.busy} onPress={() => run({ step: 'delivered' }, step)} /></Card> : null}
                {!done ? (
                  <Card>
                    <H2>Report a problem</H2>
                    <Pick label="What went wrong" value={kind} options={ISSUES} onChange={setKind} />
                    <Field label="Details (and a new date if late)" value={note} onChangeText={setNote} multiline maxLength={2000} style={{ minHeight: 96 }} />
                    <Msg m={issue.msg} />
                    <Button kind="quiet" title="Send to Zillions" busy={issue.busy} onPress={async () => { await run({ step: 'issue', kind, note }, issue); setNote(''); }} />
                  </Card>
                ) : null}
              </>
            </Pair>
          </>
        ) : null}
      </Pull>
    </Loaded>
  );
}

// The quality check: each photo with the step it comes before, the photo once added, and a camera button per photo.
function QcCard({ job, upload, reload }: { job: Job; upload: boolean; reload: () => void }) {
  const act = useAct(); const [shown, setShown] = useState<string | null>(null); const qc = job.qc!;
  async function add(shot: string) {
    const r = await takePhoto();
    if (r.problem) { act.setMsg({ kind: 'bad', text: r.problem }); return; }
    if (!r.upload) return;
    const x = await act.run(() => portal.shopQc(job.id, shot, r.upload!));
    if (x.ok) reload();
  }
  return (
    <Card>
      <H2>Quality check</H2>
      <P quiet>Photos of every job keep reprints rare and settle questions fast. Add each one before the step it is for.</P>
      {qc.shots.map((s) => (
        <View key={s.code} style={{ gap: space.s }}>
          <P>{cap(s.label)}, before {(SHOP_JOB_STATUS[s.before] ?? s.before).toLowerCase()}. {s.photo_id ? '' : 'Not added yet.'}</P>
          {s.photo_id ? <><Button kind="quiet" title={shown === s.photo_id ? 'Hide the photo' : 'See the photo'} onPress={() => setShown(shown === s.photo_id ? null : s.photo_id)} />{shown === s.photo_id ? <AuthImage file={portal.qcPhoto(s.photo_id)} alt={`Quality check photo: ${s.label}`} /> : null}</> : null}
          {upload ? <Button kind="quiet" title={s.photo_id ? 'Replace photo' : 'Add photo'} busy={act.busy} onPress={() => add(s.code)} /> : null}
        </View>
      ))}
      <Msg m={act.msg} />
      <P quiet>{qc.checked_at ? 'Checks ticked when the job was printed.' : `When you mark it printed, tick: ${qc.checks.map((c) => c.label).join('; ')}.`}</P>
    </Card>
  );
}
