-- 0118 Card disputes: Airwallex's word for "answer needed" is told to the desk in the desk's own word (src/server/airwallex.ts, kit 0.61.1), and a
-- dispute of a payment that is not ours is left alone, because the Airwallex account is shared with other sites.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;
-- The order a card payment is for, wherever the payment was kept: the payment that settled the order, a payment that was not needed (a second one,
-- a cancelled order, another amount), any payment line of the order, or a card form it was opened with.
create function app.payment_order(p_intent text) returns uuid language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce((select o.id from zil.orders o where o.stripe_payment_intent = p_intent limit 1),
    (select e.order_id from zil.extra_payments e where e.stripe_ref = p_intent),
    (select y.order_id from zil.payments y where y.stripe_ref = p_intent),
    (select f.order_id from zil.card_forms f where f.intent_id = p_intent)) $$;
revoke all on function app.payment_order(text) from public, anon, authenticated;
grant execute on function app.payment_order(text) to service_role;
select pg_temp.patch_fn('app.dispute_order(app.payment_dispute)'::regprocedure, '(d.intent_id is not null and o.stripe_payment_intent = d.intent_id)', 'o.id = app.payment_order(d.intent_id)');
select pg_temp.patch_fn('app.dispute_event(jsonb)'::regprocedure, '  insert into app.payment_dispute (', $n$  if v_payment is null and app.payment_order(p ->> 'intent_id') is null then return; end if;
  insert into app.payment_dispute ($n$);

-- disputes kept before this one, in the desk's words
update app.payment_dispute set status = case status when 'requires_response' then 'needs_response' when 'accepted' then 'lost' else 'won' end, updated_at = now()
 where status in ('requires_response', 'accepted', 'reversed');

-- Four guides for the blog, which was in the menu and empty (REQ-042). They hold no price and no number of days: those are settings, so
-- each guide links to the page that shows today's. An Admin can change or unpublish a post; this file adds each one once.
insert into zil.posts (slug, title, description, body_md, published_at) values
('get-your-artwork-ready-to-print', 'Get Your Artwork Ready to Print', 'The file to send, how large it has to be, and the four checks that save a round of proofs before your custom order is printed.', $post$Most delays on a custom order start with the artwork. Ten minutes with your file before you upload it can save you a second proof.

## Send the file the logo was made in

A vector file (SVG, AI, EPS or PDF) is drawn with lines instead of dots, so it stays sharp at any size. It is the best file for screen printing and embroidery. If a designer made your logo, ask them for it: they almost always have one.

No vector file? Send a PNG at 300 dots an inch at the size it will be printed. A print 10 inches wide needs a picture 3,000 pixels wide. A screenshot, or a logo saved from a website, is usually a few hundred pixels and prints soft.

Our [artwork checklist](/tools/artwork-checklist) reads your file on your own device and tells you how large it can print.

## Four checks before you upload

1. **The background is transparent.** A white box around a logo cannot be seen on a white page, and it prints on a black hoodie.
2. **The colours show on the garment.** Black words disappear on navy. Look at the design on the garment colour in the designer and change the ink if you need to.
3. **Small parts are large enough.** Keep lines and gaps at least 1 point thick for print. For embroidery, keep letters at least a quarter of an inch tall, because thread is thicker than ink.
4. **The words are right.** Read every name, number and date out loud. Then ask someone who did not write them to read them too.

## Turn text into outlines

If your file uses a font we do not have, a computer may replace it with another one. Turning the text into outlines, or shapes, keeps every letter as you drew it. If you do not know how, send a PDF beside your file so we can see what it should look like.

## You still see a proof

Every order gets a proof that shows the artwork, its size and where it sits on the garment. Nothing is printed before you approve it, and you can ask for changes from the same link.

Ready to try it? [Pick a product](/catalog) and place your design on it.$post$, '2026-12-24T15:00:00Z'),
('how-many-shirts-to-order-and-which-sizes', 'How Many Shirts to Order, and in Which Sizes', 'How to count people, collect sizes without a spreadsheet, and use the quantity breaks when you order custom shirts for a team or an event.', $post$The two questions that hold up a group order are how many and which sizes. Neither has to be a guess.

## Collect real sizes when you know the people

For a team, a class or an office, ask. Guessing sizes for people you can reach leaves you with a box of shirts nobody wears.

You do not need a spreadsheet. Put the product in your cart and choose **Collect team sizes**. You get one link to send to everyone. Each person picks a size, and the totals fill in for you. Set a closing date and send one reminder the day before.

## Plan a spread when you do not know the people

For an event with open doors, you cannot ask. Start from what you know:

- Look at a past order. The sizes that ran out and the sizes left over tell you more than any rule.
- Order the most in the middle sizes and fewer at each end, and do not leave the ends out.
- Check the brand's own size chart for the garment you picked. A fitted cut runs smaller than a classic one, so the same crowd needs larger sizes.
- Ask for a few spares in the sizes that went fastest last time.

## Count extras before you order

A second order for three late people costs more per piece than adding them now, because a small quantity has a higher price and screens are set up again. Count new starters, volunteers who confirm late and one or two for photographs or gifts.

## Let the price help you decide

The price per piece falls at set quantities. If you are close to the next step, a few more pieces can cost little. The [price calculator](/tools/price-calculator) shows the price at your quantity and at the next break, with setup included, so you can compare the totals and not only the price each.

Mixed products? A hoodie for staff and a T-shirt for guests can share a design. [Ask for a quote](/quote) and list them together.$post$, '2026-12-24T14:00:00Z'),
('plan-custom-merch-for-an-event-date', 'Plan Custom Merch for an Event Date', 'Work back from the day of your event: delivery, printing, the proof and the decisions to make first, so your merch arrives before you need it.', $post$An event has a date that does not move. The easiest way to plan the merch is to start at that date and walk backwards.

## Start with the day you need it in your hands

That is not the day of the event. You need time to open the boxes, count, sort by size and hand things out. Pick a day at least a week before and call that your delivery day.

## Take off the production time

Each speed in the designer shows an expected delivery range for an order placed today, in business days. Weekends and holidays do not count, so ten business days is two calendar weeks at least. Plan with the later date in the range. The [shipping page](/shipping) lists the speeds.

## Leave time for the proof

We send a proof and print only after you approve it. If three people have to agree, tell them the day it will arrive and decide who has the last word. A proof that waits four days in an inbox moves your delivery by four days.

## Decide these things first

1. **Who it is for.** Staff who wear it all day need something different from guests who take it home.
2. **How many.** A close number is enough to compare prices. See [how many shirts to order](/blog/how-many-shirts-to-order-and-which-sizes).
3. **The artwork.** Sponsor logos arrive last. Ask for them first, and ask for the vector file.
4. **One person who approves.** One name on the order means one answer.

## When the date is close

Choose Rush in the designer: it moves your order forward for a higher decoration price, and the [rush page](/rush-orders) shows what it adds for each product. A design with fewer colours and a garment in a common colour also leave less to go wrong.

If your date is tighter than the rush range, [send us the date](/quote) before you order. A person answers within one business day and tells you honestly if it can be met.$post$, '2026-12-24T13:00:00Z'),
('screen-printing-or-dtf-which-should-you-choose', 'Screen Printing or DTF: Which Should You Choose?', 'Both put your design on a shirt. The number of colours, the number of pieces and the fabric decide which one costs less and wears better.', $post$Screen printing and DTF are the two methods people compare most. Both work on T-shirts and hoodies, and both can look excellent. The right one depends on three things.

## How many colours are in the design

Screen printing pushes ink through a mesh screen, with one screen for each colour. A one-colour logo needs one screen. A photograph cannot be printed this way.

DTF prints the whole picture on a film and presses it onto the fabric. There is no setup for each colour, so photographs, soft shades and gradients are no problem.

## How many pieces you need

Making a screen is work that is done once. Shared over a few shirts it is a large part of the price; over a few hundred it almost disappears. DTF has no screens, so it often wins on small orders and on designs with many colours.

The crossing point is different for each garment and design, so we do not give a rule. The [price calculator](/tools/price-calculator) shows every method for your quantity side by side, with setup included.

## What it is printed on

- **Cotton and cotton blends:** both work well.
- **Polyester and performance fabric:** DTF is the safer choice. The dye in polyester can bleed into screen printing ink.
- **Large solid areas:** a large DTF print can feel heavy, because the film covers the whole shape. Screen printing with soft ink feels lighter.

## How it feels and lasts

Screen printing leaves a thin layer of ink on or in the fabric, and a well-cured print usually lasts as long as the garment. DTF is a thin, flexible film that stretches with the fabric without cracking. Wash both inside out in cold water and keep a hot iron off the print.

## A short answer

Choose screen printing for a bold design with one to four colours and a larger order. Choose DTF for full colour, for small orders and for polyester. Still not sure? The [method picker](/tools/method-picker) asks three questions and names one.$post$, '2026-12-24T12:00:00Z')
on conflict (slug) do nothing;

update app.schema_marker set version = 118, applied_at = now();
