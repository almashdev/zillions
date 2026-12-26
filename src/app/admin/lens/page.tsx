import '@almash/kit/lens/lens.css';
import { LensPanel } from '@/features/staff/ClientPanels';
import { PageHead, Card } from '@/features/staff/kit';
import { requireLearnAdmin } from '@/features/learn/server';

// Admin > Lens (REQ-112, kit 0.46.0): where people click and get stuck on the public pages, replays, heat maps, visits from AI
// answer engines, and a Watch page on a live visitor. Only visitors who accepted analytics; nothing typed is kept.
export const metadata = { title: 'Lens', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';
export default async function LensPage() {
  await requireLearnAdmin();
  return (
    <>
      <PageHead title="Lens" kicker="Admin" purpose="Where people click, get stuck and stop reading on the public pages." />
      <Card title="Lens"><LensPanel admin /></Card>
    </>
  );
}
