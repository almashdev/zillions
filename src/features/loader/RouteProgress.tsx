'use client';
import { RouteProgress as KitProgress } from '@almash/kit/loader';
import { shapeFor } from './skeletons';

// The kit's tap feedback and page skeletons (REQ-078) with Zillions' route map, mark and file paths.
const DOWNLOADS = ['shop/files', 'staff/files', 'q', 'po', 'r'];
export function RouteProgress() { return <KitProgress shapeFor={shapeFor} mark="/Icon.png" downloads={DOWNLOADS} />; }
