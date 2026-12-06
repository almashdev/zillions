'use client';
import { AppAlertsCard as KitCard } from '@almash/kit/push/AppAlertsCard';
import { pushState, registerPush, setPushTopics, testPush, unregisterPush } from '@/features/push/actions';
import { ANDROID_CHANNEL, topicLabel } from './topics';

// Phone alerts in the store app: the kit's card (REQ-078) with Zillions' words, actions and classes.
const BTN = 'font-subheading font-semibold uppercase tracking-wide px-4 py-2';
const C = {
  section: 'border border-brand-grey-dark bg-white p-5 space-y-3', title: 'font-subheading font-semibold uppercase tracking-wide text-xl',
  list: 'space-y-2', label: 'flex gap-3 items-start', hint: 'text-sm text-brand-grey-mid', buttons: 'flex flex-wrap gap-3',
  ghost: `border border-brand-black text-brand-black ${BTN}`, intro: 'font-body',
  primary: `bg-brand-red text-white ${BTN}`, msg: 'text-sm text-brand-grey-mid'
};
const ACTIONS = { pushState, registerPush, setPushTopics, testPush, unregisterPush };
export function AppAlertsCard() {
  return <KitCard appName="Zillions" intro="Get a notice on this phone the moment your proof is ready, your order ships or a quote is waiting."
    actions={ACTIONS} topicLabel={topicLabel} channel={ANDROID_CHANNEL} classes={C} primaryProps={{ 'data-bm': 'sm' }} />;
}
