import type { ReleaseNote } from '@almash/kit/whatsnew';

// What staff see once after a release (newest by date). Add a note when a release changes what staff do; the release name is unique.
export const STAFF_NOTES: ReleaseNote[] = [
  { release: 'p2027-01-02-five-agents', date: '2027-01-02', summary: 'Five agents with names: Olivia, Felix, Gordon, Victoria and Skye.',
    items: [
      'Agents: Olivia answers customers and chats, Felix takes quote requests and leads, Gordon works the print jobs and the print shops, Victoria checks the money and Skye the social drafts. Customers never see the names.',
      'An agent gives work to the one it belongs to. After two times a person gets it.',
      'Sales: Skye works for your team. She betters the drafts of the content calendar, and you approve them.',
      'Admins: the Admin agent is now a desk of Gordon. It asks a print shop for what is missing, answers, adds a note, gives a lead to a person and closes a plain To do. Approvals, refunds and access stay with you.',
      'Admins: What we tell customers, on Agents, lists what the agents learned from your answers. You say what the website may use.'
    ] },
  { release: 'p2027-01-02-chase', date: '2027-01-02', summary: 'Documents to sign are chased by themselves, and print shops get a greeting on holidays.',
    items: [
      'Sales, Support, Production and Finance: who has not signed a document gets a reminder by itself after 2, 5 and 10 days. Then you get one To do to call them.',
      'Admins: print shops that work with us get the words of a holiday by email, without a code or points.',
      'Admins and Sales: nobody gets two emails with offers within two days. New products and the reminder to order again wait for their turn.',
      'Sales, Support and Admins: a signed-in customer who asks the chat where their order is reads its status and day at once. Past the promised day the question comes to you.',
      'Everyone: when your access ends in the Almash hub, it ends here at the same moment, on the website and in the app.'
    ] },
  { release: 'p2027-01-02-artwork', date: '2027-01-02', summary: 'Customers add artwork more easily, and counts read right.',
    items: [
      'Sales and Support: in the designer a customer can pick several design files at once. Each goes on the side in view. A file that cannot be used is named, and the others still go on.',
      'Sales and Support: a customer whose order page in the app asks for artwork can press Choose a photo to send one from their photo library, or Add artwork for a file.',
      'Everyone: counts read in the singular or plural, such as 1 piece and 2 pieces, on reports, Money, payouts and statements.'
    ] },
  { release: 'p2027-01-02-app-plans', date: '2027-01-02', summary: 'In the app, points can be taken off, and a shop sees its plan name only.',
    items: [
      'Admins: in the app, the keyboard for Points (minus to take) now has a minus.',
      'Admins: a print shop sees the name of its plan in the phone app. It changes the plan on the website.'
    ] },
  { release: 'p2027-01-02-nobody-waits', date: '2027-01-02', summary: 'One seller first on a new lead, everybody who waits on one page, and a summary each morning and evening.',
    items: [
      'Sales: a new lead is held for one of you for 10 minutes. Press Take this lead or Pass it on. Make contact within two hours, or a colleague may take it.',
      'Sales, Support and Admins: a lead says who is answering it now, so nobody writes twice. Support and Admins can press Answer it myself.',
      'Sales, Support and Admins: open Follow-ups. Choose who waits, read the email each of them gets, and send it with one press.',
      'Sales: who left only a phone number is a To do with what to say. It comes back up to four times while nobody picks up.',
      'Sales, Production and Finance: phone numbers show in part. Press Call to ring them, or Show the number. Each look is written down.',
      'Support and Admins: Emails set aside is on the Inbox, with the reason. Press This is a customer to bring one back.',
      'Sales, Support and Admins: saved replies are in the answer box of the Inbox, and Calls and texts are on the page of a lead and a customer.',
      'Everyone: a short email at 8 and at 5 says what waits for your role, and on Monday how the week went. Switch it off under Notifications.'
    ] },
  { release: 'p2027-01-02-orders', date: '2027-01-02', summary: 'Change a confirmed order with the customer, put a step right, and join two accounts.',
    items: [
      'Sales, Support and Admins: under Changes on an order, answer what the customer asks or ask for other sizes, an address or a day. The price list sets the price, and nothing changes before the other side accepts.',
      'Production and Admins: Put a step right takes a step back, sets one in silence or corrects its day. Write why. Nobody gets an email.',
      'Support and Admins: one person with two accounts? Ask for it on the customer page. The customer presses a link in the inbox of the other address, and then they are joined.',
      'Customers change their sign-in email in their profile now. It counts once they confirm it from the new address.',
      'Admins: View as opens the account of a customer as they see it, for 30 minutes. Nothing can be changed there.',
      'Admins: Promos, New products shows what went live. Read the email, then send it to customers who agreed to news.',
      'Finance, Support and Admins: Gift cards has its own page. It is switched off until an Admin turns it on in Settings.'
    ] },
  { release: 'p2027-01-02-shop-terms', date: '2027-01-02', summary: 'People pick a time to talk to you, and the agreements, fees and papers of print shops each have a place.',
    items: [
      'Everyone: open Calls and calendar and set your hours. It also makes a private address that shows your calls and days in your own calendar.',
      'Sales, Support and Admins: on a lead, Call by appointment emails a link to pick a time. You both get a calendar entry. Production has it on a print shop.',
      'Production, Finance and Admins: ask a print shop for its insurance or tax form on its page, then approve the file or send it back with the reason.',
      'Sales and Admins: Find print shops is a list of shops to write to. You send one email to one shop after you read it, and one follow-up at most.',
      'Admins: Agreements and fees changes the text shops sign and the fees they pay. Each shop is told before it counts.'
    ] },
  { release: 'p2027-01-02-invoices', date: '2027-01-02', summary: 'Invoices for work without an order, and expenses with their receipt.',
    items: [
      'Finance and Admins: press New invoice on Invoices for work without an order. It has the tax, a due day and reminders, and takes part payments.',
      'Finance, Sales, Support and Admins: Who owes, on Invoices, shows every open order and invoice by person and how late it is.',
      'Finance and Admins: an expense on Money keeps its receipt and who paid it. What a person of the team paid waits under Owed to staff until you paid it back.',
      'Finance and Admins: a bill you pay each month is under Bills that come back. Add it with one press. One To do a month names what is missing.',
      'Admins: Server shows how fast the pages open. One To do tells you when a page stays slow.'
    ] },
  { release: 'p2027-01-01-gaps', date: '2027-01-01', summary: 'Money that came in twice has its own place, replies show on the order, and charges to print shops have a number.',
    items: [
      'Finance and Admins: when more money came in than an order owes, or a second e-Transfer, record it with the new tick. The order gets its part. One To do waits until you gave the rest back or credited it to another order of the same customer.',
      'Finance and Admins: the customer now gets an email for a refund of a part too, with the amount and how it was sent.',
      'Finance and Admins: each charge to a print shop has a number on the shop page. Record an e-Transfer for it or void it, and the shop is emailed.',
      'Everyone who opens an order: what the customer wrote about it by email shows under Emails from the customer. Sales, Support and Admins open the conversation from there.',
      'Sales, Support and Admins: a line above the email box says when you can call first. It is a hint and never stops you.'
    ] },
  { release: 'p2027-01-02-staff-tools', date: '2027-01-02', summary: 'To dos that say what the person asked, and open the right page.',
    items: [
      'Sales, Support and Admins: the To do of a chat that waits shows the last three things the person wrote.',
      'Everyone: a To do that an agent hands to you opens the lead, the order or the print job it is about.'
    ] },
  { release: 'p2027-01-01-inbox', date: '2027-01-01', summary: 'One inbox: the chats, emails and requests of a person in one conversation.',
    items: [
      'Sales, Support and Admins: open Inbox. Who waits for an answer comes first, and the number is on Today.',
      'Sales, Support and Admins: read what somebody wrote in the chat, by email and in a request in one place, and answer there. It goes out the way they wrote.',
      'Sales, Support and Admins: when a request may be from a customer we know, press Yes, link or Not them.',
      'Sales, Support and Admins: the page of a customer shows the whole conversation with the orders, updates and visits.'
    ] },
  { release: 'p2027-01-01-etransfers', date: '2027-01-01', summary: 'An e-Transfer finds its order, and a payment typed wrong can be put right.',
    items: [
      'Finance and Admins: e-Transfers from the bank wait on Money with the order they are most likely for. Accept it at the bank, then record it there, or close it and say why.',
      'Finance and Admins: on an order, under Payment, tell the customer that an e-Transfer did not work. They read your reason and what is still to pay.',
      'Finance and Admins: Put an e-Transfer right moves it to another order, changes a wrong amount or takes it back. The history stays and no money moves.',
      'Production: an order whose payment was taken back waits and goes on by itself when the rest is in. One that is being made goes on, and you get a To do.'
    ] },
  { release: 'p2027-01-01-follow-ups', date: '2027-01-01', summary: 'Answer a request with two buttons, email from an order, and money that is owed is asked for by itself.',
    items: [
      'Sales and Support: open a lead and use Answer the request. Ask for details emails your question. Decline emails the reason and closes the lead.',
      'Sales: an alert tells you when a hot lead is on the site. A lead nobody took alerts again every hour by day. A lead you took and left for a day is a To do of yours.',
      'Everyone who opens an order: the Email box writes to the customer. Sales and Support have it on the customer page too.',
      'Finance: a list of what is owed comes every morning at 9. The customer gets a reminder on day 5, and on day 10, 20 and 30 when a part was paid or the price went up.',
      'Admins: new terms can name the day they start. The reminder days, the repeats and the day we ask for another order are in Settings.'
    ] },
  { release: 'p2027-01-01-by-category', date: '2027-01-01', summary: 'Customers can pick a kind, such as T-shirt or hoodie, and leave the brand to us.',
    items: [
      'An item that ends in "our pick" means any brand of that kind is fine. Blanks are ordered by themselves: the cheapest in stock in the chosen colour and sizes, one style for the whole item.',
      'Production: when a kind has nothing left to sell you get one To do. It closes by itself once a product of that kind is on again.'
    ] },
  { release: 'p2027-01-01-setup-once', date: '2027-01-01', summary: 'A repeat order of an embroidered design pays no digitizing.',
    items: [
      'Sales and Support: when a customer presses Order again on a paid order, the cart takes the digitizing off and says why. The same design, size and place pays it once. Tell a customer who asks for a repeat to use that button.',
      'A changed file counts as a new design. If you know it is the same one, open the order and use Take money off.',
      'Production: an order line that says "Same design as before" uses the stitch file you have.'
    ] },
  { release: 'p2026-12-26-caller-address', date: '2026-12-26', summary: 'Add the email address of a caller to their lead.',
    items: [
      'Sales and Support: a lead who called and left no email address has a field for it now, on the website and in the app. Ask for it, type it and press Save email address. Then press Make a quote.'
    ] },
  { release: 'p2026-12-27-emails', date: '2026-12-27', summary: 'Emails to our addresses show up as leads and get an answer.',
    items: [
      'An email a customer sends to hello, support, billing or privacy is a new lead that says it came by email. It gets the first answer by itself, like a form. You take over what needs a person.',
      'The note on the lead says which number of theirs they name. If the number is not theirs, tell them nothing about it.',
      'A new lead gets its first answer in one to two minutes.'
    ] },
  { release: 'p2026-12-26-app-chat', date: '2026-12-26', summary: 'Customers chat with you from the phone app, and every To do can be finished by the person who gets it.',
    items: [
      'Sales and Support: chats from the phone app arrive in Live chat like the ones from the website, with the same cards.',
      'Support: when a customer asks to delete their account, open the To do, read what has to end first, and press Remove the account.',
      'Production: press Done on a rewards kit once it is in the mail.',
      'Sales: Leads has two new filters, No owner and Follow up now. The numbers on Today open them.',
      'Admins: you can add and change a print shop in the app, and payouts by e-Transfer now come to you.'
    ] },
  { release: 'p2026-12-26-chat-cards', date: '2026-12-26', summary: 'The live chat shows products as cards, and you see what a visitor liked.',
    items: [
      'A visitor who asks what we have gets cards with View, Ask about this, I like it and Not for me.',
      'Open the chat: Likes and Not for them stand beside it. Offer what they liked.'
    ] },
  { release: 'p2026-12-26-mail-back', date: '2026-12-26', summary: 'You hear it when a customer does not get our emails.',
    items: [
      'Sales and Support: when emails to a customer with an open order, quote or request do not arrive, you get an alert. Call or text them, and ask for another address.',
      'Admins: an alert on your phone when emails from the site stop going out.',
      'Live chat: when the visitor left, each answer goes to their email, and a line only staff see tells you where it goes or that you must call.',
      'Sales: the posts of the monthly plan open with the words people search for, such as custom t-shirts in Toronto.'
    ] },
  { release: 'p2026-12-26-find-choice', date: '2026-12-26', summary: 'Type to find a choice in every long drop-down list.',
    items: [
      'Open a list with more than a few choices and type part of the name. It works on the website and in the app, on a phone and on a computer.'
    ] },
  { release: 'p2026-12-26-nothing-silent', date: '2026-12-26', summary: 'Nobody waits without an answer, and refunds stay inside what was paid.',
    items: [
      'Everyone: a live chat with no answer from a person for two hours tells the visitor that we still have the question, and alerts every Admin.',
      'Support and Production: when an order has two problem reports, the page counts the refund you approved for the first one.',
      'Sales and Support: on a customer, under Notes, choose Only a person on the team to stop all news, reminders and agents for them.',
      'Admins: a timed job that did not run starts again by itself, and you get an email when it stays away.'
    ] },
  { release: 'p2026-12-26-whole-jobs', date: '2026-12-26', summary: 'Rewards discounts show at checkout, and print jobs start with the next step.',
    items: [
      'Sales and Support: a Platinum or Black customer gets the birthday or holiday discount when signed in with the email of the account. Checkout shows it before they pay. Not signed in, it does not count: ask them to sign in first.',
      'Production: the page of a print job starts with the next step. While the customer has not approved the artwork, it says so.',
      'Everyone: a cap with sizes such as S/M can be used in Collect team sizes.'
    ] },
  { release: 'p2026-12-26-price-check', date: '2026-12-26', summary: 'A large discount is checked before it goes out.',
    items: [
      'Sales and Support: a discount above 30 percent of a quote or an order needs an Admin. All discounts of an order count together, and so does a lower price on a line of a sent quote.',
      'Admins: change the percent in Settings, under Quotes.'
    ] },
  { release: 'p2026-12-25-greetings', date: '2026-12-25', summary: 'Customers get a greeting on every holiday, with a small code and points.',
    items: [
      'On each holiday, customers who agreed to news and offers get one email: the greeting, 5% off up to $50 for 14 days, and 100 points.',
      'The code works once for each person and never adds up with another discount. The points do not count toward a tier.',
      'Admins: see and change it all under Promos, Holiday greetings.'
    ] },
  { release: 'p2026-12-26-lists', date: '2026-12-26', summary: 'Find, filter and sort in every list, and late and unpaid orders on Today.',
    items: [
      'A list with 8 rows or more has a box to find a row, filters and a sort. Your sort is kept for you on every device.',
      'Today counts late orders and unpaid orders. Press the number to open exactly those orders.',
      'Orders has two new buttons: Late, and Unpaid with the amount owing.',
      'Pages say less at the top. The details are in the guide.'
    ] },
  { release: 'p2026-12-26c', date: '2026-12-26', summary: 'Speak instead of typing in the app.',
    items: [
      'In the phone app, Speak instead of typing stands under every long box, and Fill by voice on a long form. Read the words before you save.',
      'Customers and print shops can open the orders and jobs they saw before when they have no signal.'
    ] },
  { release: 'p2026-12-26-suppliers', date: '2026-12-26', summary: 'Print shops join step by step, and supplier prices stand side by side.',
    items: [
      'A print shop sees the one thing to do now, why and how long it takes. It gets a reminder email after 2, 5 and 10 days. After the last one, Production gets a To do to call.',
      'A shop\'s page shows whose turn it is, what is missing and what to say. Production and Admin can press Email a reminder, once a day.',
      'Production, Finance and Admin: Supplier prices compares blanks and print work. Paste an email or add a PDF, check what the page read, then confirm the price.',
      'Admin: make one print shop the first choice. It gets each new job it can print. A shop you pick by hand stays.'
    ] },
  { release: 'p2026-12-26-sign-docs', date: '2026-12-26', summary: 'Send any PDF to be signed, and get it back with its certificate.',
    items: [
      'Everyone: open Documents to sign, add a PDF and up to 10 people. Type a name to find a customer, a print shop, a lead or a partner. The page finds the places to fill in and to sign.',
      'Each person gets an email with a private link and signs on a phone or a computer. Send a reminder from its page, once a day at most. When all have signed, everyone gets the signed PDF with its certificate.',
      'Write what your desk does next: it becomes a To do once the last person has signed.',
      'A proof is still approved on its order.'
    ] },
  { release: 'p2026-12-26b', date: '2026-12-26', summary: 'An agent can answer "does my code work?".',
    items: [
      'Sales and Support: your agent checks one code that a customer typed and says what it takes off, or what stops it. It never offers a code.',
      'Admins: in What the agents changed, a step that wrote to the customer says Already sent.'
    ] },
  { release: 'p2026-12-26a', date: '2026-12-26', summary: 'Admins see what an agent changed, and can undo it.',
    items: [
      'Agents has a new list, What the agents changed. Each line links to the record and says what it was before.',
      'Undo puts it back once: a lead marked lost or spam, a review put on the site, a closed To do. A message that was sent stays sent.'
    ] },
  { release: 'p2026-12-25p', date: '2026-12-25', summary: 'Change the price of a sent quote or a paid order.',
    items: [
      'Sales and Support: change a quote after you sent it. The customer keeps the link and gets the new price by email.',
      'An order has a new part, Price. Add a charge or take money off, also after it was paid. The customer gets a Pay button for the rest.',
      'Finance: when a paid order gets cheaper, one To do says how much goes back. Nothing is refunded by itself.',
      'Turn off Tell the customer by email for a quiet change. You can still send it later.',
      'Customers can ask for a closed quote again in one tap. You get a To do.'
    ] },
  { release: 'p2026-12-25o', date: '2026-12-25', summary: 'Customers see what is still to pay, and a phone alert that cannot go out tells an Admin.',
    items: [
      'A signed-in customer sees "Still to pay" at the top of Your orders, with a Pay button for each order. It is on the site and in the app.',
      'Admins: when Apple or Google refuses our phone alerts, you get one alert and one To do that says which key to check.'
    ] },
  { release: 'p2026-12-25n', date: '2026-12-25', summary: 'A proof nobody approved no longer costs the delivery date.',
    items: [
      'Orders, By step shows the day printing must start while a proof waits.',
      'Near that day the customer is reminded by email, app and text, and once more on the day.',
      'Sales get a To do to call the customer; Production get it when the proof was not sent yet.',
      'The alert comes back until somebody presses Done on the To do or the proof is approved.'
    ] },
  { release: 'p2026-12-25m', date: '2026-12-25', summary: 'A quicker visitor map, also in the app, and bug reports with pictures from your phone.',
    items: [
      'Visitors: a new person is on the map within a few seconds.',
      'The app shows the same street map. Press a pin or its line to read it, and open the lead or the order from there.',
      'Report a bug in the app: open Bug reports and press Report a bug.',
      'Add up to 6 pictures to a bug report at once. They go in the background, on the site and in the app.'
    ] },
  { release: 'p2026-12-25l', date: '2026-12-25', summary: 'One To do for each person, and To dos that close by themselves.',
    items: [
      'Two reasons to contact the same person now make one To do. The other reason shows after "Also:". Do them all in one contact.',
      'Work an agent handed back closes by itself once somebody answered the person.',
      'A To do goes to the role that can do it. An Admin only gets what no other role may do.',
      'Admins: a bug report opens again if the fault comes back after the fix.'
    ] },
  { release: 'p2026-12-25k', date: '2026-12-25', summary: 'Files send in the background, so you can go on to the next order.',
    items: [
      'Send proof no longer holds you on the order: the file goes in the background, on the site and in the app.',
      'A line at the bottom of the page says when a file is on its way, and what to do if it was refused.',
      'Print shops choose all missing quality check photos at once. A job is still marked printed only when its photos are here.',
      'Customers choose up to 6 photos for a problem report at once, and can leave while they send.'
    ] },
  { release: 'p2026-12-25j', date: '2026-12-25', summary: 'Alerts go away once opened, and a stuck card form says so.',
    items: [
      'Open an alert, or the page it is about, and it counts as read on your phone and your computer.',
      'When a colleague opens a live chat, its alerts go away for everybody. They come back when the visitor writes again.',
      'A card form that is too old or stays empty tells the buyer and has one button to load it again.',
      'Admins and Finance: when a card form did not open for a buyer, you get one To do for that order. Offer the e-Transfer.'
    ] },
  { release: 'p2026-12-25i', date: '2026-12-25', summary: 'Choose what the Zillions widget shows.',
    items: [
      'Admins with an iPhone: hold the widget, tap Edit Widget and pick Sales, Production or Money.',
      'A small label in the corner of the widget says how many orders are late.'
    ] },
  { release: 'p2026-12-25h', date: '2026-12-25', summary: 'Promos for holidays and events, and picture tools for customers.',
    items: [
      'Admin: plan a discount code ahead under Promos. It starts and ends by itself, and the page counts its orders.',
      'While a promo runs, the site and the app show it, and checkout has a button for the code. Each person can use it once.',
      'Customers can remove a background, trim a picture or make it one ink colour in the designer.',
      'An order with a changed picture also holds the original. It says "Original before edits, do not print".'
    ] },
  { release: 'p2026-12-25g', date: '2026-12-25', summary: 'New bundle prices, an extra for 2XL and larger, and e-Transfers with a To do.',
    items: [
      'The six bundles have new prices, still 27% to 42% under the calculator. Each card shows the saving.',
      'A request that names a bundle shows the price of the day they asked. Quote that price.',
      'Sizes 2XL and larger add $3 a piece on new orders. The designer, the cart and the invoice show it on its own line.',
      'Quotes already sent and orders already placed keep their price.',
      'Finance: each e-Transfer to accept is a To do. The order shows the security answer. Record it once the money is in the bank account.'
    ] },
  { release: 'p2026-12-25f', date: '2026-12-25', summary: 'A form somebody began and left is now a lead.',
    items: [
      'When a person leaves their email or phone in a form or at the checkout and goes, Leads shows it as Unfinished, with the name of the form.',
      'Sales get a To do for it. Reach out once, offer to help them finish, and save the call or a note. The To do closes by itself.',
      'If they send the form after all, the same lead becomes the real request. A paid order marks the lead as won.'
    ] },
  { release: 'p2026-12-25e', date: '2026-12-25', summary: 'The phone app gets a widget, more alerts and a menu on its icon.',
    items: [
      'More events reach your phone, not only the team inbox: new leads, paid orders, failed payments, disputes due and more. Each role gets its own.',
      'Alerts wait from 9 at night to 8 in the morning. Urgent ones come at once.',
      'Add the Zillions widget to your Home Screen or Lock Screen: it counts what waits for your role. Hold the app icon for a short menu.',
      'Customers and print shops have the widget too, and a Lock Screen card on the day an order arrives or a job must ship.',
      'These come with version 1.1 of the app.'
    ] },
  { release: 'p2026-12-25d', date: '2026-12-25', summary: 'Four guides on the blog, and a discount game that waits to be asked.',
    items: [
      'The blog has four guides to send to customers: get artwork ready, how many shirts and which sizes, plan for an event date, and screen printing or DTF.',
      'The discount game on the site starts as one small line. It opens when the visitor presses Play. The prizes and codes work as before.'
    ] },
  { release: 'p2026-12-25c', date: '2026-12-25', summary: 'Designs made in the phone app now come with a print file.',
    items: [
      'A design with words or clip art made in the phone app has its own print picture on the order, as designs from the site have.',
      'When a customer sends new artwork, their order page stops showing the old picture. The order still lists which file to print.'
    ] },
  { release: 'p2026-12-25b', date: '2026-12-25', summary: 'A Rush Orders page to send people to, and a checkout that is already filled in.',
    items: [
      'The site has a Rush Orders page: the days, the cost and an example for each product. Send it to anyone in a hurry.',
      'We do not promise the same day. A date that rush cannot meet goes through a quote request.',
      'A customer who is signed in finds their name, phone and last address filled in at checkout.',
      'Orders, emails, proofs and jobs now name the print method the same way: Screen printing, Embroidery, DTF transfers, DTG.',
      'Caps, polos and jackets open in the designer with embroidery chosen. The customer can still change it.',
      'Fitted hats have their own pages, and every product page lists all that we make.'
    ] },
  { release: 'p2026-12-25', date: '2026-12-25', summary: 'Today, payments, team sizes, shared carts and Pro: all that changed this week.',
    items: [
      'Today counts what waits and lists your To-dos. Leads come hottest first with the reason, and the call helper has a script.',
      'Finance and Admin: record an Interac e-Transfer on the order, whole or in parts, under Payment. A refund you sent by e-Transfer is recorded there too.',
      'An unpaid order now tells its buyer how to pay by e-Transfer, by email and on the order page, with one reminder two days later.',
      'Team sizes: a customer presses Collect team sizes in the cart or on a quote and sends one link. Each person picks a size.',
      'Shared carts: a customer sends a link to the cart, and the person who pays approves it or asks for a change.',
      'A discount code works on one order. It comes off other unpaid orders when it is used, and Zillions codes do not work in a print shop\'s own store.',
      'Prices were corrected on the site: screen printing setup is $100 a colour and embroidery digitizing is $180, as the checkout always charged.',
      'The designer draws the real garment in every colour. A side is priced only when it carries artwork.',
      'Print shops have a Free and a Pro plan. Pro is their own web address. Admins set its price on Stores.',
      'Every staff role has an agent, and Visitors has a live map. An agent is off until an Admin switches it on.'
    ] },
  { release: 'p2026-12-24b', date: '2026-12-24', summary: 'Visitors now opens with a Live map: who is on the site, on a street map.',
    items: [
      'Visitors shows a street map of who is on the site now, today and in the last 7 days, with leads and paid orders.',
      'Press a pin or a line in the list to see the page a person reads and open the lead or the order.',
      'Admin: Payouts to banks lists each payout that did not go, with Release and Cancel the payout.',
      'Admin: an e-Transfer to a print shop is ended with Paid by e-Transfer on the same page.'
    ] },
  { release: 'p2026-12-24-agents', date: '2026-12-24', summary: 'Every staff role has its own agent.',
    items: [
      'Agents is a new page in your menu: ask the agent of your role to do a piece of work and read what it did.',
      'An agent answers waiting people, checks To dos and does a daily round. What it cannot finish comes to you as a To do.',
      'An agent never moves money. Every agent is off until an Admin switches it on.'
    ] },
  { release: 'p2026-12-24', date: '2026-12-24', summary: 'Today shows what to do now, and leads come hottest first.',
    items: [
      'Today counts what waits and lists your To-dos. The menu is short; the rest is under More.',
      'Leads come hottest first with the reason. The call helper has a script and saves how the call went.',
      'Orders by step, several orders or leads in one go, and saved replies for texts.',
      'Search finds an order, a quote or a person. Each customer has one page.',
      'Settings are plain fields: money in dollars.'
    ] },
  { release: 'p2026-12-19', date: '2026-12-19', summary: 'The chat answers a damage or payment question at once.',
    items: [
      'A chat question about damage, a misprint or a payment gets a fixed answer at once, and a person still replies.',
      'A form that takes an email warns when it is an Apple Hide My Email address, which may not get our messages.'
    ] },
  { release: 'p2026-12-07', date: '2026-12-07', summary: 'The staff portal now has a What\'s new note.',
    items: [
      'What\'s new is in the menu bar: open it any time to read the latest changes.',
      'Report a bug is next to it: describe what happened and a screenshot goes with the report.',
      'The prize game and the chat sit in their own corners and no longer cover each other.',
      'Payouts to print shop banks run through Airwallex once an Admin approves them.'
    ] }
];
