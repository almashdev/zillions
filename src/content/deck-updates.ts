import type { DeckUpdate } from '@almash/kit/learn';
import notes from './deck-updates.json';

// The release notes as an investor reads them (REQ-042): what a customer, a print shop or the team has now. How a release was built and
// tested, and the repair of a fault, stay in docs/releases. The deck page, the app's deck and the investor portal all read this list.
const NAMES: Record<string, string> = { r1: 'The storefront', r2: 'Quotes, orders and the customer portal', r2b: 'The iPhone and Android apps', r3: 'Print shops and quality checks', r4: 'The print shop network and print shop stores',
  r5: 'Zillions Rewards', r7: 'A monthly fee check', 'r48-port': 'Notification choices, evidence and listings', 'live-walk-dec25': 'The discount game, the blog and card disputes', 'staff-looks-dec25': 'The staff and print shop portals',
  'app-print-files-dec25': 'Print files from the app', 'app-large-text-dec25': 'The phone app with large text', 'offer-pages-dec25': 'Rush orders, and the whole offer on every page' };
const INSIDE = /\b(fake|smoke|preview|walk|looked at|marker|kit|CI|unit test|repository|ported|Next\.js|Stripe|Helcim|had put|did nothing|no longer|stays in one piece|centred|runs in parts|another word|migration|setting \w+_\w+)\b|\.(mjs|sql|tsx?)\b|\(\d{3,4}\)|\bbefore,|\b(scripts|docs)\//i;
const say = (s: string) => { const t = s.replace(/^Release \d+ brings /, ''); return t.charAt(0).toUpperCase() + t.slice(1); };
/** Work on our own pages only. */
const OURS = ['plain-words-dec25'];
const BUILT = /^(built|date:|state:)/i;
export const deckUpdates: DeckUpdate[] = (notes as DeckUpdate[]).filter((u) => !OURS.includes(u.id)).map((u) => {
  const points = u.points.filter((p) => !INSIDE.test(p) && !p.endsWith('...'));
  return { ...u, title: NAMES[u.id] ?? u.title, points, summary: !u.summary || BUILT.test(u.summary) || INSIDE.test(u.summary) ? (points[0] ?? '') : say(u.summary) };
}).filter((u) => u.points.length > 0);
