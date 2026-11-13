#!/usr/bin/env node
// One-time import of the blog posts into the own database. The old site read its posts from another site's feed on
// every page view; from R1 the posts live here (zil.posts) and that feed is no longer read.
//
// Dry run by default: it reads, maps and reports, and writes nothing.
//   node scripts/import-blog.mjs --file export/blogs.json            from a saved copy of the feed (dry run)
//   node scripts/import-blog.mjs --file export/blogs.json --apply    write them (needs DATABASE_URL)
//   node scripts/import-blog.mjs --live                              read the feed at BLOG_FEED_URL (dry run)
// The feed is a list of posts, or { "blogs": [...] } or { "posts": [...] }; a post has a title, a slug, the text
// (content, body or body_md), an optional excerpt, cover image and date.
import { args, database, readJson, report, slugify, stripHtml } from './import-lib.mjs';

/** Simple HTML to Markdown for post bodies: headings, paragraphs, lists, links, bold and italic. */
export function toMarkdown(html) {
  const s = String(html ?? '');
  if (!/<[a-z][\s\S]*>/i.test(s)) return s.trim();
  return s.replace(/<(script|style)[\s\S]*?<\/\1>/gi, '')
    .replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, '\n## $1\n').replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, '\n## $1\n').replace(/<h[3-6][^>]*>([\s\S]*?)<\/h[3-6]>/gi, '\n### $1\n')
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, '\n- $1').replace(/<\/(ul|ol)>/gi, '\n').replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>/gi, '\n\n')
    .replace(/<a[^>]*href="(https?:\/\/[^"]+|\/[^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, '[$2]($1)').replace(/<(strong|b)>([\s\S]*?)<\/\1>/gi, '**$2**').replace(/<(em|i)>([\s\S]*?)<\/\1>/gi, '*$2*')
    .replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&rsquo;/g, "'").replace(/&quot;/g, '"').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

/** One feed entry as a post, or the reason it is left out (the table's rules: title 5 to 120, description 20 to 200). */
export function mapPost(b) {
  const title = String(b.title ?? '').trim();
  const slug = slugify(b.slug || title).slice(0, 100);
  const body_md = toMarkdown(b.body_md ?? b.content ?? b.body ?? b.html ?? '');
  if (title.length < 5 || title.length > 120) return { slug, skip: 'the title is not 5 to 120 characters' };
  if (slug.length < 2) return { slug, skip: 'no address' };
  if (body_md.length < 50) return { slug, skip: 'the post has no text' };
  let description = stripHtml(b.description ?? b.excerpt ?? b.summary ?? '');
  if (description.length < 20) description = stripHtml(body_md.replace(/[#*\[\]()]/g, ' ')).slice(0, 157);
  if (description.length > 200) description = `${description.slice(0, 196).replace(/\s+\S*$/, '')}.`;
  if (description.length < 20) return { slug, skip: 'no description could be made' };
  const date = new Date(b.published_at ?? b.publishedAt ?? b.date ?? b.created_at ?? '');
  const cover = typeof (b.cover_url ?? b.cover ?? b.image) === 'string' && /^https:\/\//.test(b.cover_url ?? b.cover ?? b.image) ? (b.cover_url ?? b.cover ?? b.image) : null;
  return { slug, post: { slug, title, description, body_md, cover_url: cover, published_at: Number.isNaN(date.getTime()) ? null : date.toISOString() } };
}

async function main() {
  const o = args();
  if (!o.file && !o.live) { console.error('give --file <blogs.json> or --live'); process.exit(2); }
  let src;
  if (o.file) src = readJson(o.file);
  else {
    const url = process.env.BLOG_FEED_URL;
    if (!url || !/^https:\/\//.test(url)) { console.error('--live needs BLOG_FEED_URL (https) in the environment'); process.exit(2); }
    const r = await fetch(url, { signal: AbortSignal.timeout(30_000) });
    if (!r.ok) { console.error(`the feed answered ${r.status}`); process.exit(1); }
    src = await r.json();
  }
  const list = (Array.isArray(src) ? src : src.blogs ?? src.posts ?? src.data ?? []).slice(0, o.limit).map(mapPost);
  const ok = list.filter((p) => p.post);
  const dup = ok.filter((p, i) => ok.findIndex((q) => q.slug === p.slug) !== i).map((p) => p.slug);
  report(o.apply ? 'Blog import' : 'Blog import (dry run: nothing is written)', { 'posts read': list.length, 'posts to import': ok.length - dup.length, 'drafts (no date, kept unpublished)': ok.filter((p) => !p.post.published_at).length,
    'left out': list.filter((p) => p.skip).map((p) => `${p.slug || '(no address)'}: ${p.skip}`), 'same address twice (the first is kept)': dup });
  if (!o.apply) { console.log('\nRun again with --apply to write.'); return; }
  const db = await database();
  const seen = new Set(); let n = 0; const failed = [];
  for (const p of ok) { if (seen.has(p.slug)) continue; seen.add(p.slug); try { await db.call('post_upsert', p.post); n++; } catch (e) { failed.push(`${p.slug}: ${e.message}`); } }
  await db.end();
  report('Written', { posts: n, failed });
  if (failed.length) process.exit(1);
}
if (import.meta.url === `file://${process.argv[1]}`) await main();
