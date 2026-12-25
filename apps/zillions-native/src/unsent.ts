import { useRef } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { randomUUID } from 'expo-crypto';
import { cleanContact, reachable } from '@almash/kit/leads';
import { shop } from './shop-session';

// A form left unfinished (REQ-045), as on the site: a complete contact is kept when the person leaves its field, so somebody can help them
// finish. Nothing else they typed is sent. The mark says nothing about the person: one row for each form and phone needs it.
const KEY = 'zillions-form-mark';
let line: Promise<unknown> = Promise.resolve();   // one at a time: a save on its way never arrives after "sent"
const mark = async () => { const have = await AsyncStorage.getItem(KEY); if (have) return have; const v = randomUUID(); await AsyncStorage.setItem(KEY, v); return v; };
const post = (b: Record<string, unknown>) => { line = line.then(async () => shop.typed({ mark: await mark(), ...b })).catch(() => undefined); };

export function useUnsent(form: 'quote' | 'contact' | 'checkout' | 'partner' | 'print_shop', page: string, f: { name: string; email: string; phone: string }) {
  const last = useRef('');
  return {
    /** `onBlur` of the name, email and phone fields */
    left: () => { const c = cleanContact(f), key = JSON.stringify(c); if (reachable(c) && key !== last.current) { last.current = key; post({ op: 'typed', form, about: page, ...c }); } },
    /** the form went through: always told, the contact may be from an earlier visit to this screen */
    sent: () => { post({ op: 'sent', form }); last.current = ''; }
  };
}
