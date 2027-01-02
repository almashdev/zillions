import { typedMoney } from '@/lib/typed-money';
import 'server-only';
import { CONSENT_TEXT } from '@almash/kit/esign';
import { renderGuide } from '@almash/kit/guides';
import { documentGet, investorCookie, investorEmail, investorLibrary, investorNoticesRead, newToken as kitToken, sha256Hex } from '@almash/kit/investor';
import { clientIp } from '@/lib/client-ip';
import { invoiceResponse, type Invoice } from '@/lib/invoice';
import type { Block } from '@/features/mobile/blocks';
import { htmlToBlocks } from '@/features/mobile/screens';
import { readLink } from '@/features/mobile/contract';
import { readInputs, runModel } from '@/features/investors/model';
import { computeReturns } from '@/features/investors/returns';
import customerGuide from '../../../docs/guides/content/customer.json';
import printShopGuide from '../../../docs/guides/content/print-shop.json';
import { call, dbMessage } from '../db';
import { env } from '../env';
import { askEmailChange, confirmEmailChange } from '../email-change';
import { myOrders } from '../my-orders';
import { freshProofLink, askChanges, proofForSign, sign, signFacts } from '../proofs';
import { lineFiles } from '@/lib/editor/sides';
import { qcPhotoFile, shopAgreementCopy, shopHome, shopJob, shopJobFile, shopPayoutRefresh, shopPayoutSetup, startShopAgreement, type ShopHome } from '../fulfilment';
import { investorFeedItems, investorDeps, BUSINESS } from '../investor';
import { investorPortal, investorStatementPdf } from '../investors';
import { claimPhoto, submitClaim } from '../claims';
import { uploadKey } from '@almash/kit/uploads/server';
import { planAdapter, shopPlanDo } from '../plans';
import { planCards, shopPlan, type PlanStore } from '@/features/shop/plan-words';
import { addQcPhoto, shopBankSave, shopJobStep, shopProfileSave, shopStoreSave } from '../shop-core';
import { serveStored } from '../storage';
import { MAX_SHOP_DOCUMENT_BYTES, shopDocumentAdd, shopDocumentFile, shopDocuments } from '../shop-documents';
import { DOCUMENT_KINDS, DOCUMENT_STATUS } from '@/features/shop/documents';
import { feeWords, termsNotice } from '@/features/shop/terms';
import { longDay } from '@/lib/clock';
import { sha256, type Customer } from '../session';
import type { InvestorMe } from '@almash/kit/investor';
import { fail, ok, readBody } from './respond';
import { isoDay } from '@almash/kit/time';

// The native app's API for the account extras, the print shop portal and the investor portal (REQ-094). Each handler
// calls the same server function or database function the site's page or action calls; the customer always comes from
// the bearer token and the database checks the shop and the order on every call.
export type Ctx = { req: Request; url: URL; id: string | null; me: Customer | null; investor: InvestorMe | null; token: string | null };
export type Handler = (c: Ctx) => Promise<Response>;

const UUID = /^[0-9a-f-]{36}$/;
const ORDER = /^[A-Z]{1,4}-\d{1,12}$/;
const LINK = /^[A-Za-z0-9_-]{20,100}$/;
const obj = (b: unknown): Record<string, unknown> => (b && typeof b === 'object' ? (b as Record<string, unknown>) : {});
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');
/** A JSON map as the form the site's server code reads (strings; true is "on"; a list is several values). */
function formOf(b: Record<string, unknown>, extra: Record<string, string> = {}): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(b).slice(0, 80)) {
    if (!/^[A-Za-z0-9_]{1,40}$/.test(k)) continue;
    if (Array.isArray(v)) for (const x of v.slice(0, 20)) f.append(k, String(x).slice(0, 2000));
    else if (v === true) f.set(k, 'on');
    else if (typeof v === 'string' || typeof v === 'number') f.set(k, String(v).slice(0, 2000));
  }
  for (const [k, v] of Object.entries(extra)) f.set(k, v);
  return f;
}
const said = (r: { ok: boolean; message: string }, status = 400) => (r.ok ? ok({ message: r.message }) : fail('refused', r.message, status));

async function order(me: Customer, id: string | null) {
  if (!id || !ORDER.test(id)) return null;
  return (await myOrders<{ id: string; number: string; token: string | null; status: string; items: Array<{ sizes?: Record<string, number> }> }>(me.id, id))[0] ?? null;
}

// ---------------------------------------------------------------- guides (docs/guides/content, as the site's /account/guide and /shop/guide)
function guideBlocks(g: typeof customerGuide) {
  const html = renderGuide(g.sections.map((s) => ({ id: s.slug, slug: s.slug, kind: s.kind, title: s.title, body_md: s.body_md }))).html;
  return { title: g.title, blurb: g.blurb, sections: g.sections.map((s) => ({ slug: s.slug, title: s.title, blurb: s.blurb ?? '', blocks: htmlToBlocks(`<html><body><main>${html[s.slug] ?? ''}</main></body></html>`, env.origin).blocks as Block[] })) };
}

// ---------------------------------------------------------------- the shop member (a customer whose email is on a shop's member list)
const shopOf = (me: Customer): Promise<ShopHome | null> => shopHome(me.id);
const NOT_SHOP = () => fail('refused', 'This email is not a member of an approved print shop.', 403);

function ownerOnly(h: Handler): Handler {
  return async (c) => { const home = await shopOf(c.me!); if (!home) return NOT_SHOP(); if (home.shop.role !== 'owner') return fail('refused', 'Only the shop owner can do this.', 403); return h(c); };
}

export const PORTAL_HANDLERS: Record<string, Handler> = {
  // ------------------------------------------------ account
  'GET /profile': async ({ me }) => ok((await call<{ email: string; name: string | null; phone: string | null; address: Record<string, string | null> | null }>('customer_profile', me!.id)) ?? { email: me!.email, name: me!.name, phone: null, address: null }),
  'POST /profile': async ({ req, me }) => {
    const b = obj(await readBody(req));
    await call('customer_profile_set', me!.id, { name: text(b.name, 200), phone: text(b.phone, 40) });
    return ok({ message: 'Saved.' });
  },
  'POST /profile/email': async ({ req, me }) => ok({ message: await askEmailChange(me!.id, text(obj(await readBody(req)).email, 254), env.origin) }),
  'POST /profile/email-confirm': async ({ req, token }) => ok({ message: await confirmEmailChange(text(obj(await readBody(req)).t, 100), token) }),
  'GET /guide': async ({ url }) => ok(guideBlocks(url.searchParams.get('portal') === 'print-shop' ? printShopGuide : customerGuide)),
  'GET /orders/:id/extras': async ({ me, id }) => {
    const o = await order(me!, id);
    if (!o) return fail('not_found', 'This order is not on your account.', 404);
    const shipped = o.status === 'shipped' || o.status === 'delivered';
    const [proofs, claims] = await Promise.all([o.token ? call<unknown[]>('order_proofs_public', o.token) : [], shipped ? call<Array<{ status: string }>>('customer_claims', me!.id, o.number) : []]);
    const sizes = [...new Set(o.items.flatMap((i) => Object.keys(i.sizes ?? {}).filter((k) => Number(i.sizes![k]) > 0).map((k) => k.toUpperCase())))];
    return ok({ proofs, claims, shipped, can_report: shipped && !claims.some((c) => c.status === 'open'), sizes: sizes.length ? sizes : ['OS'], invoice: !!o.token && o.status !== 'cancelled' && o.status !== 'new' });
  },
  'GET /orders/:id/invoice': async ({ me, id }) => {
    const o = await order(me!, id);
    const inv = o?.token && o.status !== 'cancelled' ? await call<Invoice | null>('order_invoice_by_token', o.token) : null;
    return inv ? invoiceResponse(inv) : fail('not_found', 'No invoice for this order.', 404);
  },
  'GET /orders/:id/file': async ({ me, id, url }) => {
    const o = await order(me!, id), doc = url.searchParams.get('doc') ?? '';
    if (!o?.token || !UUID.test(doc)) return fail('not_found', 'This file was not found.', 404);
    return serveStored(await call('order_document_by_token', o.token, doc));
  },
  'POST /orders/:id/proof-link': async ({ me, id }) => {
    const o = await order(me!, id);
    const token = o?.token ? await freshProofLink(o.token).catch(() => null) : null;
    return token ? ok({ token }) : fail('not_found', 'There is no proof waiting for you.', 404);
  },
  'POST /orders/:id/claim': async ({ req, me, id }) => {
    if (!id || !ORDER.test(id)) return fail('not_found', 'This order is not on your account.', 404);
    const r = await submitClaim(me!.id, req, id);
    return r.ok ? ok({ message: r.message }) : fail(r.status === 429 ? 'rate' : 'refused', r.message, r.status);
  },
  'GET /rewards/kits': async ({ me }) => {
    const [kits, referral] = await Promise.all([call('customer_reward_kits', me!.id), call('customer_referral', me!.id)]);
    return ok({ kits, referral });
  },
  'POST /rewards/redeem': async ({ req, me }) => {
    const points = Number(String(obj(await readBody(req)).points ?? '').replace(/[,\s]/g, ''));
    if (!Number.isInteger(points) || points <= 0) return fail('bad_request', 'Give the points to use, like 500.', 400);
    const r = await call<Record<string, unknown>>('customer_rewards_redeem', me!.id, points);
    return ok({ message: `Your code is ${String(r.code)}. Enter it at checkout.` });
  },
  'POST /rewards/cancel': async ({ req, me }) => {
    const r = await call<Record<string, unknown>>('customer_rewards_cancel', me!.id, text(obj(await readBody(req)).code, 40));
    return ok({ message: `Done. ${String(r.points)} points are back.` });
  },
  'POST /rewards/birthday': async ({ req, me }) => {
    const d = text(obj(await readBody(req)).birthday, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return fail('bad_request', 'Give your date of birth.', 400);
    await call('customer_birthday_set', me!.id, d);
    return ok({ message: 'Saved. Happy early birthday.' });
  },
  'POST /rewards/kit': async ({ req, me }) => {
    const b = obj(await readBody(req)), p: Record<string, string> = {};
    for (const k of ['kit', 'size', 'line1', 'city', 'province', 'postal_code']) p[k] = text(b[k], 200);
    await call('customer_reward_kit', me!.id, p);
    return ok({ message: 'Done. Your kit will be mailed within a few business days.' });
  },

  // ------------------------------------------------ e-sign by link token (the link is the key)
  'GET /sign': async ({ url }) => {
    const token = url.searchParams.get('token') ?? '';
    const f = LINK.test(token) ? await signFacts(token).catch(() => null) : null;
    if (!f) return fail('not_found', 'This link is not valid.', 404);
    const kind = f.subject.startsWith('order:') ? 'proof' : f.subject.startsWith('print_shop:') ? 'shop' : f.subject.startsWith('investment:') ? 'investment' : null;
    if (!kind) return fail('not_found', 'This link is not valid.', 404);
    const p = kind === 'proof' ? await proofForSign(token).catch(() => null) : null;
    if (kind === 'proof' && !p) return fail('not_found', 'This link is not valid.', 404);
    return ok({ kind, title: f.agreement.title, blocks: f.blocks.filter((b) => b.t !== 'title'), status: f.status, content_sha256: f.content_sha256, signer_name: f.signer_name, consent_text: CONSENT_TEXT,
      proof: p ? { version: p.version, note: p.note, order_number: p.order_number, order_token: p.order_token, image: p.content_type === 'image/png' || p.content_type === 'image/jpeg' } : null });
  },
  'POST /orders/:id/claim-photo': async ({ req, me, id }) => {
    if (!id || !ORDER.test(id)) return fail('not_found', 'This order is not on your account.', 404);
    const r = await claimPhoto(me!.id, req, id);
    return r.ok ? ok({ id: r.id }) : fail(r.status === 429 ? 'rate' : 'refused', r.message, r.status);
  },
  'GET /sign/proof': async ({ url }) => serveStored(await proofForSign(url.searchParams.get('token') ?? '').catch(() => null)),
  'POST /sign': async ({ req }) => {
    const b = obj(await readBody(req, 4000));
    const token = text(b.token, 64), content = text(b.content, 64);
    if (!token || !/^[0-9a-f]{64}$/.test(content)) return fail('bad_request', 'This page could not be read. Reload it and try again.', 400);
    try {
      const r = await sign(token, text(b.name, 120).trim(), b.consent === true, content, clientIp((n) => req.headers.get(n)), req.headers.get('user-agent')?.slice(0, 400) ?? null);
      return r.ok ? ok({ message: 'Signed.' }) : fail('refused', r.message, 400);
    } catch (e) { return fail('refused', e instanceof Error && /does not match what was sent/.test(e.message) ? e.message : dbMessage(e), 400); }
  },
  'POST /sign/changes': async ({ req }) => {
    const b = obj(await readBody(req, 6000));
    const token = text(b.token, 64);
    if (!token) return fail('bad_request', 'This page could not be read. Reload it and try again.', 400);
    const r = await askChanges(token, text(b.note, 2000).trim());
    return r.ok ? ok({ message: 'Sent.' }) : fail('refused', 'This link is not valid.', 400);
  },

  // ------------------------------------------------ print shop
  // what waits, and the changes of its terms, in the words of the site (0245)
  'GET /shop/home': async ({ me }) => { const home = await shopOf(me!); return ok({ email: me!.email, home: home && { ...home, notice: termsNotice(home.agreement, home.fees, home.documents_due, longDay), changes: home.fees.changes.map((c) => feeWords(c, longDay)) } }); },
  'GET /shop/documents': async ({ me }) => {
    const v = await shopDocuments(me!.id);
    return v ? ok({ owner: v.owner, kinds: DOCUMENT_KINDS, items: v.items.map((d) => ({ ...d, words: DOCUMENT_STATUS[d.status] })) }) : NOT_SHOP();
  },
  'POST /shop/documents': ownerOnly(async ({ req, me }) => {
    if (Number(req.headers.get('content-length') ?? '0') > MAX_SHOP_DOCUMENT_BYTES + 100_000) return fail('bad_request', 'The file is larger than 20 MB.', 413);
    const form = await req.formData().catch(() => null), file = form?.get('file');
    if (!form || !(file instanceof File)) return fail('bad_request', 'Choose a PDF, PNG or JPEG file first.', 400);
    return said(await shopDocumentAdd(me!.id, { kind: text(form.get('kind'), 40), title: text(form.get('title'), 200), expires_on: text(form.get('expires_on'), 20) }, file.name, new Uint8Array(await file.arrayBuffer())));
  }),
  'GET /shop/documents/:id/file': async ({ me, id }) => shopDocumentFile(me!.id, id ?? ''),
  'GET /shop/agreement/copy': async ({ me }) => shopAgreementCopy(me!.id),
  'GET /shop/jobs/:id': async ({ me, id }) => {
    const j = await shopJob(me!.id, id ?? '');
    return j ? ok({ ...j, files: lineFiles(j.specs, j.design_key, j.render_key).map(({ which, label }) => ({ which, label })) }) : fail('not_found', 'This job is not on your list.', 404);
  },
  'POST /shop/jobs/:id/act': async ({ req, me, id }) => {
    const b = obj(await readBody(req));
    const r = await shopJobStep(me!.id, formOf({ carrier: b.carrier, tracking: b.tracking, kind: b.kind, note: b.note, checks: Array.isArray(b.checks) ? b.checks : [] }, { id: id ?? '', _do: text(b.step, 40) }), uploadKey(req.headers));
    return r.status === 429 ? fail('rate', r.message, 429) : said(r, r.status);
  },
  'POST /shop/jobs/:id/qc': async ({ req, me, id }) => {
    const r = await addQcPhoto(me!.id, req, id ?? '');
    return r.ok ? ok({ message: r.message }) : fail(r.status === 429 ? 'rate' : 'refused', r.message, r.status);
  },
  'GET /shop/jobs/:id/file': async ({ me, id, url }) => shopJobFile(me!.id, id ?? '', url.searchParams.get('which') ?? ''),
  'GET /shop/qc/:id': async ({ me, id }) => qcPhotoFile(id ?? '', me!.id),
  'POST /shop/profile': ownerOnly(async ({ req, me }) => said(await shopProfileSave(me!.id, formOf(obj(await readBody(req)))))),
  'GET /shop/payouts': async ({ me }) => {
    const home = await shopOf(me!);
    if (!home) return NOT_SHOP();
    const bank = await call<{ holder: string; last4: string; verified: boolean } | null>('shop_bank', me!.id);
    return ok({ role: home.shop.role, payouts: home.payouts, payout_account: home.payout_account, bank, test_provider: process.env.APP_ENV !== 'production' });
  },
  'POST /shop/bank': ownerOnly(async ({ req, me }) => {
    const b = obj(await readBody(req));
    return said(await shopBankSave(me!.id, formOf({ holder: b.holder, institution_no: b.institution_no, transit_no: b.transit_no, account_no: b.account_no })));
  }),
  'POST /shop/payout-setup': ownerOnly(async ({ me }) => {
    const home = (await shopOf(me!))!;
    try {
      const url = await shopPayoutSetup(home, env.origin);
      if (url.endsWith('?back=1')) { await shopPayoutRefresh(home).catch(() => undefined); return ok({ url: null }); }
      return ok({ url });
    } catch { return fail('refused', 'Payout setup is not open right now. Try again later or write to us.', 422); }
  }),
  'GET /shop/store': async ({ me }) => {
    const home = await shopOf(me!);
    if (!home) return NOT_SHOP();
    const r = await call<{ store: PlanStore | null }>('shop_store', me!.id), cards = planAdapter() !== null;
    return ok({ ...r, plan: r.store && planCards(shopPlan(r.store, cards), cards), owner: home.shop.role === 'owner', shop_status: home.shop.status, shop_email: home.shop.email, shop_name: home.shop.name, root: env.rootDomain });
  },
  'POST /shop/store': ownerOnly(async ({ req, me }) => {
    if (Number(req.headers.get('content-length') ?? '0') > 2_500_000) return fail('bad_request', 'The logo is larger than 2 MB. Save a smaller PNG or JPEG.', 413);
    const form = await req.formData().catch(() => null);
    return form ? said(await shopStoreSave(me!.id, form)) : fail('bad_request', 'That request could not be read.', 400);
  }),
  'POST /shop/plan': ownerOnly(async ({ me, req }) => {
    const b = obj(await readBody(req)), { path, ...r } = await shopPlanDo(me!.id, text(b.do, 10));
    return r.ok ? ok({ message: r.message, url: path ? `${env.origin}${path}` : null }) : fail('refused', r.message, 422);
  }),
  'GET /shop/statements': async ({ me }) => {
    const [rows, charges] = await Promise.all([call<unknown[] | null>('shop_statements', me!.id), call<unknown[] | null>('shop_charges', me!.id)]);
    return ok({ rows: rows ?? [], charges: charges ?? [] });
  },
  'GET /shop/statements/:id': async ({ me, id }) => {
    const s = UUID.test(id ?? '') ? await call('shop_statement', me!.id, id) : null;
    return s ? ok(s) : fail('not_found', 'This statement was not found.', 404);
  },
  'GET /shop/referrals': async ({ me }) => {
    const r = await call('shop_referrals', me!.id);
    return r ? ok(r) : NOT_SHOP();
  },
  'POST /shop/agreement/start': async ({ me }) => {
    try { return ok({ token: await startShopAgreement(me!.id) }); }
    catch { return fail('refused', 'The agreement could not be opened. Add your rates first, then try again.', 422); }
  },

  // ------------------------------------------------ investor (the site's investor session as a bearer token)
  'POST /investor/link': async ({ req }) => {
    const r = readLink(await readBody(req));
    if (!r.ok) return fail('bad_request', r.message, 400);
    const d = investorDeps(), t = await kitToken();
    const m = investorEmail(d.brand, { kind: 'sign_in', link: new URL(`/investor/in/${t.token}`, d.brand.origin).toString() });
    await d.call('sign_in_request', { email: r.email, link_sha256: t.sha256, subject: m.subject, html: m.html, text: m.text }).catch(() => undefined);
    return ok({ sent: true });   // the same answer whether or not the address is an investor's
  },
  'POST /investor/verify': async ({ req }) => {
    const t = text(obj(await readBody(req)).t, 100);
    if (!/^[A-Za-z0-9_-]{43}$/.test(t)) return fail('refused', 'This sign-in link has expired or was already used. Ask for a new one.', 401);
    const s = await kitToken();
    const r = await investorDeps().call<{ ok: boolean }>('sign_in_use', { link_sha256: await sha256Hex(t), session_sha256: s.sha256 }).catch(() => ({ ok: false }));
    return r.ok ? ok({ token: s.token, expires_in_days: 14 }) : fail('refused', 'This sign-in link has expired or was already used. Ask for a new one.', 401);
  },
  'POST /investor/sign-out': async ({ token }) => { await investorDeps().call('sign_out', { session: await sha256Hex(token!) }).catch(() => undefined); return ok({}); },
  'GET /investor/home': async ({ investor, token }) => ok({ business: BUSINESS, me: investor, library: await investorLibrary(investorDeps(), token!), feed: investorFeedItems() }),
  'POST /investor/updates/read': async ({ token }) => { await investorNoticesRead(investorDeps(), token!); return ok({}); },
  'GET /investor/documents/:id/open': async ({ id, token }) => {
    // the kit's own document route decides (session, 5-minute signed link, or the deck's https link); its redirect is the answer
    const d = investorDeps();
    const r = await documentGet(d, new Request(`${env.origin}/investor/documents/${id}`, { headers: { cookie: `${investorCookie(d)}=${token}` } }), id ?? '');
    const to = r.headers.get('location');
    if (!to || r.status !== 303 || /\/sign-in/.test(to)) return fail('not_found', 'This document was not found.', 404);
    const abs = new URL(to, env.origin).toString();
    return ok({ kind: abs.startsWith(env.origin) ? 'file' : 'link', url: abs });
  },
  'GET /investor/page': async ({ url }) => {
    const token = url.searchParams.get('token') ?? '';
    const v = await investorPortal(token);
    if (!v) return fail('not_found', 'The address may be old or mistyped.', 404);
    const extra = await call<{ pending: unknown; notify_token: string | null } | null>('portal_terms', 'investor', sha256(token)).catch(() => null);
    return ok({ portal: { ...v, model: { search: v.model.search } }, model: runModel(v.model.actuals, readInputs(v.model.inputs), v.model.investors), notify_token: extra?.notify_token ?? null, today: isoDay() });
  },
  'POST /investor/calc': async ({ req }) => {
    const b = obj(await readBody(req, 4000));
    const v = await investorPortal(text(b.token, 100));
    if (!v) return fail('not_found', 'The address may be old or mistyped.', 404);
    const s = v.settings, cents = Math.round(Number(typedMoney(text(b.amount, 20))) * 100), date = text(b.date, 10), years = Number(b.years);
    if (!Number.isFinite(cents) || cents < s.min_cents || cents > 1_000_000_000 || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isInteger(years) || years < 1 || years > 10) return fail('bad_request', 'Give at least the minimum amount and a date.', 400);
    const mode = b.mode === 'reinvest' ? 'reinvest' : b.mode === 'switch' ? 'switch' : 'pay';
    const r = computeReturns({ amountCents: cents, yearlyBps: s.yearly_bps, investmentDate: date, years, lockupMonths: s.lockup_months, paymentDay: s.payment_day, reinvestMonths: mode === 'pay' ? 0 : mode === 'reinvest' ? Infinity : 12 });
    return ok(r);
  },
  'GET /investor/statement': async ({ url }) => investorStatementPdf(url.searchParams.get('token') ?? '', url.searchParams.get('year') ?? '')
};
