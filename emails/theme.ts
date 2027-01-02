// The Zillions email theme: one layout for every email this business sends (customer, staff, supplier, hiring).
// Brand: black header with the white Zillions logo, red accent, Barlow with safe fallbacks, plain short sentences.
// No other brand's name, colour or logo appears in any template (tests/unit/emails.test.ts checks every template).
import { CONTENT_END, CONTENT_START } from '@almash/kit/email';

export const BRAND = {
  name: 'Zillions', red: '#cc0000', black: '#0a0a0a', grey: '#f5f5f5', greyDark: '#e0e0e0', text: '#1a1a1a', muted: '#666666',
  font: "'Barlow', 'Helvetica Neue', Arial, sans-serif", display: "'Bebas Neue', 'Arial Narrow', Arial, sans-serif", logoPath: '/zillions-logo-white.png'
} as const;

export interface Sender { origin: string; fromName: string; fromAddress: string; replyTo: string; footerAddress: string; supportEmail: string }
/** A print shop store's brand: its customer email uses this in place of the Zillions theme (db app.tenant_brand). */
export interface StoreBrand { name: string; primary: string; secondary: string; logo_url: string | null; support_email: string; origin: string }
interface Look { name: string; accent: string; dark: string; logo: string | null }
const ZIL: Look = { name: BRAND.name, accent: BRAND.red, dark: BRAND.black, logo: BRAND.logoPath };
const hex = (v: string, d: string) => (/^#[0-9a-fA-F]{6}$/.test(v) ? v : d);
/** A store brand read from job variables, or null. */
export function storeBrand(v: unknown): StoreBrand | null {
  const b = v as Partial<StoreBrand> | null | undefined;
  if (!b || typeof b.name !== 'string' || !b.name.trim() || typeof b.origin !== 'string' || !/^https:\/\/[a-z0-9.-]+$/.test(b.origin)) return null;
  return { name: b.name.trim().slice(0, 80), primary: hex(String(b.primary ?? ''), '#111111'), secondary: hex(String(b.secondary ?? ''), '#111111'), logo_url: typeof b.logo_url === 'string' && b.logo_url.startsWith('/files/') ? b.logo_url : null,
    support_email: typeof b.support_email === 'string' ? b.support_email : '', origin: b.origin };
}
/** The content of a Zillions template told in the store's name: every mention of Zillions becomes the store's name. */
export function rebrand(c: EmailContent, name: string): EmailContent {
  const r = (t: string | undefined) => (t === undefined ? t : t.replace(/Zillions/g, name));
  return { ...c, subject: r(c.subject)!, preheader: r(c.preheader)!, blocks: c.blocks.map((b) => ({ ...b, text: r(b.text), rows: b.rows?.map(([k, v]) => [r(k)!, r(v)!] as [string, string]), items: b.items?.map((i) => r(i)!) })) };
}
/** 'products' is a list with a picture, a name that is a link and a line under it. 'steps' is a numbered list and 'list' one with dots, both from `items`. */
export interface Block { kind: 'p' | 'h' | 'button' | 'table' | 'note' | 'code' | 'steps' | 'list' | 'products'; text?: string; href?: string; rows?: Array<[string, string]>; items?: string[]; products?: Array<{ title: string; detail: string; href: string; src: string | null }> }
export interface EmailContent { subject: string; preheader: string; blocks: Block[]; marketing?: boolean }
export interface Rendered { subject: string; html: string; text: string }

export const esc = (s: unknown): string => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** A link address for an email: only https, http and mailto ever reach an href (security checklist 17). */
export const safeHref = (u: unknown): string => { const v = String(u ?? '').trim(); return /^(https?:\/\/|mailto:)/i.test(v) ? v : '#'; };

/** Long words (links, codes, tracking numbers) break instead of making the email wider than a phone. */
const WRAP = 'overflow-wrap:anywhere;word-break:break-word';
const CELL = `padding:10px 0;border-bottom:1px solid ${BRAND.greyDark};font-size:15px;line-height:1.4;vertical-align:top;color:${BRAND.text}`;
const mark = (b: Block, n: number) => (b.kind === 'steps' ? `${n + 1}.` : '\u2022');
function blockHtml(b: Block, L: Look): string {
  switch (b.kind) {
    case 'h': return `<h1 style="margin:0 0 16px;font-family:${BRAND.display};font-size:30px;line-height:1.1;letter-spacing:2px;text-transform:uppercase;color:${BRAND.black};font-weight:400">${esc(b.text)}</h1>`;
    case 'p': return `<p style="margin:0 0 16px;font-size:16px;line-height:1.55;color:${BRAND.text};${WRAP}">${esc(b.text)}</p>`;
    case 'note': return `<p style="margin:0 0 16px;font-size:13px;line-height:1.5;color:${BRAND.muted};${WRAP}">${b.href ? `<a href="${esc(safeHref(b.href))}" style="color:${L.accent};font-weight:600">${esc(b.text)}</a>` : esc(b.text)}</p>`;
    // a long code is set smaller, so it stays on one line on a phone
    case 'code': return `<p style="margin:0 0 20px;padding:16px;background:${BRAND.grey};border:2px dashed ${L.accent};font-family:${BRAND.display};${(b.text ?? '').length > 10 ? `font-size:17px;letter-spacing:1px;${WRAP}` : 'font-size:32px;letter-spacing:6px'};text-align:center;color:${BRAND.black}">${esc(b.text)}</p>`;
    case 'button': return `<p style="margin:8px 0 24px"><a href="${esc(safeHref(b.href))}" style="display:inline-block;background:${L.accent};color:#ffffff;text-decoration:none;font-family:${BRAND.font};font-weight:600;font-size:16px;letter-spacing:1px;text-transform:uppercase;padding:14px 28px">${esc(b.text)}</a></p>`;
    case 'table': return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px;border-top:1px solid ${BRAND.greyDark}">${(b.rows ?? []).map(([k, v]) =>
      `<tr><td style="${CELL};padding-right:16px">${esc(k)}</td><td align="right" style="${CELL};font-weight:600;${v.length <= 16 ? 'white-space:nowrap' : WRAP}">${esc(v)}</td></tr>`).join('')}</table>`;
    case 'steps': case 'list': return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 16px">${(b.items ?? []).map((i, n) =>
      `<tr><td width="26" style="padding:0 0 8px;font-size:16px;line-height:1.5;vertical-align:top;font-weight:600;color:${BRAND.text}">${mark(b, n)}</td><td style="padding:0 0 8px;font-size:16px;line-height:1.5;color:${BRAND.text};${WRAP}">${esc(i)}</td></tr>`).join('')}</table>`;
    case 'products': return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px;border-top:1px solid ${BRAND.greyDark}">${(b.products ?? []).map((i) =>
      `<tr><td width="96" style="${CELL};padding-right:16px">${i.src ? `<a href="${esc(safeHref(i.href))}"><img src="${esc(safeHref(i.src))}" alt="" width="96" style="display:block;border:0;width:96px;height:auto"></a>` : ''}</td><td style="${CELL};vertical-align:middle;${WRAP}"><a href="${esc(safeHref(i.href))}" style="color:${BRAND.black};font-weight:600;font-size:16px">${esc(i.title)}</a><br><span style="color:${BRAND.muted}">${esc(i.detail)}</span></td></tr>`).join('')}</table>`;
  }
}
function blockText(b: Block): string {
  switch (b.kind) {
    case 'h': return `${(b.text ?? '').toUpperCase()}\n`;
    case 'button': return `${b.text}: ${b.href}\n`;
    case 'note': return b.href ? `${b.text}: ${b.href}\n` : `${b.text ?? ''}\n`;
    case 'table': return (b.rows ?? []).map(([k, v]) => `${k}: ${v}`).join('\n') + '\n';
    case 'products': return (b.products ?? []).map((i) => `* ${i.title}: ${i.detail}\n  ${i.href}`).join('\n') + '\n';
    case 'steps': case 'list': return (b.items ?? []).map((i, n) => `${b.kind === 'steps' ? `${n + 1}.` : '*'} ${i}`).join('\n') + '\n';
    default: return `${b.text ?? ''}\n`;
  }
}

/** The one layout. `unsubscribeUrl` is required for marketing mail and never shown on transactional or staff mail. */
export function layout(c0: EmailContent, s: Sender, unsubscribeUrl?: string | null, store?: StoreBrand | null, choicesUrl?: string | null): Rendered {
  const L: Look = store ? { name: store.name, accent: store.primary, dark: store.secondary, logo: store.logo_url } : ZIL;
  const c = store ? rebrand(c0, store.name) : c0;
  const home = store ? store.origin : s.origin;
  const footer = store
    ? [`${store.name}.`, ...(store.support_email ? [`Questions? Reply to this email or write to ${store.support_email}.`] : ['Questions? Reply to this email.'])]
    : [`${BRAND.name}. Custom merch for teams, events and brands.`, s.footerAddress, `Questions? Reply to this email or write to ${s.supportEmail}.`];
  const head = L.logo
    ? `<img src="${esc(home + L.logo)}" alt="${esc(L.name)}" height="34" style="display:block;border:0;height:34px;color:#ffffff;font-family:${BRAND.display};font-size:28px;letter-spacing:4px">`
    : `<span style="color:#ffffff;font-family:${BRAND.display};font-size:28px;letter-spacing:4px">${esc(L.name)}</span>`;
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(c.subject)}</title></head>
<body style="margin:0;padding:0;background:${BRAND.grey};font-family:${BRAND.font}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(c.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${BRAND.grey}"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff">
<tr><td style="background:${L.dark};padding:22px 32px;border-bottom:4px solid ${L.accent}"><a href="${esc(home)}" style="text-decoration:none">${head}</a></td></tr>
<tr><td style="padding:32px 32px 12px">${CONTENT_START}${c.blocks.map((b) => blockHtml(b, L)).join('\n')}${CONTENT_END}</td></tr>
<tr><td style="padding:20px 32px 28px;background:${L.dark}">${footer.map((l) => `<p style="margin:0 0 6px;font-size:12px;line-height:1.5;color:#bbbbbb">${esc(l)}</p>`).join('')}${
  choicesUrl ? `<p style="margin:10px 0 0;font-size:12px;color:#bbbbbb"><a href="${esc(choicesUrl)}" style="color:#ffffff">Choose which emails, texts and alerts you get</a></p>` : ''}${
  unsubscribeUrl ? `<p style="margin:10px 0 0;font-size:12px;color:#bbbbbb"><a href="${esc(unsubscribeUrl)}" style="color:#ffffff">Unsubscribe from ${esc(L.name)} news</a></p>` : ''}</td></tr>
</table></td></tr></table></body></html>`;
  const text = `${c.blocks.map(blockText).join('\n')}\n--\n${footer.join('\n')}${choicesUrl ? `\nYour notification choices: ${choicesUrl}` : ''}${unsubscribeUrl ? `\nUnsubscribe: ${unsubscribeUrl}` : ''}\n`;
  return { subject: c.subject, html, text };
}
