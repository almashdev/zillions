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
  it('reads a card that is one link as a title, its words and its address, never glued words', () => {
    const r = htmlToBlocks('<main><div><a href="/catalog?type=t-shirt"><span>T-Shirts</span><span>from $8</span></a><a href="/catalog?type=hoodie"><span>Hoodies</span><span>from $22</span></a><a href="/catalog">All</a></div><a href="/services/dtf"><svg></svg><h3>DTF</h3><p>No minimums.</p></a></main>', O);
    expect(r.blocks).toEqual([
      { t: 'link', title: 'T-Shirts', detail: 'from $8', href: '/catalog?type=t-shirt' }, { t: 'link', title: 'Hoodies', detail: 'from $22', href: '/catalog?type=hoodie' },
      { t: 'link', title: 'All', href: '/catalog' }, { t: 'link', title: 'DTF', detail: 'No minimums.', href: '/services/dtf' }
    ]);
  });
  it('puts a calculator, a drawing, a fold and a card in the page where the site has them', () => {
    const r = htmlToBlocks(`<main><section data-app-tool="price" data-app-with="{&quot;type&quot;:&quot;hoodie&quot;}"><p>$25.00</p><span>flat</span><input></section>
      <div role="img" aria-label="A T-shirt" data-garment="t-shirt" data-side="front" data-colour="#FFFFFF" data-place="left-chest"><svg></svg></div>
      <details><summary>How long?</summary><p>12 days.</p></details><p data-app="skip">Bold is the lowest.</p></main>`, O);
    expect(r.blocks).toEqual([{ t: 'tool', name: 'price', with: { type: 'hoodie' } }, { t: 'art', items: [{ type: 't-shirt', side: 'front', hex: '#FFFFFF', place: 'left-chest' }], alt: 'A T-shirt' },
      { t: 'fold', title: 'How long?', blocks: [{ t: 'p', runs: [{ text: '12 days.' }] }] }]);
  });
  it('keeps the number of a step out of its words, and the lowest price of a row marked', () => {
    const r = htmlToBlocks('<main><ol><li><strong>Open the order</strong><p>Press Save.</p></li></ol><table><tr><th>Pieces</th><th>DTF</th><th>DTG</th></tr><tr><td>12</td><td>$22.00</td><td class="font-bold">$20.00</td></tr></table></main>', O);
    expect(r.blocks[0]).toEqual({ t: 'list', ordered: true, items: [[{ text: 'Open the order', bold: true }, { text: '\nPress Save.' }]] });
    expect(r.blocks[1]).toMatchObject({ t: 'table', rows: [['12', '$22.00', '$20.00']], best: [2] });
  });
  it('keeps the link of a heading, marks a kicker and drops images with no words', () => {
    const r = htmlToBlocks('<main><p class="label-red mb-3">Our Story</p><h2><a href="/blog/a">Ink</a></h2><img src="/bg.png" alt=""><p>Read <a href="/faq">the <em>answers</em></a> first.</p></main>', O);
    expect(r.blocks).toEqual([{ t: 'kick', text: 'Our Story' }, { t: 'link', title: 'Ink', href: '/blog/a' }, { t: 'p', runs: [{ text: 'Read ' }, { text: 'the answers', href: '/faq' }, { text: ' first.' }] }]);
  });
  it('reads figure tiles as facts, keeps a price apart from the price each, and draws one drawing once', () => {
    const art = '<div role="img" aria-label="A hat" data-garment="hat" data-colour="#FFFFFF"></div>';
    const r = htmlToBlocks(`<main>${art}<ul class="mt-4 grid"><li><span class="block">$30.00</span><span class="block">a piece at 50</span></li><li><span class="block">$28.00</span><span class="block">a piece at 100</span></li></ul>
      <p class="flex gap-x-3"><span class="font-bold">$649.00</span> <span>$12.98 each</span></p>${art}<details><summary><h2>What does it cost?</h2> <span class="block">3 pages</span></summary><p>x</p></details></main>`, O);
    expect(r.blocks.slice(1)).toEqual([{ t: 'facts', items: [{ value: '$30.00', label: 'a piece at 50' }, { value: '$28.00', label: 'a piece at 100' }] },
      { t: 'p', runs: [{ text: '$649.00\n', bold: true }, { text: '$12.98 each' }] }, { t: 'fold', title: 'What does it cost? 3 pages', blocks: [{ t: 'p', runs: [{ text: 'x' }] }] }]);
  });
});
