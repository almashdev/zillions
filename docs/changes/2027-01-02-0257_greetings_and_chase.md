# Print shops are greeted, offers leave two days between them, documents are chased until signed (platform REQ-132, REQ-112, REQ-150, 0257)

- On a holiday every print shop that works with us gets the words of the day by itself: no code, no points, no shop button. Off for one that unsubscribed or texted STOP.
- A customer never gets two emails with offers within two days: holiday greetings, new products, order again, and the form left unfinished. New products and order again wait for their turn.
- A document to sign: a reminder goes out by itself 2, 5 and 10 days after the first email. Four days later the desk gets one To do to call. It closes when the person signs.
- `app._calls_from()` is one fixed moment. 0237 had written its own clock time into it, and the drift check stopped the deploy.

Already in place, looked at in the code: a print shop's own agreement is chased by its steps (0171) and by 0245 when a new version comes. Staff sign before they can work (0053). An investor's agreement is sent by hand: investors are off.

Deposits: Zillions holds no deposit that is given back, so that change of the platform does not apply. Money given back is counted against what came in, once for each reference (0233).

Test: `db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz_greetings_and_chase.sql`

Migration: 0257_greetings_and_chase
