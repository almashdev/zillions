// Native screens from the website's own pages (REQ-094). The app never shows a web view: the server reads a public
// page's HTML (the same words, images and links the site shows), cuts it to the main content and turns it into typed
// blocks that the app draws with native components. One implementation, so a copy change on the site reaches the app.
// Pure code: no server import, so it runs under node --test and vitest.

import type { Art, Block, Run } from './blocks';

export interface ScreenDoc { path: string; title: string; description: string | null; blocks: Block[] }

/** Paths that need a sign-in or act on something private; the page reader refuses them (they have their own native screens). */
export const PRIVATE_PREFIXES = ['/account', '/staff', '/admin', '/shop', '/investor', '/api', '/internal', '/sso', '/order', '/invoice', '/po', '/sign', '/document', '/meet', '/calendar', '/q', '/sizes', '/partner', '/review', '/notifications', '/checkout', '/cart', '/unsubscribe', '/staff-restore'] as const;
const PATH = /^\/[A-Za-z0-9._~\-\/]{0,200}$/;
export function readablePath(p: string): string | null {
  if (!PATH.test(p) || p.includes('..') || p.includes('//')) return null;
  const clean = p.length > 1 ? p.replace(/\/+$/, '') : p;
  if (PRIVATE_PREFIXES.some((x) => clean === x || clean.startsWith(`${x}/`))) return null;
  return clean;
}

const VOID = new Set(['br', 'hr', 'img', 'input', 'meta', 'link', 'source', 'wbr', 'col', 'area', 'base']);
const SKIP = new Set(['script', 'style', 'svg', 'noscript', 'template', 'form', 'select', 'label', 'textarea', 'iframe', 'canvas', 'video', 'audio', 'dialog', 'button', 'footer']);
const BLOCK = new Set(['p', 'div', 'section', 'article', 'aside', 'main', 'header', 'nav', 'ul', 'ol', 'li', 'table', 'tr', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'figure', 'figcaption', 'details', 'summary', 'dl', 'dt', 'dd', 'thead', 'tbody', 'tfoot']);
const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', times: '×', copy: '©' };
const decode = (s: string) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
  if (e[0] === '#') { const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ''; }
  return ENT[e.toLowerCase()] ?? m;
});
const ATTR = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
function attrs(s: string): Record<string, string> {
  const o: Record<string, string> = {};
  for (const m of s.matchAll(ATTR)) o[m[1]!.toLowerCase()] = decode(m[2] ?? m[3] ?? m[4] ?? '');
  return o;
}

/** An address on the site becomes an app path; anything else stays as it is. Fragments, mailto and tel keep working. */
export function appHref(href: string, origin: string): string | undefined {
  const h = href.trim();
  if (!h || h.startsWith('#') || /^javascript:/i.test(h)) return undefined;
  if (h.startsWith('/') && !h.startsWith('//')) return h;
  if (/^(mailto:|tel:)/i.test(h)) return h;
  try { const u = new URL(h); if (u.origin === origin) return `${u.pathname}${u.search}`; return /^https?:$/.test(u.protocol) ? h : undefined; } catch { return undefined; }
}

type Node = { tag: string; a: Record<string, string>; kids: Array<Node | string> };
/** The page as a tree. A small scanner, not a regex: a quote inside a tag hides a `>`, and the work is linear in the page's length. */
function tree(html: string): Node {
  const root: Node = { tag: '', a: {}, kids: [] }, open = [root];
  let i = 0;
  while (i < html.length) {
    const top = open[open.length - 1]!;
    if (html[i] !== '<') { const j = html.indexOf('<', i), e = j < 0 ? html.length : j; top.kids.push(squash(decode(html.slice(i, e)))); i = e; continue; }
    if (html.startsWith('<!--', i)) { const j = html.indexOf('-->', i + 4); i = j < 0 ? html.length : j + 3; continue; }
    let j = i + 1, q = '';
    while (j < html.length && (q || html[j] !== '>')) { const ch = html[j]!; if (q) { if (ch === q) q = ''; } else if (ch === '"' || ch === "'") q = ch; j++; }
    const t = /^<(\/?)([a-zA-Z][a-zA-Z0-9-]*)([\s\S]*)>$/.exec(html.slice(i, j + 1)); i = j + 1;
    if (!t) continue;
    const tag = t[2]!.toLowerCase();
    if (t[1]) { const at = open.findLastIndex((n) => n.tag === tag); if (at > 0) open.length = at; continue; }
    const node: Node = { tag, a: attrs(t[3]!), kids: [] };
    top.kids.push(node);
    if (tag === 'script' || tag === 'style') { const e = html.toLowerCase().indexOf(`</${tag}`, i); i = e < 0 ? html.length : e; }
    else if (!VOID.has(tag) && !t[3]!.endsWith('/') && open.length < 400) open.push(node);
  }
  return root;
}

const has = (n: Node, ...names: string[]) => { const c = n.a.class?.split(/\s+/); return !!c && names.some((x) => c.includes(x)); };
const hidden = (n: Node) => !n.a['data-app-tool'] && (SKIP.has(n.tag) || 'hidden' in n.a || n.a['aria-hidden'] === 'true' || n.a['data-app'] === 'skip' || (has(n, 'sr-only') && n.tag !== 'caption') || (n.tag === 'a' && !!n.a.href?.startsWith('#')) || (n.tag === 'nav' && /breadcrumb/i.test(n.a['aria-label'] ?? '')));
/** Its words start on a line of their own: a block element, or a span the site's classes draw as one. */
const ownLine = (n: Node) => BLOCK.has(n.tag) || has(n, 'block', 'flex', 'grid');
/** The site sets the parts of it apart, so they are not one sentence. */
const apartIn = (n: Node) => has(n, 'flex', 'grid');
const all = (n: Node, f: (x: Node) => boolean): Node[] => n.kids.flatMap((k) => (typeof k === 'string' ? [] : [...(f(k) ? [k] : []), ...all(k, f)]));
const garment = (n: Node | undefined): Art | undefined => (n ? { type: n.a['data-garment']!, side: n.a['data-side'] ?? 'front', hex: n.a['data-colour'] ?? '#F2F2F2', ...(n.a['data-place'] ? { place: n.a['data-place'] } : {}) } : undefined);
const garments = (n: Node) => all(n, (x) => !!x.a['data-garment']);

const squash = (s: string) => s.replace(/\s+/g, ' ');
const plain = (runs: Run[]) => runs.map((r) => r.text).join('').trim();
/** Runs with the same look become one, spaces never double, and nothing starts or ends with a space. */
function tidy(runs: Run[]): Run[] {
  const out: Run[] = [];
  for (const x of runs) {
    const last = out[out.length - 1];
    let text = !last || /\s$/.test(last.text) ? x.text.replace(/^\s+/, (m) => (last && m.includes('\n') && !last.text.endsWith('\n') ? '\n' : '')) : x.text;
    text = text.replace(/ *\n\s*/g, '\n').replace(/ {2,}/g, ' ');
    if (!text) continue;
    if (last && last.href === x.href && !!last.bold === !!x.bold) last.text += text; else out.push({ text, ...(x.href ? { href: x.href } : {}), ...(x.bold ? { bold: true } : {}) });
  }
  if (out.length) out[out.length - 1]!.text = out[out.length - 1]!.text.replace(/\s+$/, '');
  return out.filter((x) => x.text.length > 0);
}
const WORD = /[^\s]$/, NEXT = /^[^\s.,;:!?)\]%]/;

/** The page's own content: `<main>` when there is one, else the body. Words, pictures, lists, tables, tools and links, in order. */
export function htmlToBlocks(html: string, origin: string): { title: string; description: string | null; blocks: Block[] } {
  const title = decode((/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? '').trim());
  const description = (() => { const m = /<meta[^>]+name=["']description["'][^>]*>/i.exec(html); return m ? attrs(m[0]).content?.trim() || null : null; })();
  const main = /<main[\s>][\s\S]*<\/main>/i.exec(html)?.[0];
  const root = tree(main ?? /<body[\s>][\s\S]*<\/body>/i.exec(html)?.[0] ?? html);
  const link = (n: Node) => appHref(n.a.href ?? '', origin);

  /** The words of an element in one line of runs. A block inside it starts a new line ('\n'); two elements the site draws
   *  apart with nothing but style between them get a space, so words are never glued. */
  function words(n: Node, href?: string, bold = false): Run[] {
    const out: Run[] = [];
    const spread = apartIn(n);
    let apart = false;   // the last thing was an element, with no space typed after it
    const gap = (next: string) => { const last = out[out.length - 1]; if (apart && last && WORD.test(last.text) && NEXT.test(next)) out.push({ ...last, text: spread ? '\n' : ' ' }); };
    for (const k of n.kids) {
      if (typeof k === 'string') { if (k && !(spread && !k.trim())) { out.push({ text: k, href, bold }); apart = false; } continue; }
      if (k.tag === 'br') { out.push({ text: '\n', href, bold }); apart = false; continue; }
      if (hidden(k)) continue;
      const inner = words(k, k.tag === 'a' ? link(k) ?? href : href, bold || k.tag === 'strong' || k.tag === 'b' || has(k, 'font-bold'));
      if (!inner.length) continue;
      if (ownLine(k)) { if (out.length) out.push({ text: '\n', href, bold }); out.push(...inner, { text: '\n', href, bold }); apart = false; } else { gap(inner[0]!.text); out.push(...inner); apart = true; }
    }
    return tidy(out);
  }
  const lines = (n: Node) => plain(words(n)).split('\n').map((x) => x.trim()).filter(Boolean);
  const say = (n: Node) => lines(n).join(' ');

  /** A run of inline words between two blocks: links on their own are rows to open, everything else is a paragraph. */
  function paragraph(kids: Array<Node | string>, of?: Node): Block[] {
    const r = words({ tag: '', a: of && apartIn(of) ? { class: 'flex' } : {}, kids }).map((x) => ({ ...x, text: x.text }));
    const real = r.filter((x) => /[^\s|\u00b7\u2022,]/.test(x.text));
    if (!real.length) return [];
    if (real.every((x) => x.href)) return real.map((x) => ({ t: 'link', title: squash(x.text).trim(), href: x.href! }));
    return [{ t: 'p', runs: r }];
  }
  /** A link that holds a whole card: its heading (or its first line), the rest of its words and its picture. */
  function anchor(n: Node): Block | null {
    const href = link(n), art = garment(garments(n)[0]);
    if (!href) return null;
    if (n.a['data-bm'] === 'primary') { const label = say(n); return label ? { t: 'cta', label, href } : null; }
    // a card made of nothing but parts: each part is a line of its own
    const parts = n.kids.filter((k): k is Node => typeof k !== 'string'), bare = n.kids.some((k) => typeof k === 'string' && k.trim());
    const l = bare ? lines(n) : parts.filter((k) => !hidden(k)).flatMap(lines), h = all(n, (x) => /^h[1-6]$/.test(x.tag))[0], top = h ? say(h) : l[0];
    if (!top || (l.length < 2 && !h && !art)) return null;
    const rest = h ? l.filter((x) => x !== top) : l.slice(1);
    return { t: 'link', title: top.charAt(0).toUpperCase() + top.slice(1), ...(rest.length ? { detail: rest.join('\n') } : {}), href, ...(art ? { art } : {}) };
  }
  const cell = (n: Node) => plain(words(n));
  function table(n: Node): Block[] {
    const head: string[] = [], rows: string[][] = [], to: Array<string | null> = [], best: number[] = [];
    for (const tr of all(n, (x) => x.tag === 'tr')) {
      const cells = tr.kids.filter((k): k is Node => typeof k !== 'string' && (k.tag === 'td' || k.tag === 'th')), text = cells.map(cell);
      if (!text.length) continue;
      if (!head.length && !rows.length && cells.every((x) => x.tag === 'th' || !cell(x))) { head.push(...text); continue; }
      const links = [...new Set(all(tr, (x) => x.tag === 'a').map(link))];
      rows.push(text); to.push(links.length === 1 ? links[0] ?? null : null); best.push(cells.findIndex((x) => has(x, 'font-bold')));
    }
    return head.length || rows.length ? [{ t: 'table', head, rows, ...(to.every(Boolean) ? { to } : {}), ...(best.some((x) => x > 0) ? { best } : {}) }] : [];
  }
  function list(n: Node): Block[] {
    const li = all(n, (x) => x.tag === 'li' || x.tag === 'dt').filter((x) => !hidden(x)), out: Block[] = [];
    // the kit's figure tiles and bars (seo-viz): the figure, its unit and what it is under it
    if (has(n, 'vz-stats')) return [{ t: 'facts', items: li.map((x) => { const l = all(x, (y) => has(y, 'vz-stat__l'))[0], v = all(x, (y) => has(y, 'vz-stat__v'))[0]; return { value: v ? say(v) : '', label: l ? say(l) : '' }; }) }];
    // the same drawn by the page itself: tiles in a grid, a figure over what it is
    const tiles = has(n, 'grid') ? li.map(lines) : [];
    if (tiles.length > 1 && tiles.every((l) => l.length === 2 && /^[$\d]/.test(l[0]!) && l[0]!.length < 16)) return [{ t: 'facts', items: tiles.map(([value, label]) => ({ value: value!, label: label! })) }];
    const items: Run[][] = [];
    const put = () => { if (items.length) out.push({ t: 'list', ordered: n.tag === 'ol' && !has(n, 'vz-time'), items: items.splice(0) }); };
    for (const x of n.kids) {
      if (typeof x === 'string' || hidden(x)) continue;
      if (x.tag !== 'li') { put(); out.push(...blocks(x)); continue; }
      const own = blocks(x), nested = own.filter((b) => b.t === 'list');
      if (own.every((b) => b.t === 'p' || b.t === 'h' || (b.t === 'list' && !own.some((y) => y.t === 'h')))) {
        const runs = own.flatMap((b, i): Run[] => (b.t === 'h' ? [{ text: `${i ? '\n' : ''}${n.tag === 'ol' ? b.text.replace(/^\d+\.\s*/, '') : b.text}`, bold: true }] : b.t === 'p' ? [...(i ? [{ text: '\n' }] : []), ...b.runs] : []));
        if (runs.length) items.push(tidy(runs));
        for (const b of nested) items.push(...b.items);
        continue;
      }
      put();
      const drawn = garments(x), art = garment(drawn[0]), [first, ...rest] = own.filter((b) => b.t !== 'art' || drawn.length > 1);
      if (first?.t === 'link' && rest.every((b) => b.t === 'p' && b.runs.every((r) => !r.href))) {
        const more = rest.map((b) => (b.t === 'p' ? plain(b.runs) : '')).filter(Boolean);
        out.push({ ...first, ...(more.length ? { detail: [first.detail, ...more].filter(Boolean).join('\n') } : {}), ...(first.art ?? art ? { art: first.art ?? art } : {}) });
      } else if (own.every((b) => b.t === 'link')) out.push(...own);
      else out.push({ t: 'card', blocks: own });
    }
    put();
    return out;
  }
  function element(n: Node): Block[] {
    if (n.a['data-app-tool']) { try { return [{ t: 'tool', name: n.a['data-app-tool'], with: JSON.parse(n.a['data-app-with'] ?? '{}') as Record<string, unknown> }]; } catch { return []; } }
    if (n.a.role === 'img' && n.a['aria-label']) { const g = [n, ...garments(n)].filter((x) => x.a['data-garment']); return g.length ? [{ t: 'art', items: g.map((x) => garment(x)!), alt: n.a['aria-label'] }] : []; }
    if (/^h[1-6]$/.test(n.tag)) {
      const a = all(n, (x) => x.tag === 'a')[0], text = say(n), to = a && link(a);
      if (!text) return [];
      return [to && say(a) === text ? { t: 'link', title: text, href: to } : { t: 'h', level: Math.min(3, Number(n.tag[1])) as 1 | 2 | 3, text }];
    }
    if (n.tag === 'p' && has(n, 'label-red')) { const text = say(n); return text ? [{ t: 'kick', text }] : []; }
    if (n.tag === 'table') return table(n);
    if (n.tag === 'ul' || n.tag === 'ol') return list(n);
    if (n.tag === 'dl') {
      const items = all(n, (x) => x.tag === 'dt' || x.tag === 'dd'), out: Run[][] = [];
      for (const x of items) if (x.tag === 'dt') out.push([{ text: say(x), bold: true }]); else if (out.length) out[out.length - 1]!.push({ text: '\n' }, ...words(x));
      return out.length ? [{ t: 'list', ordered: false, items: out.map(tidy) }] : [];
    }
    if (n.tag === 'figure' && has(n, 'vz-bars', 'vz-cols')) {
      const cap = all(n, (x) => x.tag === 'figcaption')[0], part = (x: Node, c: string) => { const y = all(x, (z) => has(z, c))[0]; return y ? say(y) : ''; };
      return [{ t: 'bars', title: cap ? say(cap) : '', rows: all(n, (x) => x.tag === 'li').map((x) => ({ label: part(x, 'vz-bars__label') || part(x, 'vz-cols__x'), text: part(x, 'vz-bars__value') || part(x, 'vz-cols__v'),
        pct: Number(/--[wh]:\s*(\d+)%/.exec(all(x, (y) => !!y.a.style)[0]?.a.style ?? '')?.[1]) || 0 })) }];
    }
    if (n.tag === 'figure' && has(n, 'vz-gauge')) { const [cap] = all(n, (x) => x.tag === 'figcaption'), v = all(n, (x) => has(x, 'vz-gauge__n'))[0]; return [{ t: 'facts', items: [{ value: v ? say(v) : '', label: cap ? say(cap) : '' }] }]; }
    if (n.tag === 'details') {
      const s = n.kids.find((k): k is Node => typeof k !== 'string' && k.tag === 'summary'), inside = walk(n.kids.filter((k) => k !== s));
      return !inside.length ? [] : s ? [{ t: 'fold', title: lines(s).reduce((a, x) => a + (/[.?!:]$/.test(a) ? ' ' : ', ') + x), blocks: inside, ...('open' in n.a ? { open: true } : {}) }] : inside;
    }
    return walk(n.kids, n);
  }
  const blocks = (n: Node): Block[] => (hidden(n) || (!main && /^(header|nav)$/.test(n.tag)) ? [] : element(n));   // with no <main>, the site's own header and menu are not the page
  const isBlock = (n: Node): boolean => BLOCK.has(n.tag) || !!n.a['data-app-tool'] || (n.a.role === 'img' && !!n.a['data-garment']) || (n.tag !== 'a' && n.kids.some((k) => typeof k !== 'string' && isBlock(k)));
  function walk(kids: Array<Node | string>, of?: Node): Block[] {
    const out: Block[] = []; let inline: Array<Node | string> = [];
    const put = () => { out.push(...paragraph(inline, of)); inline = []; };
    for (const k of kids) {
      if (typeof k === 'string') { inline.push(k); continue; }
      if (k.tag === 'img') {
        const src = k.a.src ? appHref(k.a.src, origin) : undefined;
        // an image with no words is decoration (a background, the logo): the app has its own
        if (src && k.a.alt?.trim() && !hidden(k)) { put(); out.push({ t: 'img', src: src.startsWith('/') ? `${origin}${src}` : src, alt: k.a.alt }); }
        continue;
      }
      if (hidden(k)) continue;
      const card = k.tag === 'a' ? anchor(k) : null;
      if (card && (card.t === 'cta' || !inline.some((x) => (typeof x === 'string' ? x : say(x)).trim()) || all(k, (x) => BLOCK.has(x.tag)).length)) { put(); out.push(card); continue; }
      if (isBlock(k)) { put(); out.push(...blocks(k)); } else inline.push(k);
    }
    put();
    return out;
  }
  return { title, description, blocks: dedupe(walk(root.kids)) };
}

/** A repeated block next to itself (a heading drawn twice for the screen and the print layout) is shown once, and so is the same drawing further down. */
function dedupe(b: Block[]): Block[] {
  const drawn = new Set<string>(), key = (x: Block) => JSON.stringify(x);
  return b.filter((x, i) => (i === 0 || key(x) !== key(b[i - 1]!)) && !(x.t === 'art' && (drawn.has(key(x)) || !drawn.add(key(x)))));
}
