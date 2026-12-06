// REQ-085: the quiet blog at /notes (kit @almash/kit/blog). Zillions' part: who writes, what about, which facts, which businesses a post may link.
// The customer side only: nothing here mentions print shops, white-label stores or the supply chain behind an order (REQ-082).
import type { BlogConfig } from '@almash/kit/blog';

export const NOTES_PATH = '/notes';

export const NOTES: BlogConfig = {
  brandSlug: 'zillions', brandName: 'Zillions', origin: 'https://zillions.ink', basePath: NOTES_PATH, cadenceDays: 3, maxLinks: 1,
  bannedTerms: ['print shop', 'white-label', 'white label', 'blanks provider', 'supplier', 'drop ship', 'stripe', 'helcim'],
  personas: [
    { id: 'floor', byline: 'Zillions, from the production floor', voice: 'Practical and a bit dry, like someone who has held every kind of print up to the light. Talks about fabric, ink and thread, not about branding theory.' },
    { id: 'desk', byline: 'Zillions, from the quote desk', voice: 'Patient and organised, like the person who answers a first-time orderer and explains the proof twice without minding. Short paragraphs, plain words.' }
  ],
  targets: [
    { key: 'adrunners', name: 'AdRunners', url: 'https://adrunners.ca/', topics: ['promotion'], anchors: ['printing and distributing door hangers and flyers', 'a door-to-door print and distribution service', 'adrunners.ca'] }
  ],
  topics: [
    { id: 'methods', title: 'Screen print, embroidery, DTF or DTG', brief: 'The four decoration methods and how to choose.', tags: ['methods'],
      facts: ['Zillions decorates apparel and promo products four ways: screen printing, embroidery, DTF transfers and DTG printing.', 'Screen printing suits bold colours at volume.', 'Embroidery suits logos on hats, polos and jackets.', 'DTF transfers give full-colour art on any fabric.', 'DTG printing suits detailed designs from a single piece.', 'Price guides show what common orders cost from 12 to 1,000 pieces.'] },
    { id: 'ordering', title: 'From artwork to proof', brief: 'Choosing a product, adding artwork, seeing the price and approving a proof.', tags: ['process'],
      facts: ['The customer picks a product from the catalogue, adds artwork and sees the price for their quantity as they design.', 'The price is made from the garment, the decoration, any setup and the quantity break.', 'Before anything is printed the customer gets a proof to approve.', 'Nothing goes into production until the customer says yes.', 'Zillions ships across Canada, with free shipping over a set order value.', 'The shipping page shows production times.'] },
    { id: 'quotes', title: 'When a quote is better than the online price', brief: 'Bigger or mixed orders and how to ask.', tags: ['quotes'],
      facts: ['For a bigger or mixed order the customer can ask for a quote.', 'A person on the team sends the quote within one business day.', 'Price guides show what common orders cost from 12 to 1,000 pieces.', 'Nothing is printed until a proof is approved.'] },
    { id: 'event-merch', title: 'Merch for a local event', brief: 'Planning merch around an event date.', tags: ['promotion'],
      facts: ['Production and shipping across Canada take time, shown on the shipping page.', 'Before anything is printed the customer approves a proof.', 'Price guides show what common orders cost from 12 to 1,000 pieces.', 'AdRunners prints and distributes door hangers and flyers around the Greater Toronto Area.', 'AdRunners runs are planned monthly by area.'] }
  ]
};
