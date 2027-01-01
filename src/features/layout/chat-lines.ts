// What the live chat says first on a public page, up to four lines in a visit (platform REQ-145). Each line stands on its own and promises no
// price and no date. Pages with nothing to ask about stay silent.
const QUIET = /^\/(careers|privacy|terms|cancellations|investor|order|document)(\/|$)/;
const ALL = ["Tell us what you're making and how many, and we help you pick the product.", 'Ask about sizes, colours or artwork here. Common questions get an answer right away.', 'Leave your email in the chat and the answer reaches you there too.'];
const LINES: [RegExp, string[]][] = [
  [/^\/(product|custom|catalog|bundles|placement)(\/|$)/, ['Tell us where the design goes and how many you need, and we say which print method suits it.', 'Ask about the fabric, the fit or the sizes of this one.']],
  [/^\/(services|decoration|compare)(\/|$)/, ['Describe your artwork, and we tell you which method fits it best.']],
  [/^\/cost(\/|$)|^\/tools\/price/, ['Ask what changes the price: the quantity, the colours in the design, or the placement.']],
  [/^\/(rush-orders|shipping)(\/|$)/, ['Tell us the day you need it and where it goes, and we check what works.']],
  [/^\/(brands|for|for-print-shops|print-shops|shops|partners|in)(\/|$)/, ["Tell us about your team, event or shop, and we suggest what fits."]],
  [/^\/(faq|how-it-works|answers|guides|blog|notes|tools)(\/|$)/, ['If your question is not on this page, write it here.']],
  [/^\/contact(\/|$)/, ['You can write to us here instead of the form.']],
];
export const chatLines = (path: string): readonly string[] | null => (QUIET.test(path) ? null : [...(LINES.find(([re]) => re.test(path))?.[1] ?? []), ...ALL].slice(0, 4));
