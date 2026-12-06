'use client';
import { usePathname } from 'next/navigation';
import { PageSkeleton } from '@almash/kit/loader/skeletons';
import { shapeFor } from './skeletons';

/** The skeleton of the page being loaded, by its address: what every portal's loading.tsx renders. */
export function RouteSkeleton() {
  return <PageSkeleton shape={shapeFor(usePathname() ?? '/')} mark="/Icon.png" />;
}
