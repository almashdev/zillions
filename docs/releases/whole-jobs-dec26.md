# Whole jobs by hand, and forms that keep their words

Built 2026-12-26 (REQ-035, REQ-037, platform REQ-120 and REQ-135, kit 0.99.16; migrations 0177 to 0179).

Investor update: Rewards members see their discount before they pay, and a job goes from design to delivery in the app without a stop.

- A Platinum or Black member sees the birthday or holiday discount and its reason at checkout, on the site and in the app. It counts when the member is signed in.
- Team sizes can be collected for caps (S/M, L/XL).
- A proof that waits for a yes stands first on the order page of the app. A print job starts with its next step, on the site and in the app.
- A wrong discount code has a way out: Go on without a code.
- A form that was refused gives the words back at once, so a quick correction never mixes with them.
- A staff page in the app no longer closes an open form or moves typed words when a new line comes in.
- iPhone and iPhone Duo: the whole box somebody types in stands above the keyboard.
- Change records: `docs/changes/2026-12-26-0177_cap_sizes.md`, `docs/changes/2026-12-26-0178_member_discount_shown.md`.

Roles: customers, print shops, Admin and every staff role.
- A caller who left no email address can be sent a quote now: staff add the address on the lead, on the website and in the app. Change record: `docs/changes/0200-lead-email-add.md`.
- An evening order, note or payment shows the same day everywhere (Toronto time). Before, the app and the invoice PDF showed the next day.
- In the app chat the answer stays in sight above the keyboard, also on a folding phone that is open.
- On an iPad and an open folding phone, staff cards stand right under each other in both columns. A short card no longer leaves a hole.
- Each evening after 7, a print job due today showed as late, and its reminders could come a day early. Days in the database are Toronto days now. Change record: `docs/changes/2027-01-01-0203_toronto_days.md`.
- An embroidered design pays digitizing once. Order the same design again, or in a second colour, and the cart takes it off and says why. Two colours with the same screen print share one setup. Change record: `docs/changes/2027-01-01-setup_once.md`.
- On a closed folding phone with the keyboard up, the last chat answer stands above the box, and the button under a long box stays in reach.
- The history of a print job speaks in plain words: "Purchase order sent", "Quality check passed". A print shop no longer reads there which provider the blanks come from.
- A trail of links above a page no longer starts a second line with a slash on a phone.
- "Quotes ending soon" on Today opens exactly the quotes that close within three days.
- A month without any figures no longer asks an Admin to finalise its statement.
- A signed-in customer who opens the chat is known to the desk by name, and the chat no longer asks for an email address they already gave. Sign out also takes the chat off the device.
- After something goes in the cart in the app, View cart stands first.
- In the app, a phone number opens the number keyboard, and letters typed fast stay in order on an iPhone.
- Staff answer a chat in the app with a button that says Reply. An order without items reads "0 pieces".
- A print job whose blanks arrived no longer says "No arrival date yet".
- A print job says "M x 2", not "M 2", so a count is never read as a size. Change record: `docs/changes/0221-size-x-count.md`.
- The app stays open when an iPhone Duo is opened, folded and opened again with a page on screen.
- On a phone the chat's first line never lies over a button of the page.
- In the app a button works on the first tap while the keyboard is up.
- In the staff app every amount of money opens the number keys, not the letters.
- An amount typed with a decimal comma (12,50) is read as 12.50, on the site, in the app and in the database. A print width of 12,5 inches is no longer 125. A website form puts it right as you leave the field, and the app shows what you typed.
- A chat of a signed-in customer goes to their own record in the staff inbox by itself. Staff no longer confirm who it is. Change record: `docs/changes/0228-chat-of-a-customer.md`.
- A repair that switched itself off is on again after seven days, and failed jobs are counted for one day. Change record: `docs/changes/0231-heal-back-on.md`.
- In the staff app, the answer to a button low on a page ("Payment recorded.") stands over the page, where it was out of sight at the top. A proof that was sent shows on the order as soon as it arrives.
- The hub reads what a person wrote on a lead or an order and how hot a lead is. An old hot lead is never cut off the list, a waiting chat shows its last three messages, and work an agent hands back opens its record. Change record: `docs/changes/2027-01-02-0233_staff_tools.md`.
- Five agents with a name each: Olivia, Felix, Gordon, Victoria and Skye, who is new and looks after the posts and where leads come from. The work of the Admin agent is now a desk of Gordon. Change record: `docs/changes/2027-01-02-0234_five_agents.md`.

What's new: p2027-01-02-five-agents for the staff; none for the small repairs of the chat, the cart button and the keyboard; nothing to learn.
Guide: staff and Admin guides, Agents; none for the rest, one button says Reply instead of Send and one line of the order page lost a word.
