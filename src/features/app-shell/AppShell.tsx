'use client';
import './app-shell.css';
import KitAppShell from '@almash/kit/native/AppShell';
import { registerPush } from '@/features/push/actions';
import { appPathOf } from '@/lib/native/shell';
import { UNLOCK_KEY } from './unlock';

// The store app's layer over the site: the kit's one app shell (@almash/kit/native/AppShell, REQ-078) with this brand's
// name, mark, buttons and actions. Loaded only inside the app (AppShellMount).
export default function AppShell() {
  return <KitAppShell appName="Zillions" androidTitle="Unlock Zillions" unlockKey={UNLOCK_KEY} appPathOf={appPathOf}
    mark={<img src="/brand/zillions-mark.svg" alt="" width={72} height={72} />}
    onPushToken={(token, platform) => void registerPush({ token, platform, device: 'Phone' })} signOut={'/api/account/signout'}
    buttons={{ open: { 'data-bm': 'sm', className: 'bg-brand-red text-white font-subheading font-semibold uppercase tracking-wide px-4 py-2' }, close: { className: 'border border-brand-black text-brand-black font-subheading font-semibold uppercase tracking-wide px-4 py-2' }, unlock: { 'data-bm': 'sm', className: 'bg-brand-red text-white font-subheading font-semibold uppercase tracking-wide px-4 py-2' } }} />;
}
