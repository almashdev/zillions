import { describe, expect, it } from 'vitest';
import { appHref, htmlToBlocks, readablePath } from '@/features/mobile/screens';

const O = 'https://zillions.ink';
describe('page reader (REQ-094)', () => {
  it('cuts main content to blocks, in order, without site chrome', () => {
    const html = `<html><head><title>About &amp; more</title><meta name="description" content="Words"></head><body><header><a href="/">Home</a></header><nav>menu</nav>
    <main><h1>About Zillions</h1><p>We print <a href="/services/dtf">DTF</a> and <strong>embroider</strong>.</p><h2>Steps</h2><ul><li>Pick</li><li>Pay <a href="https://zillions.ink/cost">now</a></li></ul>
    <img src="/a.png" alt="A"><script>x()</script><table><thead><tr><th>Qty</th><th>Price</th></tr></thead><tbody><tr><td>12</td><td>$10</td></tr></tbody></table>
    <a data-bm="primary" href="/quote">Get a quote</a><form><input></form></main><footer>foot</footer></body></html>`;
    const r = htmlToBlocks(html, O);
    expect(r.title).toBe('About & more');
    expect(r.description).toBe('Words');
    expect(r.blocks).toEqual([
      { t: 'h', level: 1, text: 'About Zillions' },
      { t: 'p', runs: [{ text: 'We print ' }, { text: 'DTF', href: '/services/dtf' }, { text: ' and ' }, { text: 'embroider', bold: true }, { text: '.' }] },
      { t: 'h', level: 2, text: 'Steps' },
      { t: 'list', ordered: false, items: [[{ text: 'Pick' }], [{ text: 'Pay ' }, { text: 'now', href: '/cost' }]] },
      { t: 'img', src: 'https://zillions.ink/a.png', alt: 'A' },
      { t: 'table', head: ['Qty', 'Price'], rows: [['12', '$10']] },
      { t: 'cta', label: 'Get a quote', href: '/quote' }
    ]);
  });
  it('maps site addresses to app paths and drops unsafe ones', () => {
    expect(appHref('https://zillions.ink/faq?x=1', O)).toBe('/faq?x=1');
    expect(appHref('javascript:alert(1)', O)).toBeUndefined();
    expect(appHref('#top', O)).toBeUndefined();
    expect(appHref('mailto:a@example.test', O)).toBe('mailto:a@example.test');
  });
  it('refuses private and odd paths', () => {
    for (const p of ['/account/orders', '/staff', '/admin/ops', '/api/x', '/order/abc', '/../etc', '//evil.test', 'about', '/a b']) expect(readablePath(p)).toBeNull();
    expect(readablePath('/about/')).toBe('/about');
    expect(readablePath('/for/hoodies/toronto')).toBe('/for/hoodies/toronto');
  });
  it('skips hidden and screen-reader-only text', () => {
    const r = htmlToBlocks('<main><p hidden>no</p><span class="sr-only">skip</span><p aria-hidden="true">x</p><p>yes</p></main>', O);
    expect(r.blocks).toEqual([{ t: 'p', runs: [{ text: 'yes' }] }]);
  });
});
