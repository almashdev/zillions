# 0211: the emails that follow up

Each one is raised by the moment it is about, and once.

| Moment | Who hears it | Where it is set |
| --- | --- | --- |
| A new email to our address, or an address left in the chat | They hear that it arrived, once a day | |
| A form left unfinished for an hour | One email with the link, to a person who agreed to news and offers | Settings, leads: finish on, finish minutes |
| Staff press Ask for details or Decline on a lead | The person, with the words staff wrote | |
| Money still owed on day 5, 10, 20 and 30; an order never paid on the first of these days only | The customer; not while they say it was sent or a problem is open | Settings, orders: owed remind days |
| Every morning at 9 while money is owed for more than two days (an order never paid only when the customer says it was sent) | Finance and Admins | |
| 60 days after a delivery, with no newer order | One email to order again, to a person who agreed to news and offers | Settings, orders: order again days (0 switches it off) |
| A hot lead is on the site now | Its owner, else Sales and Admins | Settings, leads: hot repeat hours |
| Nobody took a lead | Sales, Support and Admins again, every hour by day, five times | Settings, leads: repeat minutes, repeat times |
| A lead was taken and not answered for a day | A To do for its owner | Settings, leads: waiting hours |
| Monday morning | A print shop with open jobs or jobs shipped last week | |

- Why no email went out about unfinished forms: 0127 set `finish_on` to 0 inside `app.lead_opt` and the tick dropped the list that `app.lead_follow` returns. The owner had not asked for that; he asked for the same system as the reference platform. Forms typed before this release carry `finish = false`, so nobody is written to about an old one.
- The two commercial emails use one rule, `app.offer_may`: consent, no STOP, a full mailing address in Settings (a postal code), the switch of Holiday greetings, and not a customer who hears only from a person. Until the address in Settings is complete, neither goes out.
- Staff email the customer from the order page (every role that opens it) and the customer page (Sales, Support, Admin), on the website and in the app. An email or text typed by staff that carries somebody else's email address or phone number is refused, and the page says what to take out. Phone numbers are looked at only once our own stands in Settings, texts: our number.
- A receipt says how it was paid. New terms can name the day they start.
- Migrations: 0211, and 0212 for the guides.
- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzz_follow_ups.sql

REQ-053, platform REQ-150.
