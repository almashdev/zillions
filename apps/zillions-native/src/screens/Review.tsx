import { useState } from 'react';
import { shop, useLoad } from '../shop-session';
import { useGo } from '../nav';
import { Choices, Loaded, useSend } from '../shop-ui';
import { Button, Card, Field, H1, Kicker, P, Screen, Said } from '../ui';

// The site's /review/[token]: reached from the "delivered" email. The link holds the order's own token. Only a delivered
// order can be reviewed, once.
export function Review({ token }: { token: string }) {
  const go = useGo();
  const { data, err, busy, reload } = useLoad(() => shop.review(token), [token]);
  const [rating, setRating] = useState(0); const [comment, setComment] = useState(''); const [sent, setSent] = useState<number | null>(null);
  const send = useSend();
  const given = sent ?? data?.rating ?? null;
  return (
    <Loaded busy={busy} err={err} hasData={!!data} retry={reload}>
      {data ? (
        <Screen>
          <Kicker>Order {data.number}</Kicker>
          <H1>How did we do?</H1>
          {given ? <P>Thank you. You gave order {data.number} {given} of 5 stars. Our team has your review.</P>
            : !data.delivered ? <P>You can review this order once it is delivered. We email you then.</P>
            : (
              <Card>
                <Choices label="Your rating" options={[1, 2, 3, 4, 5].map((n) => ({ value: n, label: `${n} ${n === 1 ? 'star' : 'stars'}` }))} value={rating} onChange={setRating} />
                <Field label="Your review, if you like (up to 2,000 characters)" value={comment} onChangeText={setComment} multiline maxLength={2000} style={{ minHeight: 120, textAlignVertical: 'top' }} />
                {send.msg ? <Said ok={send.msg.kind === 'ok'}>{send.msg.text}</Said> : null}
                <Button kind="accent" title="Send my review" busy={send.busy} onPress={() => { if (!rating) { send.setMsg({ kind: 'bad', text: 'Choose a rating from 1 to 5 stars.' }); return; } void send.run(() => shop.reviewSend(token, rating, comment), () => setSent(rating)); }} />
              </Card>
            )}
          <Button kind="quiet" title="Back to your order" onPress={() => go(`/order/${token}`)} />
        </Screen>
      ) : null}
    </Loaded>
  );
}
