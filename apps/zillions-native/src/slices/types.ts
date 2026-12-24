import type { ComponentType, ReactNode } from 'react';
import type { RouteDef } from '../routes';

/** A tab of a portal: the site address it shows, or (Work and Menu of the staff) a screen the site has no page for. */
export type PortalTab = { id: string; label: string } & ({ address: string } | { render: () => ReactNode });
export type Portal = { id: string; label: string; role: string; tabs: PortalTab[] };

/** One slice of the app: its routes, its screens and (if it is a portal) its tabs. Each slice is one file and one owner. */
export interface Slice {
  routes: RouteDef[];
  screens: Record<string, ComponentType<any>>;
  /** shown in the portal switcher for people with this role; public needs none */
  portals?: Portal[];
}
