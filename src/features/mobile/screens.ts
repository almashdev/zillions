// Native screens from the website's own pages (REQ-094). The app never shows a web view: the server reads a public
// page's HTML (the same words, images and links the site shows), cuts it to the main content and turns it into typed
// blocks that the app draws with native components. One implementation, so a copy change on the site reaches the app.
// Pure code: no server import, so it runs under node --test and vitest.

export type Run = { text: string; href?: string; bold?: boolean };
export type Block =
  | { t: 'h'; level: 1 | 2 | 3; text: string }
  | { t: 'p'; runs: Run[] }
  | { t: 'list'; ordered: boolean; items: Run[][] }
  | { t: 'img'; src: string; alt: string }
  | { t: 'table'; head: string[]; rows: string[][] }
  | { t: 'cta'; label: string; href: string }
  | { t: 'kick'; text: string }
  | { t: 'link'; title: string; detail?: string; href: string };
export interface ScreenDoc { path: string; title: string; description: string | null; blocks: Block[] }

/** Paths that need a sign-in or act on something private; the page reader refuses them (they have their own native screens). */
export const PRIVATE_PREFIXES = ['/account', '/staff', '/admin', '/shop', '/investor', '/api', '/internal', '/sso', '/order', '/po', '/sign', '/q', '/sizes', '/partner', '/review', '/notifications', '/checkout', '/cart', '/unsubscribe', '/staff-restore'] as const;
const PATH = /^\/[A-Za-z0-9._~\-\/]{0,200}$/;
export function readablePath(p: string): string | null {
  if (!PATH.test(p) || p.includes('..') || p.includes('//')) return null;
  const clean = p.length > 1 ? p.replace(/\/+$/, '') : p;
  if (PRIVATE_PREFIXES.some((x) => clean === x || clean.startsWith(`${x}/`))) return null;
  return clean;
}

const VOID = new Set(['br', 'hr', 'img', 'input', 'meta', 'link', 'source', 'wbr', 'col', 'area', 'base']);
const SKIP = new Set(['script', 'style', 'svg', 'noscript', 'template', 'nav', 'form', 'select', 'textarea', 'iframe', 'canvas', 'video', 'audio', 'dialog', 'button', 'footer', 'header']);
const BLOCK = new Set(['p', 'div', 'section', 'article', 'aside', 'main', 'ul', 'ol', 'li', 'table', 'tr', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'figure', 'figcaption', 'details', 'summary', 'dl', 'dt', 'dd', 'thead', 'tbody', 'tfoot']);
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

const squash = (s: string) => s.replace(/\s+/g, ' ');
function pushRun(runs: Run[], text: string, href?: string, bold?: boolean) {
  if (!text) return;
  const last = runs[runs.length - 1];
  if (last && last.href === href && !!last.bold === !!bold) last.text += text; else runs.push({ text, ...(href ? { href } : {}), ...(bold ? { bold: true } : {}) });
}
function tidy(runs: Run[]): Run[] {
  const r = runs.map((x) => ({ ...x }));
  if (r.length) { r[0]!.text = r[0]!.text.replace(/^\s+/, ''); r[r.length - 1]!.text = r[r.length - 1]!.text.replace(/\s+$/, ''); }
  return r.filter((x) => x.text.length > 0);
}
const plain = (runs: Run[]) => runs.map((r) => r.text).join('').trim();

/** The page's own content: `<main>` when there is one, else the body. Words, images, lists, tables and links, in order. */
export function htmlToBlocks(html: string, origin: string): { title: string; description: string | null; blocks: Block[] } {
  const title = decode((/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? '').trim());
  const description = (() => { const m = /<meta[^>]+name=["']description["'][^>]*>/i.exec(html); return m ? attrs(m[0]).content?.trim() || null : null; })();
  const body = (/<main[\s>][\s\S]*<\/main>/i.exec(html)?.[0]) ?? (/<body[\s>][\s\S]*<\/body>/i.exec(html)?.[0]) ?? html;
  const blocks: Block[] = [];
  let runs: Run[] = [];
  let heading: 1 | 2 | 3 | null = null;
  let skip: string | null = null; let skipDepth = 0;
  let href: string | undefined; let ctaPrimary = false; let bold = 0;
  const lists: Array<{ ordered: boolean; items: Run[][] }> = [];
  let table: { head: string[]; rows: string[][]; row: string[]; inHead: boolean; cell: Run[] | null; th: number } | null = null;
  // a link that holds a whole card (a heading, or words in more than one element) is one `link` block, never glued words
  let card: { segs: string[]; fresh: boolean; solid: boolean; from: number } | null = null;
  let kick = false;
  const flush = () => {
    if (card) { card.fresh = true; card.solid = true; return; }
    const r = tidy(runs); runs = [];
    if (!r.length) return;
    const words = r.filter((x) => /[^\s|\u00b7\u2022,]/.test(x.text));
    if (words.length && words.every((x) => x.href)) { for (const x of words) blocks.push({ t: 'link', title: x.text.trim(), href: x.href! }); return; }
    if (kick && !heading) { blocks.push({ t: 'kick', text: plain(r) }); return; }
    if (heading) { blocks.push({ t: 'h', level: heading, text: plain(r) }); return; }
    const list = lists[lists.length - 1];
    if (list) { list.items.push(r); return; }
    blocks.push({ t: 'p', runs: r });
  };
  // a small scanner, not a regex: a quote inside a tag hides a `>`, and the work is linear in the page's length
  const tokens = function* (): Generator<[string, string | undefined, string, string | undefined]> {
    let i = 0;
    while (i < body.length) {
      if (body[i] !== '<') { const j = body.indexOf('<', i); const e = j < 0 ? body.length : j; yield ['', undefined, '', body.slice(i, e)]; i = e; continue; }
      if (body.startsWith('<!--', i)) { const j = body.indexOf('-->', i + 4); i = j < 0 ? body.length : j + 3; continue; }
      let j = i + 1, q = '';
      while (j < body.length && (q || body[j] !== '>')) { const ch = body[j]!; if (q) { if (ch === q) q = ''; } else if (ch === '"' || ch === "'") q = ch; j++; }
      const raw = body.slice(i, j + 1); i = j + 1;
      const t = /^<\/?([a-zA-Z][a-zA-Z0-9-]*)([\s\S]*)>$/.exec(raw);
      if (t) yield [raw, t[1], t[2] ?? '', undefined];
    }
  };
  for (const [raw, tagName, tagRest, textRun] of tokens()) {
    const m = [raw, tagName, tagRest, textRun] as unknown as RegExpExecArray;
    if (m[3] !== undefined) {
      if (skip) continue;
      const text = squash(decode(m[3]));
      if (table?.cell) pushRun(table.cell, text); else pushRun(runs, text, href, bold > 0);
      if (card && text.trim()) { if (card.fresh || !card.segs.length) card.segs.push(text); else card.segs[card.segs.length - 1] += text; card.fresh = false; }
      continue;
    }
    const name = m[1]?.toLowerCase();
    if (!name) continue;
    const close = m[0].startsWith('</');
    const a = close ? {} : attrs(m[2] ?? '');
    if (skip) {
      if (name === skip) { if (!close) skipDepth++; else if (--skipDepth === 0) skip = null; }
      continue;
    }
    if (!close && (SKIP.has(name) || 'hidden' in a || a['aria-hidden'] === 'true' || a.class?.split(/\s+/).includes('sr-only') && name !== 'caption')) {
      if (!VOID.has(name) && !m[0].endsWith('/>')) { skip = name; skipDepth = 1; }
      continue;
    }
    if (name === 'img' && !close) {
      const src = a.src ? appHref(a.src, origin) : undefined;
      // an image with no words is decoration (a background, the logo): the app has its own
      if (src && !src.startsWith('data:') && a.alt?.trim() && !card) { flush(); blocks.push({ t: 'img', src: src.startsWith('/') ? `${origin}${src}` : src, alt: a.alt }); }
      continue;
    }
    if (name === 'br') { pushRun(runs, ' '); continue; }
    if (card && name !== 'a') { card.fresh = true; if (!BLOCK.has(name)) { if (name === 'strong' || name === 'b') bold = Math.max(0, bold + (close ? -1 : 1)); continue; } }
    if (name === 'a') {
      if (close) {
        if (href && ctaPrimary) { const r = tidy(runs); const label = plain(r); runs = []; if (label) blocks.push({ t: 'cta', label, href }); }
        else if (href && card) {
          const segs = card.segs.map((x) => x.trim()).filter(Boolean);
          const alone = !plain(tidy(runs.slice(0, card.from)));
          if (segs.length > 1 && (card.solid || alone)) {
            runs = runs.slice(0, card.from); const to = href; card = null; flush();
            blocks.push({ t: 'link', title: segs[0]!, detail: segs.slice(1).join('\n'), href: to });
          }
        }
        href = undefined; ctaPrimary = false; card = null;
      } else { href = appHref(a.href ?? '', origin); ctaPrimary = a['data-bm'] === 'primary'; if (ctaPrimary) flush(); else if (href && !table) { if (heading === null) runs.push({ text: '' }); card = { segs: [], fresh: true, solid: false, from: runs.length }; } }
      continue;
    }
    if (name === 'strong' || name === 'b') { bold += close ? -1 : 1; if (bold < 0) bold = 0; continue; }
    if (table) {
      if (name === 'th' || name === 'td') {
        if (!close) { table.cell = []; if (name === 'th') table.th++; } else if (table.cell) { table.row.push(plain(tidy(table.cell))); table.cell = null; }
        continue;
      }
      if (name === 'tr') {
        if (close && table.row.length) { const headRow = !table.head.length && (table.inHead || table.th === table.row.length); if (headRow) table.head = table.row; else table.rows.push(table.row); table.row = []; table.th = 0; }
        continue;
      }
      if (name === 'thead') { table.inHead = !close; continue; }
      if (name === 'table' && close) { if (table.head.length || table.rows.length) blocks.push({ t: 'table', head: table.head, rows: table.rows }); table = null; }
      continue;
    }
    if (name === 'table' && !close) { flush(); table = { head: [], rows: [], row: [], inHead: false, cell: null, th: 0 }; continue; }
    if (name === 'p' && !card) { flush(); kick = !close && !!a.class?.split(/\s+/).includes('label-red'); continue; }
    if (/^h[1-6]$/.test(name)) {
      flush();
      if (card) continue;
      heading = close ? null : (Math.min(3, Number(name[1])) as 1 | 2 | 3);
      continue;
    }
    if (name === 'ul' || name === 'ol') {
      flush();
      if (!close) lists.push({ ordered: name === 'ol', items: [] });
      else { const l = lists.pop(); if (l?.items.length) { const outer = lists[lists.length - 1]; if (outer) outer.items.push(...l.items); else blocks.push({ t: 'list', ordered: l.ordered, items: l.items }); } }
      continue;
    }
    if (BLOCK.has(name)) flush();
  }
  flush();
  return { title, description, blocks: dedupe(blocks) };
}

/** A repeated block next to itself (a heading drawn twice for the screen and the print layout) is shown once. */
function dedupe(b: Block[]): Block[] {
  return b.filter((x, i) => i === 0 || JSON.stringify(x) !== JSON.stringify(b[i - 1]));
}
