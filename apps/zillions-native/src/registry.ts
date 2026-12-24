// Every slice, in match order: the specific ones first, the reader (public) last.
import type { RouteDef } from './routes';
import type { Tabs } from './nav-plan';
import type { Slice } from './slices/types';
import { accountSlice } from './slices/account';
import { commerceSlice } from './slices/commerce';
import { shopSlice } from './slices/shop';
import { investorSlice } from './slices/investor';
import { staffSlice } from './slices/staff';
import { adminSlice } from './slices/admin';
import { publicSlice } from './slices/public';

export const SLICES: Slice[] = [accountSlice, commerceSlice, shopSlice, investorSlice, staffSlice, adminSlice, publicSlice];
export const ROUTES: RouteDef[] = SLICES.flatMap((s) => s.routes);
export const SCREENS = Object.assign({}, ...SLICES.map((s) => s.screens)) as Slice['screens'];
export const PORTALS = SLICES.flatMap((s) => s.portals ?? []);
/** The site addresses that are a tab, so opening one shows the tab and not a second copy of the page. */
export const TABS: Tabs = Object.fromEntries(PORTALS.flatMap((p) => p.tabs.flatMap((t) => ('address' in t ? [[t.address, { portal: p.id, tab: t.id }]] : []))));
