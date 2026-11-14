import '@almash/kit/learn/learn.css';
import { GuideBook } from '@almash/kit/learn/ui';
import { needStaff } from '@/features/staff/need';
import { learn, LEARN } from '@/features/learn/server';

export const metadata = { title: 'Guide' };
export default async function GuidePage({ searchParams }: { searchParams: Promise<{ portal?: string }> }) {
  const staff = await needStaff();
  const { portal } = await searchParams;
  return <GuideBook guides={await learn.guides(staff.id)} portal={portal} base={LEARN.guide} />;
}
