'use client';
import { usePathname } from 'next/navigation';
import { PageSkeleton, shapeFor } from './skeletons';

/** The skeleton of the page being loaded, by its address: what every portal's loading.tsx renders. */
export function RouteSkeleton() {
  return <PageSkeleton shape={shapeFor(usePathname() ?? '/')} />;
}
