// The portals' API client (server: src/server/mobile/portals.ts in the site; contract: src/features/mobile/contract.ts).
// Pure TypeScript like api.ts: no React Native import, so it runs under node --test. A customer call carries the
// customer's bearer token; an investor call carries the investor's own (a separate session, as on the site).
import type { Answer } from './api';
import type { Block } from './blocks';
import type { Side } from './shop-api';
import type { Track } from '@almash/kit/steps';

type Fetch = (url: string, init: { method: string; headers: Record<string, string>; body?: string | FormData }) => Promise<{ status: number; json: () => Promise<unknown> }>;
export interface Upload { uri: string; name: string; type: string }

// ---------------------------------------------------------------- shapes (what the site's pages read)
export interface Profile { email: string; name: string | null; phone: string | null; /** where the last order went */ address?: { line1?: string; line2?: string | null; city?: string; province?: string; postal_code?: string } | null }
export interface Guide { title: string; blurb: string; sections: Array<{ slug: string; title: string; blurb: string; blocks: Block[] }> }
export interface OrderFull {
  id: string; number: string; token: string | null; status: string; customer_name: string; subtotal_cents: number; discount_cents: number; promo_code: string | null; member_discount?: boolean; shipping_cents: number; tax_cents: number;
  total_cents: number; paid_cents: number; refunded_cents: number; owed_cents: number; credit_cents: number; charges: Array<{ id: string; what: string; amount_cents: number; at: string }>; expected_from: string | null; expected_to: string | null; tracking: string | null;
  shipping_address: { line1: string; line2?: string; city: string; province: string; postal_code: string };
  items: Array<{ id: string; product_name: string; color: string; quantity: number; print_method: string; locations: string[]; sizes: Record<string, number>; line_total_cents: number; product_type?: string | null; hex?: string | null; sides?: Side[] }>;
}
export interface Proof { id: string; version: number; status: string; note: string | null; changes_note: string | null; sent_at: string | null; decided_at: string | null; document_id: string; filename: string | null; signed_document_id: string | null; signed_at: string | null }
export interface Claim { number: string; kind: string; status: string; pieces: number; resolution: string | null; created_at: string; tracking: string | null }
export interface OrderExtras { proofs: Proof[]; claims: Claim[]; shipped: boolean; can_report: boolean; sizes: string[]; invoice: boolean }
export interface Tier { code: string; name: string; min_points: number; perks: string[]; occasion_pct: number }
export interface RewardsFull {
  on: boolean; balance: number; points_12m: number; tier: Tier; next: { name: string; needs: number } | null; occasion: { pct: number; why: string; name: string } | null; ladder: Tier[]; ways: Array<{ label: string; points: number }>;
  rules: { cents_per_100: number; min_redeem: number; code_days: number; expire_months: number; birthday_window_days: number; holiday_window_days: number };
  birthday: string | null; codes: Array<{ code: string; value_cents: number; used: boolean; expires_at: string }>; history: Array<{ kind: string; points: number; label: string; at: string }>;
}
export interface Kits { kits: Array<{ code: string; name: string; description: string; points: number }>; requests: Array<{ name: string; status: string; at: string }>; address: { line1?: string; city?: string; province?: string; postal_code?: string } | null }
export interface Referral { on: boolean; code: string; friend_cents: number; min_subtotal_cents: number; points: number; invited: number; earned_points: number; waiting: number }
export type SignBlock = { t: string; text: string };
export interface SignFacts { kind: 'proof' | 'shop' | 'investment'; title: string; blocks: SignBlock[]; status: string; content_sha256: string; signer_name: string; consent_text: string; proof: { version: number; note: string | null; order_number: string; order_token: string; image: boolean } | null }

export interface Qc { enabled: boolean; checked_at: string | null; shots: Array<{ code: string; label: string; before: string; photo_id: string | null; at: string | null }>; checks: Array<{ code: string; label: string }> }
export interface ShopJob {
  id: string; number: string; status: string; issue: string | null; issue_note: string | null; quantity: number; item: string; product_name: string; color: string; print_method: string; locations: string[];
  sizes: Array<{ size: string; qty: number }>; print_due: string | null; ship_due: string | null; /** not in the copy on the phone */ payout_cents?: number; white_label: boolean; ready_to_print: boolean; reprint?: boolean; revenue_cents?: number;
  platform_fee_cents?: number; blanks_cost_cents?: number; qc?: Qc; design_key?: string | null; render_key?: string | null; files?: Array<{ which: string; label: string }>; proof?: { id: string; version: number; content_type: string } | null;
  ship_to?: { name: string; line1?: string; line2?: string; city?: string; province?: string; postal_code?: string } | null;
  blanks?: { po_number: string; status: string; expected_on: string | null; carrier: string | null; tracking: string | null; lines: Array<{ style: string; color: string; size: string; qty: number }> } | null;
  events?: Array<{ at: string; kind: string; actor: string; note: string | null }>;
}
/** A paper of the shop (0246), with its state in words. */
export interface ShopPaper { id: string; kind: string; title: string; status: 'asked' | 'review' | 'approved' | 'returned' | 'replaced' | 'ended'; words: string; file: boolean; filename: string | null; expires_on: string | null; note: string | null; reason: string | null; sent_at: string | null }
export interface ShopPapers { owner: boolean; kinds: Record<string, string>; items: ShopPaper[] }
export interface ShopHome {
  shop: { id: string; name: string; status: string; email: string; phone: string | null; contact_name: string | null; address: Record<string, string>; capabilities: string[]; service_provinces: string[]; capacity_per_day: number;
    turnaround_days: number | null; agreement_signed_at: string | null; open_pieces: number; role: 'owner' | 'staff' };
  rates: Array<{ method: string; unit_cents: number; extra_location_cents: number; setup_cents: number }>;
  /** these three are not in an older copy on the phone (0245) */
  notice?: { text: string; href: string; label: string } | null; changes?: string[]; agreement?: { signed: { version: number; document_id: string | null } | null; waiting: { why: string; sign_by: string; late: boolean } | null };
  payout_account: { payouts_enabled: boolean } | null; bank_added: boolean; /** not in an older copy on the phone */ steps?: Track | null; jobs: ShopJob[];
  payouts: Array<{ reference: string; amount_cents: number; status: string; eligible_at: string; sent_at: string | null }>;
}
export interface Payouts { role: 'owner' | 'staff'; payouts: ShopHome['payouts']; payout_account: { payouts_enabled: boolean; currently_due: string[] } | null; bank: { holder: string; last4: string; verified: boolean } | null; test_provider: boolean }
export interface StatementRow { id: string; period_start: string; earned_cents: number; charges_cents: number; paid_cents: number }
/** A charge to the shop or a payment of its Pro plan. */
export interface ChargeRow { id: string; number: string; what: string; amount_cents: number; left_cents: number; status: 'open' | 'paid' | 'void'; at: string; paid_at: string | null; why: string | null }
export interface Statement {
  id: string; shop_name: string; shop_address: string; period_start: string; period_end: string; earned_cents: number; charges_cents: number; paid_cents: number; pending_cents: number;
  jobs: Array<{ number: string; shipped_on: string; item: string; pieces: number; reprint: boolean; earned_cents: number }>;
  charges: Array<{ on: string; reason: string; amount_cents: number }>;
  payouts: Array<{ reference: string; sent_on: string; amount_cents: number; transfer_id: string | null }>;
}
export interface Referrals { code: string; link: string; enabled: boolean; reward_cents: number; after_jobs: number; referred_by: { id: string; name: string } | null;
  rows: Array<{ id: string; shop: string; status: string; amount_cents: number; after_jobs: number; jobs_shipped: number; reference: string | null }> }
export type PlanDo = 'choose' | 'pay' | 'cancel' | 'resume';
export interface PlanCard { key: string; name: string; price: string; now: boolean; blurb: string; lines: Array<{ text: string; has: boolean }>; act: { do: PlanDo; label: string; ask?: string } | null }
export interface StoreRead {
  store: { id: string; slug?: string; name?: string; tagline?: string | null; brand_colors?: { primary: string; secondary: string }; contact_email?: string; contact_phone?: string | null; markup_pct?: number; custom_domain?: string | null; logo_url?: string | null;
    origin: string; free_origin: string; domain_status: string; domain_token: string | null; cname_target: string; platform_fee_pct: number; is_active: boolean; domain_live: boolean; domain_grace_days: number } | null;
  /** Free and Pro as the site words them (src/features/shop/plan-words.ts); null before a store is open */
  plan: { cards: PlanCard[]; notice: { tone: 'info' | 'warn'; text: string } | null; note: string | null; receipts: string[] } | null;
  defaults: { markup_pct: number; markup_max_pct: number; platform_fee_pct: number };
  orders: Array<{ number: string; status: string; customer_name: string; email: string; total_cents: number; created_at: string }>; customers: number;
  owner: boolean; shop_status: string; shop_email: string; shop_name: string; root: string;
}

export interface LibraryItem { id: string; title: string; kind: string; version: number; file_kind: 'pdf' | 'link'; updated_at: string; updated_on: string; link_url: string | null; size_bytes?: number | null }
export interface InvestorHome {
  business: string; me: { id: string; name: string; email: string; unread: number; notices: Array<{ item: string; version: number; title: string; at: string; read: boolean }> };
  library: { kinds: Array<{ key: string; label: string; items: LibraryItem[] }> }; feed: Array<{ id: string; title: string; date: string | null; points: string[] }>;
}
export interface Investment { id: string; number: string; amount_cents: number; yearly_bps: number; status: string; invested_on: string | null; lockup_end: string | null; invested_now_cents: number; earned_cents: number; paid_cents: number; owing_cents: number;
  returns: Array<{ month: string; return_cents: number; mode: 'pay' | 'reinvest'; payment_date: string | null; paid_at: string | null }> }
export interface ModelYear { year: number; actualMonths: number; orders: number; sales: number; grossProfit: number; grossMargin: number; opex: number; ebitda: number; investorReturns: number; netIncome: number; closingCash: number }
export interface ModelMonth { month: string; kind: string; orders: number; sales: number; grossProfit: number; opex: Record<string, number>; ebitda: number; investorReturns: number; closingCash: number }
export interface InvestorPage {
  portal: { id: string; name: string; investments: Investment[]; years: number[]; settings: { yearly_bps: number; lockup_months: number; payment_day: number; min_cents: number }; model: { search: Array<{ month: string; clicks: number; impressions: number; pages: number }> } };
  model: { base: { month: string | null; orders: number; orderValue: number; productionPct: number; source: Record<string, string | undefined> }; years: ModelYear[]; months: ModelMonth[]; breakEven: string | null; warnings: string[] }; notify_token: string | null; today: string;
}
export interface CalcResult { lockupEndDate: string; firstPaymentDate: string | null; totalPaidCents: number; finalInvestedCents: number; endDate: string; months: Array<{ n: number; month: string; openingCents: number; returnCents: number; mode: 'pay' | 'reinvest'; paymentDate: string | null }> }

/** A file the server sends as bytes (a PDF or a picture): its address and the token kind that opens it. */
export type FileRef = { path: string; as: 'customer' | 'investor' | 'none' };

/** The caller: bearer tokens by kind, JSON or multipart bodies, the same answer shape as api.ts. */
export function createPortalApi(base: string, build: number, tokens: { customer: () => Promise<string | null>; investor: () => Promise<string | null> }, f: Fetch = fetch as unknown as Fetch) {
  async function call<T>(as: 'customer' | 'investor' | 'none', method: 'GET' | 'POST', path: string, body?: unknown, upload?: FormData): Promise<Answer<T>> {
    const token = as === 'none' ? null : await tokens[as]();
    const headers: Record<string, string> = { accept: 'application/json', 'x-zillions-build': String(build) };
    if (token) headers.authorization = `Bearer ${token}`;
    if (body !== undefined) headers['content-type'] = 'application/json';
    try {
      const r = await f(`${base}${path}`, { method, headers, body: upload ?? (body === undefined ? undefined : JSON.stringify(body)) });
      const j = (await r.json().catch(() => null)) as Answer<T> | null;
      if (j && typeof j === 'object' && 'ok' in j) return j;
      return { ok: false, code: 'refused', error: 'Something went wrong. Try again.' };
    } catch {
      return { ok: false, code: 'offline', error: 'No connection. Check your signal and try again.' };
    }
  }
  const c = <T,>(path: string) => call<T>('customer', 'GET', path);
  const p = <T,>(path: string, body: unknown = {}) => call<T>('customer', 'POST', path, body);
  const i = <T,>(path: string) => call<T>('investor', 'GET', path);
  const q = encodeURIComponent;
  const msg = { message: '' };
  /** A multipart upload: fields and files (a file is read from its uri by the phone). */
  const form = (fields: Record<string, string>, files: Array<[string, Upload]>) => {
    const fd = new FormData();
    for (const [k, v] of Object.entries(fields)) fd.append(k, v);
    for (const [k, u] of files) fd.append(k, u as unknown as Blob);   // React Native reads { uri, name, type } as a file
    return fd;
  };
  return {
    profile: () => c<Profile>('/profile'),
    askEmail: (email: string) => p<typeof msg>('/profile/email', { email }),
    confirmEmail: (t: string) => p<typeof msg>('/profile/email-confirm', { t }),
    saveProfile: (b: { name: string; phone: string }) => p<typeof msg>('/profile', b),
    guide: (portal: 'customer' | 'print-shop') => c<Guide>(`/guide?portal=${portal}`),
    orderFull: (n: string) => c<OrderFull>(`/orders/${q(n)}`),
    orderExtras: (n: string) => c<OrderExtras>(`/orders/${q(n)}/extras`),
    proofLink: (n: string) => p<{ token: string }>(`/orders/${q(n)}/proof-link`),
    rewardsFull: () => c<RewardsFull>('/rewards'),
    kits: () => c<{ kits: Kits; referral: Referral }>('/rewards/kits'),
    redeem: (points: number) => p<typeof msg>('/rewards/redeem', { points }),
    giveBack: (code: string) => p<typeof msg>('/rewards/cancel', { code }),
    birthday: (birthday: string) => p<typeof msg>('/rewards/birthday', { birthday }),
    kit: (b: Record<string, string>) => p<typeof msg>('/rewards/kit', b),
    signFacts: (token: string) => call<SignFacts>('none', 'GET', `/sign?token=${q(token)}`),
    sign: (b: { token: string; name: string; consent: boolean; content: string }) => call<typeof msg>('none', 'POST', '/sign', b),
    signChanges: (token: string, note: string) => call<typeof msg>('none', 'POST', '/sign/changes', { token, note }),
    shopHome: () => c<{ email: string; home: ShopHome | null }>('/shop/home'),
    shopJob: (id: string) => c<ShopJob>(`/shop/jobs/${q(id)}`),
    shopProfile: (b: Record<string, string | boolean>) => p<typeof msg>('/shop/profile', b),
    shopPayouts: () => c<Payouts>('/shop/payouts'),
    shopBank: (b: { holder: string; institution_no: string; transit_no: string; account_no: string }) => p<typeof msg>('/shop/bank', b),
    shopPayoutSetup: () => p<{ url: string | null }>('/shop/payout-setup'),
    shopStore: () => c<StoreRead>('/shop/store'),
    saveStore: (fields: Record<string, string>, logo: Upload | null) => call<typeof msg>('customer', 'POST', '/shop/store', undefined, form(fields, logo ? [['logo', logo]] : [])),
    shopPlan: (what: PlanDo) => p<{ message: string; url: string | null }>('/shop/plan', { do: what }),
    statements: () => c<{ rows: StatementRow[]; charges?: ChargeRow[] }>('/shop/statements'),
    statement: (id: string) => c<Statement>(`/shop/statements/${q(id)}`),
    referrals: () => c<Referrals>('/shop/referrals'),
    shopPapers: () => c<ShopPapers>('/shop/documents'),
    sendPaper: (fields: Record<string, string>, file: Upload) => call<typeof msg>('customer', 'POST', '/shop/documents', undefined, form(fields, [['file', file]])),
    agreementStart: () => p<{ token: string }>('/shop/agreement/start'),
    investorLink: (email: string) => call<{ sent: boolean }>('none', 'POST', '/investor/link', { email }),
    investorVerify: (t: string) => call<{ token: string; expires_in_days: number }>('none', 'POST', '/investor/verify', { t }),
    investorSignOut: () => call<Record<string, never>>('investor', 'POST', '/investor/sign-out', {}),
    investorHome: () => i<InvestorHome>('/investor/home'),
    investorRead: () => call<Record<string, never>>('investor', 'POST', '/investor/updates/read', {}),
    investorOpen: (id: string) => i<{ kind: 'file' | 'link'; url: string }>(`/investor/documents/${q(id)}/open`),
    investorPage: (token: string) => call<InvestorPage>('none', 'GET', `/investor/page?token=${q(token)}`),
    investorCalc: (b: { token: string; amount: string; mode: string; years: number; date: string }) => call<CalcResult>('none', 'POST', '/investor/calc', b),
    // files the server sends as bytes: download with the right token, then hand to the phone's share sheet
    invoice: (n: string): FileRef => ({ path: `/orders/${q(n)}/invoice`, as: 'customer' }),
    orderFile: (n: string, doc: string): FileRef => ({ path: `/orders/${q(n)}/file?doc=${q(doc)}`, as: 'customer' }),
    proofImage: (token: string): FileRef => ({ path: `/sign/proof?token=${q(token)}`, as: 'none' }),
    shopFile: (id: string, which: string): FileRef => ({ path: `/shop/jobs/${q(id)}/file?which=${which}`, as: 'customer' }),
    shopPaper: (id: string): FileRef => ({ path: `/shop/documents/${q(id)}/file`, as: 'customer' }),
    shopAgreement: (): FileRef => ({ path: '/shop/agreement/copy', as: 'customer' }),
    qcPhoto: (id: string): FileRef => ({ path: `/shop/qc/${q(id)}`, as: 'customer' }),
    statementPdf: (token: string, year: number): FileRef => ({ path: `/investor/statement?token=${q(token)}&year=${year}`, as: 'none' })
  };
}
export type PortalApi = ReturnType<typeof createPortalApi>;

/** The one-time token of an investor sign-in link (https://zillions.ink/investor/in/<token>), else null. */
export function investorLinkToken(address: string | null | undefined): string | null {
  const m = /^(?:https:\/\/(?:www\.)?zillions\.ink)?\/investor\/in\/([A-Za-z0-9_-]{43})(?:[?#]|$)/.exec(address ?? '');
  return m ? m[1]! : null;
}
/** Dollars from the field, as the site's form reads them: "12.50" to 1250 cents; null when it is not money. */
export const toCents = (s: string): number | null => { const t = s.replace(/[$,\s]/g, ''); return /^\d+(\.\d{1,2})?$/.test(t) ? Math.round(Number(t) * 100) : null; };
/** Cents as a dollar figure for a field ("1250" to "12.50"). */
export const dollars = (c: number | undefined) => (c === undefined ? '' : (c / 100).toFixed(2));
/** The shop profile as the flat fields the site's form sends (server: shopFields). */
export function profileFields(v: { contact_name: string; phone: string; line1: string; line2: string; city: string; province: string; postal_code: string; capacity_per_day: string; turnaround_days: string; service_provinces: string;
  methods: Record<string, { on: boolean; rate: string; extra: string; setup: string }> }): Record<string, string | boolean> {
  const o: Record<string, string | boolean> = { contact_name: v.contact_name, phone: v.phone, line1: v.line1, line2: v.line2, city: v.city, province: v.province, postal_code: v.postal_code,
    capacity_per_day: v.capacity_per_day, turnaround_days: v.turnaround_days, service_provinces: v.service_provinces };
  for (const [m, x] of Object.entries(v.methods)) { if (x.on) o[`cap_${m}`] = true; o[`rate_${m}`] = x.rate; o[`extra_${m}`] = x.extra; o[`setup_${m}`] = x.setup; }
  return o;
}
