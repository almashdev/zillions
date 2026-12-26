import 'server-only';
import { cache } from 'react';
import { blogTick, aiAsk, syncSeedTexts, type BlogStore, type Post, type PostStatus } from '@almash/kit/blog';
import { aiAvailable } from '@almash/kit/ai';
import { aiSpend } from './ai-spend';
import { call } from './db';
import { jobFailed } from './job-failed';
import { NOTES } from '@/features/notes/config';
import { NOTE_SEEDS } from '@/features/notes/seeds';

// REQ-085: the quiet blog's reads and writes. The database functions are for the server only (migration 0073).
type Row = Record<string, unknown>;
const toPost = (r: Row): Post => ({
  slug: String(r.slug), title: String(r.title), description: String(r.description), bodyMd: String(r.body_md), topicId: String(r.topic_id), personaId: String(r.persona_id),
  tags: (r.tags as string[]) ?? [], status: r.status as PostStatus, links: (r.links as string[]) ?? [], publishedAt: r.published_at ? new Date(r.published_at as string).toISOString() : null,
  updatedAt: new Date(r.updated_at as string).toISOString(), source: r.source as Post['source']
});

export const notesStore: BlogStore = {
  async list(o) { return (await call<Row[]>('note_list')).map(toPost).filter((p) => !o?.status || p.status === o.status); },
  async get(slug) { const r = await call<Row | null>('note_get', slug); return r ? toPost(r) : null; },
  async save(p) {
    await call('note_save', { slug: p.slug, title: p.title, description: p.description, body_md: p.bodyMd, topic_id: p.topicId, persona_id: p.personaId, tags: [...p.tags], status: p.status,
      links: [...p.links], published_at: p.publishedAt, source: p.source });
  }
};

export const publishedNotes = cache(() => notesStore.list({ status: 'published' }).catch(() => [] as Post[]));
export const publishedNote = cache(async (slug: string) => { const p = /^[a-z0-9][a-z0-9-]{1,119}$/.test(slug) ? await notesStore.get(slug).catch(() => null) : null; return p?.status === 'published' ? p : null; });

let running = false;
/** One post. A topic that could not be written rests for 30 days (0180) and staff read why. */
async function writeNote(): Promise<void> {
  const rest = await call<string[]>('note_topic_failed', null);
  const r = await blogTick({ cfg: { ...NOTES, topics: NOTES.topics.filter((t) => !rest.includes(t.id)) }, store: notesStore, seeds: {}, ask: aiAsk(process.env, { spend: aiSpend }) });
  if (r.write.done === 'error') throw new Error(r.write.message);
  if (r.write.done !== 'failed') return;
  await call('note_topic_failed', r.write.topicId);
  await jobFailed('notes', `The post on ${r.write.topicId} was not written: ${r.write.message ?? r.write.problems.join('; ')}`);
}
/** The notes job: new seed posts at once, then one model-written post when the cadence allows. The model is slow, so the write runs in the
 *  background and never overlaps itself; the tick returns after the seeds. */
export async function runNotes(): Promise<{ seeded: number; writing: boolean }> {
  const seeded = await syncSeedTexts(notesStore, NOTE_SEEDS);
  if (!aiAvailable(process.env) || running) return { seeded, writing: running };
  running = true;
  void writeNote().catch((e) => jobFailed('notes', e)).finally(() => { running = false; });
  return { seeded, writing: true };
}
