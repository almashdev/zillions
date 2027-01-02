import { useState } from 'react';
import { Linking, Platform, View, Text } from 'react-native';
import { BugReport } from '@almash/kit/native-app/BugReport';
import { LiveMap } from '@almash/kit/native-app/LiveMap';
import { blockKeys, deskAddress, emptyWords, matches, plainDates, startCase, type DAct, type DBlock, type DLink, type DRow, type Tone } from '../desk';
import { Badge, Button, Card, Chips, Cols, Empty, Field, H2, Note, P, Row, useTheme } from '../ui';
import { font, HIT, space, type } from '../theme';
import { useFrame } from '../frame';
import { useGo } from '../nav';
import { ActButton } from './ActButton';
import { Blocks as Page, Table } from '../screens/Page';
import { BUILD, SITE } from '../net-session';
import { openStaffFile, staffApi } from '../staff-session';
import { sendBug, uploads } from '../uploads';

// Draws the blocks a staff page is made of, with the kit's rows, cards, buttons and sheet only.
const BUGS = '/staff/bug-reports';
let about = '/staff';
/** The page a bug report is about: the last one that is not a bug report itself. */
export const onPage = (path: string) => { if (!path.startsWith(BUGS)) about = path; };
/** The map's own question every few seconds. A status it knows: 401 signed out, 403 no longer allowed, else not now. */
const askMap = async (query: string) => { const r = await staffApi.liveMap(query); return r.ok ? { status: 200, body: r.data } : { status: r.code === 'auth' ? 401 : r.code === 'suspended' ? 403 : 503, body: { error: r.error } }; };
type Ctx = { path: string; done: (message: string) => void; search: string; /** the page has its own search field */ hasSearch: boolean; inCard?: boolean };
const acts = { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: space.s } as const;
const kind = (t: Tone | undefined): 'ok' | 'warn' | 'bad' | 'accent' => t ?? 'accent';

function RowView({ r, ctx }: { r: DRow; ctx: Ctx }) {
  const go = useGo();
  return (
    <View>
      <Row image={r.image} title={startCase(plainDates(r.title))} detail={r.detail && plainDates(r.detail)} trailing={r.trailing && plainDates(r.trailing)} badge={r.badge ? <Badge kind={kind(r.badge.tone)}>{r.badge.text}</Badge> : undefined} onPress={r.path ? () => go(r.path!) : undefined} />
      {r.acts?.length ? <View style={[acts, { paddingVertical: space.s }]}>{r.acts.map((a) => <ActButton key={a.action + a.label} act={a} path={ctx.path} onDone={ctx.done} />)}</View> : null}
    </View>
  );
}

export function BlockView({ b, ctx }: { b: DBlock; ctx: Ctx }) {
  const go = useGo(); const { c } = useTheme(); const { max, grow } = useFrame(); const [q, setQ] = useState('');
  switch (b.t) {
    case 'search':
      return <SearchBox b={b} />;
    case 'tiles':
      return (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
          {b.items.map((t) => (
            // a tile is as wide as its figure: with large words an amount takes a row of its own
            <View key={t.k} style={{ flexBasis: Math.max(150, 40 + t.v.length * (t.v.length > 8 ? 11 : 15.5) * Math.min(grow, 1.6)), flexGrow: 1 }}>
              <Card fill={!t.path} label={`${t.k}: ${t.v}`} onPress={t.path ? () => go(t.path!) : undefined}>
                <Text style={{ color: t.warn ? c.bad : c.text2, fontSize: type.small, fontFamily: font.sub, letterSpacing: 0.6, textTransform: 'uppercase' }}>{t.k}</Text>
                <Text style={{ color: t.warn ? c.bad : c.text, fontSize: t.v.length > 8 ? type.h2 : 34, lineHeight: 38, fontFamily: font.display, letterSpacing: 1 }}>{t.v}</Text>
                {t.sub ? <Text style={{ color: c.text2, fontSize: type.small, fontFamily: font.body }}>{t.sub}</Text> : null}
              </Card>
            </View>
          ))}
        </View>
      );
    case 'card': {
      const keys = blockKeys(b.blocks);
      return <Card><View style={{ gap: space.m }}><H2>{b.title}</H2>{b.blocks.map((x, i) => <BlockView key={keys[i]} b={x} ctx={{ ...ctx, inCard: true }} />)}</View></Card>;
    }
    case 'text':
      return <View style={{ maxWidth: max }}>{b.tone ? <Note kind={b.tone === 'accent' ? 'ok' : b.tone}>{plainDates(b.text)}</Note> : <P quiet={b.quiet}>{plainDates(b.text)}</P>}</View>;
    case 'page':
      return <View style={{ maxWidth: max }}><Page blocks={b.blocks} /></View>;
    case 'kv':
      return <View style={{ maxWidth: max }}>{b.rows.map(([k, value]) => { const v = plainDates(value?.trim() || 'None'), side = v.length <= 24 && !v.includes('\n') && (k ?? '').length <= 30; return <Row key={`${k}${v}`} title={startCase(plainDates(k ?? ''))} detail={side ? undefined : v} trailing={side ? v : undefined} />; })}</View>;
    case 'list': {
      const rows = (b.search ? ctx.search : q) ? b.rows.filter((r) => matches(r, ctx.search || q)) : b.rows;
      return (
        <View style={{ gap: space.s }}>
          {b.title ? <H2>{b.title}</H2> : null}
          {b.filters?.length ? <Chips label="Show" options={b.filters.map((f) => ({ value: f.path, label: startCase(f.label) }))} value={b.filters.find((f) => f.on)?.path} onChange={go} /> : null}
          {b.rows.length > 8 && !b.search && !ctx.hasSearch ? <Field label="Search" value={q} onChangeText={setQ} autoCapitalize="none" /> : null}
          {rows.length === 0 ? <Nothing words={b.rows.length ? 'No match' : b.empty} /> : <Cols one={ctx.inCard} items={rows} gap={0} id={(r) => r.id} render={(r) => <RowView r={r} ctx={ctx} />} />}
        </View>
      );
    }
    case 'form':
      return ctx.inCard && !b.title ? <InlineForm act={b.act} ctx={ctx} /> : <Card><View style={{ gap: space.m }}>{b.title ? <H2>{b.title}</H2> : null}<InlineForm act={b.act} ctx={ctx} /></View></Card>;
    case 'buttons':
      return <View style={acts}>{b.acts.map((a) => <ActButton key={a.action + a.label} act={a} path={ctx.path} onDone={ctx.done} />)}</View>;
    case 'links':
      return <View style={acts}>{b.items.map((l) => <LinkButton key={l.label + (l.file ?? '') + JSON.stringify(l.query ?? {})} l={l} />)}</View>;
    case 'table':
      return <Table b={{ t: 'table', head: b.head, rows: b.rows.map((r) => r.map((v, j) => (j ? plainDates(v ?? '') : startCase(plainDates(v ?? ''))))) }} />;
    case 'map':
      return <LiveMap site={SITE} data={b.data} ask={askMap} area="Ontario" onOpen={go} words={{ lead: 'Lead', order: 'Order' }} />;
    case 'bug':
      return <View style={{ maxWidth: max }}><BugReport portal="staff" page={about} send={sendBug} uploads={uploads} context={{ app: `build ${BUILD}`, phone: `${Platform.OS} ${Platform.Version}` }} onMine={() => go(BUGS)} mineHref={BUGS} /></View>;
    case 'thread':
      return (
        <View style={{ gap: space.s }}>
          {b.title ? <H2>{b.title}</H2> : null}
          {b.lines.map((l, i) => (
            <View key={i} style={{ alignSelf: l.mine ? 'flex-end' : 'flex-start', maxWidth: '85%', minHeight: HIT / 2 }}>
              <Card><Text style={{ color: c.text2, fontSize: type.small, fontFamily: font.bodyBold }}>{l.who}  {l.at}</Text><P>{l.text}</P></Card>
            </View>
          ))}
          {b.reply ? <InlineForm act={b.reply} ctx={ctx} /> : null}
        </View>
      );
  }
}

function Nothing({ words }: { words: string }) {
  const e = emptyWords(words);
  return e.title ? <Empty title={e.title} body={e.body} /> : e.body ? <P quiet>{e.body}</P> : null;
}

/** A search the server runs (the site's search form): it opens the same page with what was typed. */
function SearchBox({ b }: { b: Extract<DBlock, { t: 'search' }> }) {
  const go = useGo(); const [q, setQ] = useState(b.value);
  const run = () => go(deskAddress(b.path, q.trim() ? { [b.param]: q.trim() } : {}));
  return <View style={{ gap: space.s }}><Field label={b.label} value={q} onChangeText={setQ} autoCapitalize="none" autoCorrect={false} returnKeyType="search" onSubmitEditing={run} /><Button kind="quiet" title="Search" onPress={run} /></View>;
}

/** A link of a page: a screen of the app, or a file (downloaded with the staff token, then the share sheet). */
function LinkButton({ l }: { l: DLink }) {
  const go = useGo(); const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  const press = async () => {
    if (l.url) { setErr(null); await Linking.openURL(l.url).catch(() => setErr('This phone has no app that opens this link.')); return; }   // a web page, or the calendar app
    if (!l.file) { if (l.path) go(l.path); return; }
    setBusy(true); setErr(null);
    setErr(await openStaffFile(l));
    setBusy(false);
  };
  return <View style={{ gap: 4, flexGrow: 1, flexBasis: l.label.length > 24 ? '100%' : 140 }}><Button kind="quiet" title={l.label} busy={busy} onPress={press} />{err ? <Note kind="bad">{err}</Note> : null}</View>;
}

/** A form in the page: one button opens the action's sheet with its fields (one code path for every form). In a row, because
 *  the button's basis is a width: straight in a column it would be 140 points tall. */
function InlineForm({ act, ctx }: { act: DAct; ctx: Ctx }) { return <View style={acts}><ActButton act={act} path={ctx.path} onDone={ctx.done} /></View>; }
