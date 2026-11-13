// The Zillions email theme: one layout for every email this business sends (customer, staff, supplier, hiring).
// Brand: black header with the white Zillions logo, red accent, Barlow with safe fallbacks, plain short sentences.
// No other brand's name, colour or logo appears in any template (tests/unit/emails.test.ts checks every template).
export const BRAND = {
  name: 'Zillions', red: '#cc0000', black: '#0a0a0a', grey: '#f5f5f5', greyDark: '#e0e0e0', text: '#1a1a1a', muted: '#666666',
  font: "'Barlow', 'Helvetica Neue', Arial, sans-serif", display: "'Bebas Neue', 'Arial Narrow', Arial, sans-serif", logoPath: '/zillions-logo-white.png'
} as const;

export interface Sender { origin: string; fromName: string; fromAddress: string; replyTo: string; footerAddress: string; supportEmail: string }
export interface Block { kind: 'p' | 'h' | 'button' | 'table' | 'note' | 'code'; text?: string; href?: string; rows?: Array<[string, string]> }
export interface EmailContent { subject: string; preheader: string; blocks: Block[]; marketing?: boolean }
export interface Rendered { subject: string; html: string; text: string }

export const esc = (s: unknown): string => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function blockHtml(b: Block): string {
  switch (b.kind) {
    case 'h': return `<h1 style="margin:0 0 16px;font-family:${BRAND.display};font-size:30px;line-height:1.1;letter-spacing:2px;text-transform:uppercase;color:${BRAND.black};font-weight:400">${esc(b.text)}</h1>`;
    case 'p': return `<p style="margin:0 0 16px;font-size:16px;line-height:1.55;color:${BRAND.text}">${esc(b.text)}</p>`;
    case 'note': return `<p style="margin:0 0 16px;font-size:13px;line-height:1.5;color:${BRAND.muted}">${esc(b.text)}</p>`;
    case 'code': return `<p style="margin:0 0 20px;padding:16px;background:${BRAND.grey};border:2px dashed ${BRAND.red};font-family:${BRAND.display};font-size:32px;letter-spacing:6px;text-align:center;color:${BRAND.black}">${esc(b.text)}</p>`;
    case 'button': return `<p style="margin:8px 0 24px"><a href="${esc(b.href)}" style="display:inline-block;background:${BRAND.red};color:#ffffff;text-decoration:none;font-family:${BRAND.font};font-weight:600;font-size:16px;letter-spacing:1px;text-transform:uppercase;padding:14px 28px">${esc(b.text)}</a></p>`;
    case 'table': return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px;border-top:1px solid ${BRAND.greyDark}">${(b.rows ?? []).map(([k, v]) =>
      `<tr><td style="padding:10px 0;border-bottom:1px solid ${BRAND.greyDark};font-size:15px;color:${BRAND.text}">${esc(k)}</td><td align="right" style="padding:10px 0;border-bottom:1px solid ${BRAND.greyDark};font-size:15px;color:${BRAND.text};font-weight:600;white-space:nowrap">${esc(v)}</td></tr>`).join('')}</table>`;
  }
}
function blockText(b: Block): string {
  switch (b.kind) {
    case 'h': return `${(b.text ?? '').toUpperCase()}\n`;
    case 'button': return `${b.text}: ${b.href}\n`;
    case 'table': return (b.rows ?? []).map(([k, v]) => `${k}: ${v}`).join('\n') + '\n';
    default: return `${b.text ?? ''}\n`;
  }
}

/** The one layout. `unsubscribeUrl` is required for marketing mail and never shown on transactional or staff mail. */
export function layout(c: EmailContent, s: Sender, unsubscribeUrl?: string | null): Rendered {
  const footer = [
    `${BRAND.name}. Custom merch production house, Toronto.`,
    s.footerAddress,
    `Questions? Reply to this email or write to ${s.supportEmail}.`
  ];
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(c.subject)}</title></head>
<body style="margin:0;padding:0;background:${BRAND.grey};font-family:${BRAND.font}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(c.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${BRAND.grey}"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff">
<tr><td style="background:${BRAND.black};padding:22px 32px;border-bottom:4px solid ${BRAND.red}"><a href="${esc(s.origin)}" style="text-decoration:none"><img src="${esc(s.origin + BRAND.logoPath)}" alt="${BRAND.name}" height="34" style="display:block;border:0;height:34px;color:#ffffff;font-family:${BRAND.display};font-size:28px;letter-spacing:4px"></a></td></tr>
<tr><td style="padding:32px 32px 12px">${c.blocks.map(blockHtml).join('\n')}</td></tr>
<tr><td style="padding:20px 32px 28px;background:${BRAND.black}">${footer.map((l) => `<p style="margin:0 0 6px;font-size:12px;line-height:1.5;color:#bbbbbb">${esc(l)}</p>`).join('')}${
  unsubscribeUrl ? `<p style="margin:10px 0 0;font-size:12px;color:#bbbbbb"><a href="${esc(unsubscribeUrl)}" style="color:#ffffff">Unsubscribe from Zillions news</a></p>` : ''}</td></tr>
</table></td></tr></table></body></html>`;
  const text = `${c.blocks.map(blockText).join('\n')}\n--\n${footer.join('\n')}${unsubscribeUrl ? `\nUnsubscribe: ${unsubscribeUrl}` : ''}\n`;
  return { subject: c.subject, html, text };
}
