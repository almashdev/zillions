import { useState } from 'react';
import { Linking, View } from 'react-native';
import type { InvestorHome as Home, LibraryItem } from '../portal-api';
import { openFile, portal } from '../portal-session';
import { Loaded, longDay, PullList } from '../portal-ui';
import { Button, Card, Note, P } from '../ui';
import { space } from '../theme';
import { InvestorSignIn } from './InvestorSignIn';
import { useInvestorHome } from './InvestorHome';

const size = (n: number | null | undefined) => (!n ? '' : n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
/** Open a library document: a PDF through a private link that works for 5 minutes, a deck through its own link. */
export async function openDoc(i: Pick<LibraryItem, 'id' | 'title' | 'version' | 'file_kind'>): Promise<string | null> {
  const r = await portal.investorOpen(i.id);
  if (!r.ok) return r.error;
  if (r.data.kind === 'link') { Linking.openURL(r.data.url).catch(() => {}); return null; }
  return openFile({ url: r.data.url }, `${i.title}-v${i.version}.pdf`);
}

/** One document; its section stands above it only when it says more than the title does. */
const Doc = ({ doc: i, section, open }: { doc: LibraryItem; section: string; open: () => Promise<void> }) => (
  <View style={{ gap: space.s, paddingBottom: space.s }}>
    {section !== i.title ? <P quiet>{section}</P> : null}
    <P bold>{i.title}</P>
    <P quiet>Version {i.version}, updated {longDay(i.updated_on)}{i.size_bytes ? `, ${size(i.size_bytes)}` : ''}</P>
    <Button kind="quiet" title={i.file_kind === 'link' ? 'Open deck' : 'Open PDF'} onPress={open} />
  </View>
);

export function DocRows({ library, limit }: { library: Home['library']; limit?: number }) {
  const [problem, setProblem] = useState<string | null>(null);
  const kinds = library.kinds.filter((k) => k.items.length > 0);
  if (!kinds.length) return <P quiet>The documents are being prepared. Each one is emailed to you as it is added.</P>;
  let left = limit ?? Infinity;
  return (
    <>
      {problem ? <Note kind="bad">{problem}</Note> : null}
      {kinds.map((k) => {
        if (left <= 0) return null;
        const items = k.items.slice(0, left); left -= items.length;
        return items.map((i) => <Doc key={i.id} doc={i} section={k.label} open={async () => setProblem(await openDoc(i))} />);
      })}
    </>
  );
}

type Row = LibraryItem & { section: string };
// Every document at its latest version (site: /investor/documents).
export function InvestorDocuments() {
  const { data, err, load, gone } = useInvestorHome();
  const [problem, setProblem] = useState<string | null>(null);
  if (gone) return <InvestorSignIn />;
  const rows: Row[] | null = data ? data.library.kinds.flatMap((k) => k.items.map((i) => ({ ...i, section: k.label }))) : null;
  return (
    <Loaded ready={!!data} err={err} load={load}>
      <PullList<Row>
        title="Documents" rows={rows} load={load} rowKey={(i) => i.id} match={(i, q) => `${i.title} ${i.section}`.toLowerCase().includes(q)} offline={problem}
        filters={[...new Set(rows?.map((r) => r.section) ?? [])].map((s) => ({ id: s, label: s, keep: (r: Row) => r.section === s }))}
        header={<P quiet>The business plan, the financial forecast, the pitch deck and the feature decks, at their latest version. A PDF opens through a private link that works for 5 minutes.</P>}
        empty={{ title: 'Being prepared', body: 'The documents are being prepared. Each one is emailed to you as it is added.' }}
        render={(i) => <Card><Doc doc={i} section={i.section} open={async () => setProblem(await openDoc(i))} /></Card>} />
    </Loaded>
  );
}
