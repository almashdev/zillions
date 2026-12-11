import type { ComponentType } from 'react';
import type { Portal } from '@almash/kit/native-app/PortalShell';
import type { RouteDef } from '../routes';

/** One slice of the app: its routes, its screens and (if it is a portal) its tabs. Each slice is one file and one owner. */
export interface Slice {
  routes: RouteDef[];
  screens: Record<string, ComponentType<any>>;
  /** shown in the portal switcher for people with this role; public needs none */
  portals?: Portal[];
}
