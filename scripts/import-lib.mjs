// Shared by the one-time imports: arguments, the source (a file by default, a live address only when asked), and the
// rule that nothing is written unless --apply is given. A run without --apply is a dry run: it reads, maps and reports.
import { readFileSync } from 'node:fs';

export function args(argv = process.argv.slice(2)) {
  const o = { apply: false, live: false, file: null, limit: Infinity };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--apply') o.apply = true; else if (a === '--dry-run') o.apply = false; else if (a === '--live') o.live = true;
    else if (a === '--file') o.file = argv[++i] ?? null; else if (a === '--limit') o.limit = Number(argv[++i]);
    else { console.error(`unknown argument: ${a}`); process.exit(2); }
  }
  return o;
}
export const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));
export const slugify = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
export const stripHtml = (html) => String(html ?? '').replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&rsquo;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();

/** The database, only for --apply: the site's own role, which may call functions in schema app and nothing else. */
export async function database() {
  if (!process.env.DATABASE_URL) { console.error('DATABASE_URL is required for --apply'); process.exit(2); }
  const { default: postgres } = await import('postgres');
  const sql = postgres(process.env.DATABASE_URL, { max: 1, onnotice: () => {} });
  return { call: async (fn, arg) => (await sql.unsafe(`select app.${fn}($1) as r`, [arg]))[0]?.r, end: () => sql.end() };
}
export function report(title, o) {
  console.log(`\n${title}`);
  for (const [k, v] of Object.entries(o)) console.log(`  ${k}: ${Array.isArray(v) ? (v.length ? `\n    ${v.join('\n    ')}` : 'none') : v}`);
}
