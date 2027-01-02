import { openFile, portal } from '../portal-session';
import { useGo } from '../nav';
import { Loaded, longDay, Msg, Pull, useAct } from '../portal-ui';
import { Button, Card, H1, H2, P } from '../ui';
import { NotMember, useShop } from './ShopHome';

// The partner agreement: read and sign it electronically. It carries the shop's rates as they are today (site: /shop/agreement).
export function ShopAgreement() {
  const go = useGo(); const act = useAct();
  const { data, err, load } = useShop();
  if (data && !data.home) return <NotMember email={data.email} />;
  const signed = data?.home?.shop.agreement_signed_at, wait = data?.home?.agreement?.waiting, changes = data?.home?.changes ?? [];
  return (
    <Loaded ready={!!data} err={err} load={load}>
      <Pull onRefresh={load}>
        <H1>Partner agreement</H1>
        <P quiet>What we each do, how you are paid, quality and reprints, and how either side ends it.</P>
        {changes.length ? <Card><H2>What changes</H2>{changes.map((t) => <P key={t}>{t}</P>)}</Card> : null}
        <Card>
          <H2>{wait ? 'A new version to sign' : signed ? 'Signed' : 'Ready to sign'}</H2>
          {wait ? <><P bold>{wait.late ? `It was due on ${longDay(wait.sign_by)}.` : `Please sign by ${longDay(wait.sign_by)}.`}</P><P>{wait.why}</P><P>The new agreement starts on the day you sign. Until then the one you signed holds, and your jobs go on.</P></> : null}
          <P>{signed ? `${wait ? 'You signed the last one' : 'Signed'} on ${longDay(signed)}.${wait ? '' : ' Changed your rates? Sign again so the agreement shows them.'}` : 'Check your rates in Profile and rates first: they are written into the agreement.'}</P>
          <Msg m={act.msg} />
          <Button title={signed && !wait ? 'Sign again' : 'Read and sign'} busy={act.busy} onPress={async () => { const r = await act.run(() => portal.agreementStart()); if (r.ok) go(`/shop/agreement/${r.data.token}`); }} />
          {data?.home?.agreement?.signed?.document_id ? <Button kind="quiet" title="See the signed copy" onPress={async () => { const e = await openFile(portal.shopAgreement(), 'agreement.pdf'); if (e) act.setMsg({ kind: 'bad', text: e }); }} /> : null}
        </Card>
      </Pull>
    </Loaded>
  );
}
