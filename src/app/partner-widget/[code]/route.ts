import { feedOf } from '@/server/channel';

export const revalidate = 300;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const cad = (c: number) => new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' }).format(c / 100);
// A partner's widget: a small page of products a partner puts on its own site in an iframe. No scripts; every link opens
// Zillions through the partner's link in a new tab, so an order credits the partner.
export async function GET(_req: Request, ctx: { params: Promise<{ code: string }> }) {
  const f = await feedOf((await ctx.params).code);
  if (!f) return new Response('Not found', { status: 404, headers: { 'x-robots-tag': 'noindex' } });
  const items = f.products.slice(0, 12).map((p) => `<li><a href="${esc(p.url)}" target="_blank" rel="noopener"><strong>${esc(p.name)}</strong><span>${p.methods.length ? esc(p.methods.map((m) => m.replace('_', ' ')).join(', ')) : 'Custom print'}</span><em>From ${cad(p.from_price_cents)}</em></a></li>`).join('');
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Custom merch for ${esc(f.partner)}</title>
<style>body{margin:0;font:15px/1.4 system-ui,sans-serif;color:#111;background:#fff}h1{font-size:18px;margin:12px}ul{list-style:none;margin:0;padding:0 12px 12px;display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:10px}
a{display:flex;flex-direction:column;gap:4px;padding:12px;border:1px solid #ccc;color:#111;text-decoration:none;min-height:44px}a:hover,a:focus{border-color:#d0021b;outline:2px solid #d0021b}span{font-size:13px;color:#444}em{font-style:normal;font-weight:600;color:#a00016}p{margin:0 12px 12px;font-size:13px}</style></head>
<body><h1>Custom merch with your logo</h1><ul>${items}</ul>${f.products[0] ? `<p><a href="${esc(f.products[0].url.replace(/\?to=.*$/, '?to=/catalog'))}" target="_blank" rel="noopener">See every product at Zillions</a></p>` : '<p>New products are on their way.</p>'}</body></html>`;
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300', 'x-robots-tag': 'noindex' } });
}
