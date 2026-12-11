import { portal } from '../portal-session';
import { useGo } from '../nav';
import { Loaded, longDay, Msg, Pull, useAct } from '../portal-ui';
import { Button, Card, H1, H2, P } from '../ui';
import { NotMember, useShop } from './ShopHome';

// The partner agreement: read and sign it electronically. It carries the shop's rates as they are today (site: /shop/agreement).
export function ShopAgreement() {
  const go = useGo(); const act = useAct();
  const { data, err, load } = useShop();
  if (data && !data.home) return <NotMember email={data.email} />;
  const signed = data?.home?.shop.agreement_signed_at;
  return (
    <Loaded ready={!!data} err={err} load={load}>
      <Pull onRefresh={load}>
        <H1>Partner agreement</H1>
        <P quiet>What we each do, how you are paid, quality and reprints, and how either side ends it.</P>
        <Card>
          <H2>{signed ? 'Signed' : 'Ready to sign'}</H2>
          <P>{signed ? `Signed ${longDay(signed)}. The signed copy with its certificate is kept with your shop. Changed your rates? Sign again so the agreement shows them.` : 'Check your rates in Profile and rates first: they are written into the agreement.'}</P>
          <Msg m={act.msg} />
          <Button title={signed ? 'Sign again' : 'Read and sign'} busy={act.busy} onPress={async () => { const r = await act.run(() => portal.agreementStart()); if (r.ok) go(`/shop/agreement/${r.data.token}`); }} />
        </Card>
      </Pull>
    </Loaded>
  );
}
