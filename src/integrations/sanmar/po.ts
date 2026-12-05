import type { SanmarConfig, SanmarDb } from './index';

// SanMar Canada Purchase Order 1.0.0 (guide sections "Purchase Order"). The order is priced and invoiced by SanMar from
// the account's own prices and terms; the amounts sent are ignored by them. check mode sends orderType Sample (check only).
export const PO_URL = 'https://edi.atc-apparel.com/pstd/purchaseorder/POService.php';
const NS = 'http://www.promostandards.org/WSDL/PO/1.0.0/';
const SH = 'http://www.promostandards.org/WSDL/PO/1.0.0/SharedObjects/';

export interface PoJob {
  po_id: string; number: string; mode: 'check' | 'live'; tries: number; now: string; carrier: string;
  ship_to: { name?: string; contact?: string; phone?: string; line1?: string; line2?: string; city?: string; province?: string; postal_code?: string };
  lines: Array<{ part_id: string | null; qty: number }>;
  contact: { name: string; phone: string; email: string };
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
/** SanMar rejects a ship-to company name with these characters, and truncates nothing: clean and cut to their limits. */
const BAD_COMPANY = /[@_!#$%^&*()<>/|~[\]{}:"'?]/g;
const cut = (s: string | undefined, n: number) => (s ?? '').replace(BAD_COMPANY, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const digits = (s: string | undefined) => (s ?? '').replace(/\D/g, '').slice(0, 35);
const postal = (s: string | undefined) => (s ?? '').toUpperCase().replace(/\s+/g, '').replace(/^(.{3})(.{3})$/, '$1 $2');

/** Why an order cannot go to SanMar (null when it can). Caught before the call so a person sees the plain reason. */
export function poProblem(j: PoJob): string | null {
  if (j.lines.some((l) => !l.part_id)) return 'A line has no SanMar part number. Import the catalogue again.';
  const t = j.ship_to;
  if (!cut(t.name, 35) || !cut(t.line1, 35) || !cut(t.city, 30) || !/^[A-Za-z]{2}$/.test(t.province ?? '') || !/^[A-Z]\d[A-Z] \d[A-Z]\d$/.test(postal(t.postal_code))) return 'The ship-to address is missing a name, street, city, province or postal code.';
  return null;
}

export function buildSendPo(c: SanmarConfig, j: PoJob): string {
  const t = j.ship_to;
  const orderDate = new Date(j.now).toISOString().replace(/\.\d+Z$/, '+00:00');
  const contact = (type: string, d: string) => `<Contact><contactType xmlns="${SH}">${type}</contactType><ContactDetails xmlns="${SH}">${d}</ContactDetails></Contact>`;
  const lines = j.lines.map((l, i) => `<LineItem><lineNumber>${i + 1}</lineNumber><description>order</description><lineType>New</lineType><Quantity><uom xmlns="${SH}">EA</uom><value xmlns="${SH}">${l.qty}.0</value></Quantity><allowPartialShipments>TRUE</allowPartialShipments><unitPrice>0</unitPrice><lineItemTotal>0</lineItemTotal><productId>${esc(l.part_id ?? '')}</productId></LineItem>`).join('');
  return `<Envelope xmlns="http://schemas.xmlsoap.org/soap/envelope/"><Body><SendPORequest xmlns="${NS}"><wsVersion>1.0.0</wsVersion><id>${esc(c.id)}</id><password>${esc(c.password)}</password>`
    + `<PO><orderType>${j.mode === 'live' ? 'Configured' : 'Sample'}</orderType><orderNumber>${esc(j.number)}</orderNumber><orderDate>${orderDate}</orderDate><totalAmount>0</totalAmount><rush>false</rush><currency>CAD</currency>`
    + `<OrderContactArray>${contact('Order', `<attentionTo>${esc(cut(j.contact.name, 35))}</attentionTo><email>${esc(j.contact.email)}</email><phone>${esc(digits(j.contact.phone))}</phone>`)}`
    + `${contact('Ship', `<attentionTo>${esc(cut(t.contact || t.name, 35))}</attentionTo><companyName>${esc(cut(t.name, 35))}</companyName><address1>${esc(cut(t.line1, 35))}</address1><address2>${esc(cut(t.line2, 35))}</address2><city>${esc(cut(t.city, 30))}</city><region>${esc((t.province ?? '').toUpperCase())}</region><postalCode>${esc(postal(t.postal_code))}</postalCode><country>CA</country><phone>${esc(digits(t.phone))}</phone><comments></comments>`)}</OrderContactArray>`
    + `<ShipmentArray><Shipment><allowConsolidation xmlns="${SH}">FALSE</allowConsolidation><blindShip xmlns="${SH}">FALSE</blindShip><packingListRequired xmlns="${SH}">FALSE</packingListRequired><FreightDetails xmlns="${SH}"><carrier>${esc(j.carrier)}</carrier><service>GROUND</service></FreightDetails><ShipTo xmlns="${SH}"><customerPickup>FALSE</customerPickup><ContactDetails/><shipmentId>1</shipmentId></ShipTo></Shipment></ShipmentArray>`
    + `<LineItemArray>${lines}</LineItemArray></PO></SendPORequest></Body></Envelope>`;
}

const tag = (xml: string, name: string) => new RegExp(`<(?:[\\w-]+:)?${name}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:[\\w-]+:)?${name}>`).exec(xml)?.[1]?.trim() ?? '';
/** transactionId: a number is an order placed (in check mode, a pass); missing or 0 is a refusal, with the service message. */
export function parseSendPo(xml: string): { ok: boolean; transactionId: string; message: string } {
  const transactionId = tag(xml, 'transactionId');
  const ok = /^[1-9]\d*$/.test(transactionId) || (/^(true|success)$/i.test(transactionId));
  const message = [...xml.matchAll(/<(?:[\w-]+:)?ServiceMessage>([\s\S]*?)<\/(?:[\w-]+:)?ServiceMessage>/g)].map((m) => `${tag(m[1], 'code')} ${tag(m[1], 'description')}`.trim()).filter(Boolean).join('; ');
  return { ok, transactionId, message: message || (ok ? '' : 'SanMar did not accept the order.') };
}

/** One waiting order per call. A network failure is tried again later; SanMar's refusal is final and a person sees it. */
export async function submitNextPo(o: { config: SanmarConfig; url?: string; fetchImpl?: typeof fetch; db: SanmarDb }): Promise<'none' | 'ok' | 'refused' | 'retry'> {
  const j = await o.db.call<PoJob | null>('sanmar_po_next');
  if (!j) return 'none';
  const bad = poProblem(j);
  if (bad) { await o.db.call('sanmar_po_result', j.po_id, { ok: false, message: bad }); return 'refused'; }
  try {
    const r = await (o.fetchImpl ?? fetch)(o.url ?? PO_URL, { method: 'POST', headers: { 'content-type': 'text/xml; charset=utf-8', soapaction: 'sendPO' }, body: buildSendPo(o.config, j), signal: AbortSignal.timeout(60_000) });
    const xml = await r.text();
    if (r.status >= 500 && !xml.includes('ServiceMessage')) throw new Error(`SanMar answered ${r.status}`);
    const a = parseSendPo(xml);
    await o.db.call('sanmar_po_result', j.po_id, { ok: a.ok, mode: j.mode, transaction_id: a.transactionId, message: a.message });
    return a.ok ? 'ok' : 'refused';
  } catch (e) {
    await o.db.call('sanmar_po_result', j.po_id, { ok: false, retry: true, message: (e instanceof Error ? e.message : String(e)).slice(0, 300) });
    return 'retry';
  }
}
