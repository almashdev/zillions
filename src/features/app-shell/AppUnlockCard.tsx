'use client';
import { AppUnlockCard as KitAppUnlockCard } from '@almash/kit/native/AppUnlockCard';
import { UNLOCK_KEY } from './unlock';

// Face ID or fingerprint unlock on the profile, in the store app only: the kit's one card (REQ-078) in this brand's style.
export function AppUnlockCard() {
  return <KitAppUnlockCard appName="Zillions" androidTitle="Unlock Zillions" unlockKey={UNLOCK_KEY} classes={{ section: 'border border-brand-grey-dark bg-white p-5 space-y-3', title: 'font-subheading font-semibold uppercase tracking-wide text-xl', label: 'flex gap-3 items-start', text: 'text-sm text-brand-grey-mid', msg: 'text-sm text-brand-grey-mid' }} />;
}
