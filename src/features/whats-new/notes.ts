import type { ReleaseNote } from '@almash/kit/whatsnew';

// What staff see once after a release (newest by date). Add a note when a release changes what staff do; the release name is unique.
export const STAFF_NOTES: ReleaseNote[] = [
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
