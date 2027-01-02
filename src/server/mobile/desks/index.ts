import 'server-only';
import { tidyDesk, type Desk } from '@/features/mobile/desk';
import type { readStaffPath } from '@/features/mobile/contract';
import type { Staff } from '../../session';
import { firstStep } from '@/features/staff/first-step';
import { alertSeen } from '../../alert-seen';
import { closed, text, type Builder } from './kit';

import { adminHome, audit, companyDocuments, deckPage, academySetup, investorsAdmin, ops, adminPayouts, replyChannels, lens, rewards, promos, selfHealing, seo, settings, staffAccess, terms } from './admin';
import { agents } from './agents';
import { today } from './today';
import { alerts } from './alerts';
import { chat, bugReports, guides, academy, academySection, noAccess } from './misc';
import { followUps, inbox, mailAside } from './inbox';
import { order, fulfilment, job, claims, claim } from './ops';
import { documents, documentToSign } from './documents';
import { supplierPrices } from './supplier-prices';
import { replies } from './replies';
import { leads, lead, quotes, quoteNew, quote, customers, customer, reviews, disputes, agreement, workChats, notifications } from './people';
import { money, model, accounting, investors, investor, partners, partner, printShops, printShop, shopStatement, giftCards } from './finance';
import { agreements, agreementText, meetings, prospect, prospects } from './terms';
import { orders, payouts, stores, blanks, social, listings, evidence, dataChecks, reports, visitors } from './queues';
import { invoice, invoiceNew, invoices, invoicesOwing } from './invoices';

// One builder per staff page (src/app/staff/**/page.tsx). Each reads what the site's page reads (the same
// door names and the same rules) and describes it as a desk; the app draws it. A page nobody listed is a 404.
// `:id` takes one segment. The most specific pattern first.
export const DESKS: ReadonlyArray<{ pattern: string; build: Builder }> = [
  { pattern: '/staff', build: today },
  { pattern: '/staff/alerts', build: alerts },
  { pattern: '/staff/agents', build: agents }, { pattern: '/staff/inbox', build: inbox }, { pattern: '/staff/inbox/aside', build: mailAside }, { pattern: '/staff/follow-ups', build: followUps }, { pattern: '/staff/chat', build: chat }, { pattern: '/staff/bug-reports', build: bugReports }, { pattern: '/staff/guides', build: guides },
  { pattern: '/staff/academy', build: academy }, { pattern: '/staff/academy/:slug', build: academySection }, { pattern: '/staff/no-access', build: noAccess },
  { pattern: '/staff/orders', build: orders }, { pattern: '/staff/orders/:id', build: order },
  { pattern: '/staff/fulfilment', build: fulfilment }, { pattern: '/staff/fulfilment/:id', build: job },
  { pattern: '/staff/documents', build: documents }, { pattern: '/staff/documents/:id', build: documentToSign }, { pattern: '/staff/supplier-prices', build: supplierPrices },
  { pattern: '/staff/prospects', build: prospects }, { pattern: '/staff/prospects/:id', build: prospect }, { pattern: '/staff/meetings', build: meetings },
  { pattern: '/staff/claims', build: claims }, { pattern: '/staff/claims/:id', build: claim },
  { pattern: '/staff/leads', build: leads }, { pattern: '/staff/leads/:id', build: lead },
  { pattern: '/staff/quotes', build: quotes }, { pattern: '/staff/quotes/new', build: quoteNew }, { pattern: '/staff/quotes/:id', build: quote },
  { pattern: '/staff/customers', build: customers }, { pattern: '/staff/customers/:id', build: customer }, { pattern: '/staff/replies', build: replies }, { pattern: '/staff/reviews', build: reviews }, { pattern: '/staff/disputes', build: disputes }, { pattern: '/staff/gift-cards', build: giftCards },
  { pattern: '/staff/agreement', build: agreement }, { pattern: '/staff/work-chats', build: workChats }, { pattern: '/staff/notifications', build: notifications },
  { pattern: '/staff/money', build: money }, { pattern: '/staff/money/model', build: model }, { pattern: '/staff/accounting', build: accounting },
  { pattern: '/staff/investors', build: investors }, { pattern: '/staff/investors/:id', build: investor },
  { pattern: '/staff/partners', build: partners }, { pattern: '/staff/partners/:id', build: partner },
  { pattern: '/staff/print-shops', build: printShops }, { pattern: '/staff/print-shops/:id', build: printShop }, { pattern: '/staff/print-shops/:id/statements/:sid', build: shopStatement },
  { pattern: '/staff/invoices/new', build: invoiceNew }, { pattern: '/staff/invoices/owing', build: invoicesOwing }, { pattern: '/staff/invoices/:id', build: invoice },
  { pattern: '/staff/invoices', build: invoices }, { pattern: '/staff/payouts', build: payouts }, { pattern: '/staff/stores', build: stores }, { pattern: '/staff/blanks', build: blanks },
  { pattern: '/staff/social', build: social }, { pattern: '/staff/listings', build: listings }, { pattern: '/staff/evidence', build: evidence },
  { pattern: '/staff/data-checks', build: dataChecks }, { pattern: '/staff/reports', build: reports }, { pattern: '/staff/visitors', build: visitors },
  // the Admin pages (src/app/admin/**/page.tsx), for the Admin role only (see buildDesk)
  { pattern: '/admin', build: adminHome }, { pattern: '/admin/academy', build: academySetup }, { pattern: '/admin/audit', build: audit }, { pattern: '/admin/company-documents', build: companyDocuments },
  { pattern: '/admin/deck', build: deckPage }, { pattern: '/admin/investors', build: investorsAdmin }, { pattern: '/admin/ops', build: ops }, { pattern: '/admin/payouts', build: adminPayouts },
  { pattern: '/admin/agents', build: agents }, { pattern: '/admin/reply-channels', build: replyChannels }, { pattern: '/admin/lens', build: lens }, { pattern: '/admin/rewards', build: rewards }, { pattern: '/admin/promos', build: promos }, { pattern: '/admin/self-healing', build: selfHealing }, { pattern: '/admin/seo', build: seo }, { pattern: '/admin/settings', build: settings },
  { pattern: '/admin/staff-access', build: staffAccess }, { pattern: '/admin/terms', build: terms }, { pattern: '/admin/agreements', build: agreements }, { pattern: '/admin/agreements/:kind', build: agreementText }
];

function match(pattern: string, segs: string[], area: string): string[] | null {
  const parts = pattern.split('/').filter(Boolean);
  const want = parts.slice(1);
  if (want.length !== segs.length || parts[0] !== area) return null;
  const ids: string[] = [];
  for (let i = 0; i < want.length; i++) {
    if (want[i]!.startsWith(':')) ids.push(segs[i]!);
    else if (want[i] !== segs[i]) return null;
  }
  return ids;
}

const FIRST = { '/staff/agreement': 'Sign the staff agreement first. The academy opens after it.', '/staff/academy': 'Pass your academy path first. The rest of the portal opens after it.' };
export async function buildDesk(staff: Staff, p: NonNullable<ReturnType<typeof readStaffPath>>): Promise<Desk | null> {
  const area = p.path.split('/')[1]!;
  for (const d of DESKS) {
    const ids = match(d.pattern, p.segs, area);
    // the site's admin layout sends every other role to /staff: here they get the closed page (the database refuses them too)
    if (!ids) continue;
    if (area === 'admin' && staff.role !== 'admin') return closed(p.path, 'Admin');
    const first = await firstStep(staff.id, p.path);
    // the page a staff member opened in the app reads the alerts that point at it, as on the website
    if (!first) await alertSeen(staff.id, [], p.query.size ? `${p.path}?${p.query}` : p.path);
    const desk = first ? await (first === '/staff/agreement' ? agreement : academy)({ staff, segs: [], query: new URLSearchParams(), path: first }) : await d.build({ staff, segs: ids, query: p.query, path: p.path });
    return desk && tidyDesk(first ? { ...desk, blocks: [text(FIRST[first], false, 'warn'), ...desk.blocks] } : desk);
  }
  return null;
}
