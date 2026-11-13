import 'server-only';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render } from '@almash/kit/guides';

// The how-to guides of the portal are the Markdown files in docs/guides (one source for the repository and the portal),
// rendered by the kit's guide renderer. A file named admin-*.md shows for administrators only.
export interface Guide { slug: string; title: string; adminOnly: boolean; html: string }
let all: Guide[] | null = null;
export function guides(): Guide[] {
  if (all) return all;
  const dir = join(process.cwd(), 'docs', 'guides');
  let files: string[] = [];
  try { files = readdirSync(dir).filter((f) => /^[a-z0-9-]+\.md$/.test(f)).sort(); } catch { /* no guides in this build */ }
  all = files.map((f) => {
    const md = readFileSync(join(dir, f), 'utf8');
    const title = /^#\s+(.+)$/m.exec(md)?.[1]?.trim() ?? f.replace(/\.md$/, '');
    return { slug: f.replace(/\.md$/, ''), title, adminOnly: f.startsWith('admin-'), html: render(md.replace(/^#\s+.+\n/, ''), { idPrefix: 'g' }).html };
  });
  return all;
}
export const guidesFor = (role: string): Guide[] => guides().filter((g) => !g.adminOnly || role === 'admin');
