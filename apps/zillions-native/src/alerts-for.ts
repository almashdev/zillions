/** Who the phone's alerts are for, kept on the phone: the person who turned them on, `off` when they were stopped by hand, and `forget` when a
 *  sign-out could not reach Firebase and must be finished later. */
export type AlertsKept = 'customer' | 'staff' | 'off' | 'forget' | null;
/** What to do now, from what is kept and who is signed in. A customer gets alerts without asking again (the phone's own permission rules);
 *  staff turn them on by hand. When the person they were for is gone, the phone's address for alerts is dropped, so nothing meant for them arrives. */
export function alertsFor(kept: AlertsKept, customer: boolean, staff: boolean): 'customer' | 'staff' | 'forget' | null {
  if (kept === 'off') return customer || staff ? null : 'forget';
  if (kept === 'staff' && staff) return 'staff';
  if (customer) return 'customer';
  return kept === null ? null : 'forget';
}
