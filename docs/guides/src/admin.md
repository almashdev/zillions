---
title: Zillions admin guide
blurb: Settings, the server and emergency sign-in.
audience: admin
sort: 2
---
## Getting started as an Admin {#getting-started}
> kind: start
> blurb: What only an Admin does.

An Admin has every staff page plus the Admin pages under **More**: Settings, Staff access, Payouts to banks, Rewards, Promos, Terms, Company documents, Search, Server, Self-healing, the Audit log and more. Read the staff guide first: Admins work orders, leads and quotes too.

## Settings and audit log {#settings}
### Change a setting

1. Open **Settings**. Find a group with **Find a setting**, or in its area (prices and money, orders and print shops, customers and leads, site and search, staff and server), and tap it.
2. Change the fields and press **Save** in that group. Money is in dollars, shares are in percent, a tick is on.
3. The site uses the new value within a minute. If a value cannot be read, the message beside Save names it and nothing changes. Only a table, like the decoration prices, is text to edit.

Examples: free shipping from $600 is "Free threshold" 600 in the shipping group; the discount game is switched off with "Enabled" in its group.

Customer updates: "Text urgent" texts urgent notices as well as emailing them (proof waiting, payment failed, quote ending, new sign-in), "Texts per day" caps automatic texts per person, "Signer" is how an automatic text is signed (never the business name), "Keep days" is how long updates stay in the account.

### Emails to you

When Apple or Google refuses our phone alerts, each Admin gets an alert and a To do that says which key to check. Both close with the first alert that goes out.

Staff emails to an Admin come in one daily email at 07:00, except the kinds set to come at once (at most 3 an hour). A card dispute answer due, a payment that did not go through, a site alert and the text line out of credits come at once by default. Set each kind under **Settings**, **Emails to you**: at once, daily email or off. Security codes, legal notices, pay and receipts always come at once.

### Leads and summary emails

The **lead** setting holds how many sellers get a new lead first and for how many minutes, how long who took a lead has to make contact, and how long one person holds the answer. The **digest** setting holds the hours of the team's summary emails. 0 switches a part off. You get the evening one and the one on Monday; your mornings keep the daily summary.

Who pressed **Show the number** on a person is in the audit log.

### Audit log

**Audit log** lists every sign-in and every change made through the portal, newest first, with who and when. It cannot be edited.

## Server and Search {#server}
### Server

**Server** shows what the server reports every 5 minutes: the nightly backup, the weekly restore test, disk space and the watchdog, plus daily usage and any timed job that failed.

- A report that fails, is too old or is missing emails the team once, and again when it recovers.
- The limits are in **Settings** (the ops settings) (backup age in hours, restore test age in days, disk percent).
- If the site stops answering, the server restarts it by itself after three failed checks.
- A timed job that missed its time starts again by itself. One that still stays away, and one that failed, is emailed to the team once a day.
- Once a day the pages where a card is typed are read from outside. A script or a security header that is not ours is reported the same way.

**How fast pages open** lists the pages of the last 7 days, slowest first. When a page stays slow you get one To do. It closes by itself when the page is fast again. The limit and the number of openings are the `slow_pages` setting.

### Self-healing

**Self-healing** shows what the site fixed by itself and what it could not. The site checks itself every minute: failed timed jobs, the email queue, error spikes and crashes, and what the server reports.

1. **Needs you** lists each problem no fix cleared, with what was tried. Fix the cause, then press **Resolve** with one line on what fixed it, or **Save as fix** to add the fix to the library so the site runs it next time.
2. A fix that fails 4 times in a row switches itself off. Switch it on again in **Fix library** once the cause is fixed.
3. Money is never fixed by itself: a money problem always comes to you.

Each crash of the site makes one To do per error (it counts the pages and times). It closes by itself after 24 hours with no new report.

## Reply channels {#reply-channels}
> blurb: Each way customers write to us, and who waits too long.

**Reply channels** lists each way customers write to us (now the live chat). For each one it shows when the last message came in, when the last reply went out, who answered this week (code, the assistant or a person) and how many messages waited past the window. A message with no reply in 10 minutes also opens a To do for Admins. Answer the visitor, and the row is good again.

## Agents {#agents}
> blurb: Five agents: switch each one on, tell it more, read what it did.

**Agents** shows five agents: Olivia (customer service), Felix (sales), Gordon (operations), Victoria (finance) and Skye (growth). The names are for us only: to customers they are the Zillions team. An agent works as a person of its team does, with fewer actions. It answers a live chat after about 2 minutes (10 when a person has the chat) and other questions after 10 minutes, works on open To dos nobody took, and does up to 12 daily checks: one for each review, late print shop, order or quote that needs a look.

1. An agent is off until you switch it on. It must have its key (made on the server) and must pass the academy of its role first. The page says what is missing. Gordon also works the desk for Admins, so his switch is for both.
2. Press "Extra instructions" to tell one agent something for its role, for example a week when the shop is closed.
3. Read **What the agents did**. "Needs a person" means that the agent stopped and wrote what you must do; it also opened a To do. **Run again** sends the same work back to the agent.
4. Read **What the agents changed**: each change with a link to the record, and what it was before when it can be put back. **Undo** puts it back once. When there is no undo, the line says why: a message is already sent, a note stays, or somebody changed the record since.
5. When a customer asks if their code still works, the Sales and Support agents look up that one code and say what it takes off, or what stops it. They never offer a code, and say nothing about one that belongs to somebody.
6. **What we tell customers** lists what the agents learned from our people's answers. Press **Yes** to let the website say a line too. When two answers differ, a To do asks you which one is the rule.

What an agent can never do: refund, pay, approve a payout, give access, change a setting or delete anything. At the desk for Admins, Gordon asks a print shop for what is missing, answers a customer or a lead, adds a note, gives a lead to a person and closes a plain To do. He never approves a shop. Felix sends only a quote that it made itself, up to 500 pieces: the site writes the lines and the prices. It cannot type a price, give a discount or send a colleague's draft. In a live chat an agent opens no order, because anybody can type a name or an email address: it sends the visitor to the order page behind the link in their own email. A message from a form opens only the records with the email address it came from. A To do or a daily check stays with one customer or one print shop, and the next one is its own piece of work. An agent states only amounts, dates and numbers that our records show, and never sends a follow-up to somebody who unsubscribed. It never says that we refund, credit or stop a payment, and never tells anybody to wait with paying or signing: the site refuses such a message. A text it writes after 10 at night goes at 8 in the morning.

Skye works for the Sales team. She betters drafts of the content calendar, looks at where leads come from once a week, and opens a To do when a delivered order got no request for a review. You or Sales approve each post. An agent can give a piece of work to another one, twice at most. Then a person gets it.

An agent has a staff account named Team agent. It gets no emails and no alerts, it is not in the staff lists, and nobody can assign work to it.

## Emergency sign-in {#break-glass}
Staff sign in through the Almash hub. If the hub cannot be reached, one administrator can still get in with the break-glass account. It is off until someone sets it up on the server.

### Set it up (once, on the server)

1. Run `node --experimental-strip-types scripts/break-glass.mjs set` as the database owner. Type a password of at least 16 characters.
2. Add the line it prints to an authenticator app. It is shown once.
3. Store the password in the password manager, not in a file.

### Use it

1. Set `BREAK_GLASS=1` in the site's environment on the server and restart the site.
2. Open `/staff/break-glass`. Enter the password and the 6 digit code.
3. The session lasts one hour. The team gets an email, and every try is in the audit log.
4. When the hub is back, set `BREAK_GLASS=0` and restart. Change the password if anyone else saw it.

It refuses to sign in while the hub is answering, and locks for 15 minutes after five wrong tries.

## The academy and the investor deck {#academy}
### The academy

1. Open **Academy setup**. Set the pass mark (80% by default) and turn the gate on or off under **Pass mark and gate**, then press **Save settings**.
2. When the gate is on, a new person opens only the academy and the guides until they pass their path. Admins are never gated.
3. **Progress** shows each person's sections and their last try.
4. Edit a lesson or a question and press **Save lesson** or **Save question**. The section shows **Edited here** and later updates keep your edit.

### The investor deck

**Investor deck** shows the slides and the **Investor updates** written from each release note. The slides are kept current with each release. Every figure names its source; values not yet known say "to confirm".

## Print shops, blanks and stores {#partners}
### Approve a print shop

1. Open **Print shops** and choose **Applications**.
2. Open the shop and press **Approve**. The shop gets a welcome email with the steps.
3. Fill in its profile and rates for it if it asks you to, then press **Save**. It becomes active by itself once it signs the agreement; you can also press **Activate** once the agreement is signed.
4. **Pause** stops new jobs; **End** closes the partnership. Jobs already routed carry on.

Add a shop yourself with **Add a print shop** at the foot of the list.

### Change an agreement

1. Open **Agreements and fees** and choose the agreement.
2. Change the text. Each field above it, such as the name of the shop, must stay in: a missing one is red. Write what changed, and pick the day shops sign by. Press **Save the draft**.
3. Read **How it reads**. Then press the publish button. What is signed stays as it was signed.
4. A new partner agreement is emailed to each shop that signed before. They get reminders, and Production gets a To do to call who is late. Their jobs go on, under the one they signed.

> Watch out: this is legal text. Have a lawyer read a change that matters before you publish it.

### Payouts to banks

1. A shop owner adds the bank account on the shop's Payments page. You get a To-do. Open **Payouts to banks**.
2. Call the shop on the number on its profile and read back the institution, the transit and the last four digits. When they match, press **Verified with the shop**.
3. Each payout due to a shop with a verified account waits under payouts to approve, with a To-do. Press **Approve**: it is sent through Airwallex on the next run. Nothing is sent without an approval.
4. A shop that changes its bank account is checked again; payouts approved for the old account go back to waiting. A payout with no verified account stays a To-do to pay by Interac e-Transfer: send it from the bank, then press **Paid by e-Transfer** beside it on this page.
5. **Turn off** stops every Airwallex payout at once; payouts then go by hand.
6. **Payouts that did not go** lists what failed, is on hold, was tried without an answer, or was not approved in Airwallex. Open **Release or cancel**. **Release** sends it back to be approved again. **Cancel the payout** ends it and asks why.
7. A payout that was tried shows its request id. Look for that id in Airwallex before you cancel, then tick the box. For a transfer Airwallex did not approve, cancel it in Airwallex first, then tick the box.

> Watch out: never verify a bank account from an email or a text alone. A changed account is the most common fraud.

### Blanks providers

1. Open **Blanks** and use **Add a provider**: the name, a short code, the email purchase orders go to and the days they take to ship.
2. Import their catalogue file (CSV with columns style, color, size, cost, and stock if they give it) with **Import**. Tick **Turn off items not in the file** for a full price list. Rows that cannot be read are listed by number.
3. Import again whenever they send new stock or prices. A blank stock column means the provider confirms each order.

### Company statement

Each month on the 1st the statement of the month before is drafted and you get a To-do. Open **Money**, check the **Checks** box first (orders that do not tie to their payments are listed), then press **Finalise this month**. A final month takes no more expenses or removals; add a late expense to the current month with a note. The draft day is the `money` setting; the cancellation refund shares are the `refunds` setting.

### Invoices, referrals and test shops

Every e-Transfer waits for a person: nothing is recorded by itself. The invoice setting holds the legal name, address, GST/HST number, the e-Transfer address and the closing note printed on Zillions invoices (a store's invoice is in the store's name). The shop_referral setting turns print shop referrals on or off and sets the reward and how many jobs the new shop ships first. The email setting holds the test inbox; tick the test shop box on a shop's profile to send its emails there.

The `invoices` setting is for invoices without an order: the days to pay, and the days before and after the due day on which a reminder goes out.

### Stores and fees

**Stores** lists every print shop store. Set a store's platform fee with **Set fee** and the day it starts, switch a store off with **Switch off**, and use **Mark domain verified** only when you have checked the domain yourself. An own domain comes with the Pro plan and is served only while Pro runs. Set the price a month under **Pro plan** and press **Save the price**: it is for shops that choose Pro from then on, and a plan that runs keeps its price. The days of grace are in **Settings**, white-label stores. **Include Pro free** gives a shop Pro with nothing to pay (for a deal you made); **Stop including Pro** takes that back. Pro ends by itself when a failed payment passes its grace or a stopped month runs out, and the shop is emailed. A store on the first version of the plan cannot also get Pro until that one has ended, so a shop never pays twice. While card payments are off, no shop can buy Pro; you can still include it.

### Change a fee

1. Open **Agreements and fees** and go to **Change a fee**.
2. For the platform fee choose one store or all stores on the standard fee. For payouts write the days from shipped to paid.
3. Pick the day it starts and press **Plan the fee** or **Plan the days**. Each shop is emailed at once with the old value, the new one and the day.
4. A higher fee or a longer wait starts after the notice days in **Settings** (14). A lower one may start today. **Call it off** stops a planned change, and the shops are told.

Jobs that were routed before the day keep their fee. With more days to a payout, a shop keeps the days it signed for until it signs again.

### Fulfilment settings

In **Settings**, the `fulfilment` group holds the routing and payout rules (purchase orders on payment or after the proof, hold days before a payout, hours before an unconfirmed purchase order makes a To-do, the backlog limit, the grace days before a job is late). The `white_label` group holds the platform fee for new stores, the markup limits and the domain target.

## Rewards {#rewards}

**Rewards** (Admin) runs Zillions Rewards. Each tier has its name, the points it needs in 12 months, its birthday and holiday discount (Platinum 10%, Black 20% to start) and its perks; press **Save** under a tier. **Ways to earn** switches the first order and birthday points on or off and sets their points. **Add or take points** needs the customer's email and a reason the customer sees. The programme's numbers (points per dollar, code value, smallest redeem, code days, expiry, the birthday window of 7 days and the holiday window of 3 days) are the `rewards` setting. Store orders never earn points. The birthday or holiday discount and a promo code never add up: checkout uses the bigger one.

## Promos for holidays and events {#promos}

**Promos** (Admin) plans a discount ahead. Under **Plan a promo** write **What the site says** (for example Boxing Week), the **Code**, the **Percent off (5 to 25)**, the **First day** and the **Last day** (60 days at most) and, if you want one, the **Smallest order ($, optional)**. Press **Plan the promo**.

- It starts and ends by itself, on Toronto days. While it runs, the site shows one line under the menu, checkout has a button that fills in the code, and the phone app shows it on Home and at checkout.
- Each person can use it on one paid order. It does not change bundles or quotes, and it does not work in a print shop's own store.
- It never adds up with the birthday or holiday discount of Rewards: checkout uses the bigger one and shows which. The Rewards discount counts only for a customer who is signed in.
- The list shows the paid orders, their sales and what was given off. **End it now** stops a promo; one that no order used leaves the list. A code cannot be used twice, so give the next promo a new one. An order placed before the end keeps its discount.

> Tip: Two promos at the same time confuse people. The site shows only the one that ends first.

## Tell customers about new products {#new-products}

Under **Promos**, open **New products**. It lists what went live and nobody was told about.

1. Tick the products, at most 12. Write a line above the list if you want one. Press **Show the email**.
2. Read the email as it arrives. Then press **Send the email**. It goes to customers who agreed to news and offers, a few a minute, never in the evening or at night. It cannot be called back.
3. Not worth an email? Press **Set them aside, no email**.

Nothing is sent before you press. Each product is told once. An agent or a timer never sends it.

## Gift cards on or off {#gift-cards}

Gift cards are switched off. In **Settings**, open **Gift cards**, tick **Enabled** and press **Save**. Set the amounts offered in dollars, and the smallest and the largest. Within a minute the site has the page and a link at the bottom, and the app has it under More. The page needs the e-Transfer email of the invoice settings.

Before you switch them on, decide with your adviser what the terms of a gift card say. Switch them off any time: cards that were sold keep working.

## Holiday greetings {#greetings}

Under **Promos**, open **Holiday greetings**. On the day of each holiday, from 10 in the morning, every customer who agreed to news and offers gets one email with the greeting, a small code and points. Remembrance Day and the National Day for Truth and Reconciliation have the words only.

1. Press **Change the gift** to set the percentage, the most it takes off, the days the code works and the points, or to switch all greetings off. Press **Save**.
2. Press **Edit** beside a holiday to change its words, move its day by up to 7 days (Ramadan and Eid follow a calculated calendar) or switch it off.
3. After the day, the line of the holiday says how many people got it.

- The code works on one paid order for each person and never adds up with another discount. It is in the list under **Promos**, but the site does not show it.
- The points do not count toward a tier, and they do not keep older points from ending.
- Nobody is greeted who has a part of an order left to pay, an open problem report or a card dispute.
- Print shops that work with us get the words of the day too, without a code or points.
- Nobody gets two emails with offers within two days. New products and the reminder to order again wait for their turn; a greeting is left out.
- Nothing goes out until the `email` group in **Settings** holds the full mailing address, with its postal code. A greeting that could not go on the day is not sent later.

## Staff access and terms updates {#access}

1. **Staff access** lists every staff member, paused first, with **Last seen** and **Onboarding**. Press **Pause** with a **Reason** to end someone's access at once, or **Restore access** to bring them back. A request to come back from the sign-in page appears here and as a To-do. The days before a pause and the academy reminder days are the `staff_access` setting (5 days; reminders on days 2, 5 and 9).
2. **Terms** publishes a terms update. Choose **Who it is for**, write **What changed, in a sentence or two**, choose the day they start under **They start on** if it is later than today (the email names it), and press **Publish the update**. Everyone of that kind sees one pop-up with **I agree** on their next visit; **Agreed** counts who has. Every agreement is logged.
3. The social plan (`social` setting: posts per week per channel, plan day 20) and the evidence rules are settings too. Merch kits for points are rows in the rewards setup. Production gets a to-do for each kit a customer asks for, and presses **Done** once it is in the mail.

## If something goes wrong {#trouble}
> kind: reference

| What you see | What to do |
| --- | --- |
| A setting will not save | The message beside **Save** names the field; money is in dollars |
| **Server** shows a failed or old report | Check the backup and the restore test; the team is emailed once and again on recovery |
| Google no longer reads the site | Press **Connect Google Search Console** again and leave the Search Console box ticked |
| The hub is down and nobody can sign in | Use the emergency sign-in above, then turn it off when the hub is back |
| A staff member says the academy blocks them | The gate is on; check their **Progress** |
