import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';
import { randomUUID } from 'expo-crypto';
import * as ImagePicker from 'expo-image-picker';
import { bugReportFinisher, sendBugForm } from '@almash/kit/native-app/BugReport';
import { appSender, createAppUploads } from '@almash/kit/native-app/uploads';
import { readAnswer, Refused, WORDS, type Result, type Sender } from '@almash/kit/uploads';
import type { Picked } from './design/artwork';
import { useLatest } from './ui';
import { API, BUILD } from './net-session';
import { api, getToken } from './session';
import { shop } from './shop-session';
import { getStaffToken, staffApi } from './staff-session';

// Photos and files sent behind the person (kit uploads). One queue for the phone: a customer or print shop member, a staff member
// and a visitor with an order link may all use it, so each file belongs to a role and leaves with that person's sign-out.
type Role = 'customer' | 'staff';
const ROLE: Record<string, Role> = { claim: 'customer', qc: 'customer', shopStep: 'customer', artwork: 'customer', proof: 'staff', 'bug-shot': 'staff', 'bug-report': 'staff' };
const KEPT = 'zillions-uploads';   // this phone's own id, and whose files wait on it (ids only)
type Who = { phone: string } & Partial<Record<Role, string>>;
let kept: Promise<Who> | null = null;
const who = () => (kept ??= AsyncStorage.getItem(KEPT).then((v) => (v ? (JSON.parse(v) as Who) : null)).catch(() => null).then(async (v) => {
  const w = v ?? { phone: `phone-${randomUUID()}` };
  if (!v) await AsyncStorage.setItem(KEPT, JSON.stringify(w)).catch(() => {});
  return w;
}));

/** Signed out: what this person was still sending goes, on the phone too. */
export async function dropFiles(role: Role, before = Infinity): Promise<void> {
  const w = await who();
  sure[role] = undefined;
  if (uploads.user === null) await uploads.setUser(w.phone);   // what an earlier visit left is read first
  for (const x of [...uploads.finishes].filter((f) => ROLE[f.kind] === role && f.born < before)) uploads.clear(x.group);
  for (const x of [...uploads.jobs].filter((j) => ROLE[j.sender] === role && j.born < before)) uploads.remove(x.id);
  delete w[role]; await AsyncStorage.setItem(KEPT, JSON.stringify(w)).catch(() => {});
}
/** The token files go out with, once it is known to be the token of the person who picked them. A session that ended waits for the
 *  same person; another person signing in clears the files first. */
const AGAIN = 'Sign in again, then press Retry.';
const sure: Partial<Record<Role, string>> = {};
const since: Partial<Record<Role, number>> = {};
const tokenOf = (role: Role) => async (): Promise<string | null> => {
  const token = await (role === 'staff' ? getStaffToken() : getToken());
  if (!token) throw new Refused(AGAIN);
  if (sure[role] !== token) {
    const me = await (role === 'staff' ? staffApi.me() : api.me());
    if (!me.ok) throw me.code === 'auth' ? new Refused(AGAIN) : new Error(me.code);
    const w = await who();
    if (w[role] && w[role] !== me.data.id) await dropFiles(role, since[role]);
    w[role] = me.data.id; await AsyncStorage.setItem(KEPT, JSON.stringify(w)).catch(() => {});
    sure[role] = token;
  }
  return token;
};
/** A new sign-in: another person's files go, the same person's carry on. */
export function signedIn(role: Role): void {
  since[role] = Date.now();
  void tokenOf(role)().then(() => { for (const j of uploads.jobs) if (ROLE[j.sender] === role && j.error === AGAIN) uploads.retry(j.id); uploads.wake(); }, () => {});
}

const headers = () => ({ 'x-zillions-build': String(BUILD) });
/** Posts a save with its key, so a retry after a lost answer is saved once. */
async function save(path: string, key: string, body: FormData | object): Promise<Result> {
  const token = await tokenOf('customer')(), form = body instanceof FormData;
  const r = await fetch(`${API}${path}`, { method: 'POST', body: form ? body : JSON.stringify(body), headers: { ...headers(), accept: 'application/json', authorization: `Bearer ${token}`, 'idempotency-key': key, ...(form ? {} : { 'content-type': 'application/json' }) } });
  return readAnswer(r.status, await r.text(), WORDS);
}
const q = encodeURIComponent;

export interface ClaimSave { number: string; fields: Record<string, string> }
/** A problem report: what the customer typed, with the ids its photos got when they arrived. */
export function sendClaim(a: ClaimSave, photos: Result[], key: string): Promise<Result> {
  const f = new FormData();
  for (const [k, v] of Object.entries(a.fields)) f.append(k, v);
  for (const p of photos) f.append('photo_id', String(p.id));
  return save(`/orders/${q(a.number)}/claim`, key, f);
}
export type StepBody = { step: string; carrier?: string; tracking?: string; kind?: string; note?: string; checks?: string[] };
export interface StepSave { id: string; body: StepBody }
export const sendStep = (a: StepSave, key: string) => save(`/shop/jobs/${q(a.id)}/act`, key, a.body);

export const shotGroup = (job: string, shot: string) => `qc:${job}:${shot}`;
/** Quality check photos of a job that are not on the server yet. */
export const shotsOnTheWay = (job: string) => uploads.jobs.filter((j) => j.sender === 'qc' && j.args.id === job).length;

// a print file: stored first, then put on its item; both calls carry the same key. No account: the order's own link opens it.
const store = appSender({ url: `${API}/shop/upload`, getToken: async () => null, headers });
const artwork: Sender = async (job, ctx) => {
  const { url } = await store({ ...job, args: { kind: 'design' } }, ctx);
  if (typeof url !== 'string') throw new Refused(WORDS.refused);
  const r = await shop.orderDo(job.args.t!, 'artwork', { item: job.args.item, url, name: job.name }, ctx.key);
  if (!r.ok) throw r.code === 'offline' || r.code === 'rate' ? new Error(r.code) : new Refused(r.error);
  return {};
};

// a bug report of staff: each picture ahead of it, then its words (the site's own route behind it)
const BUG = `${API}/staff/bug-report`;
export const sendBug = sendBugForm(BUG, tokenOf('staff'), headers);

export const uploads = createAppUploads({
  senders: {
    claim: appSender({ url: (a) => `${API}/orders/${q(a.number!)}/claim-photo`, getToken: tokenOf('customer'), headers }),
    qc: appSender({ url: (a) => `${API}/shop/jobs/${q(a.id!)}/qc`, field: 'photo', getToken: tokenOf('customer'), headers }),
    proof: appSender({ url: `${API}/staff/act`, getToken: tokenOf('staff'), headers }),
    'bug-shot': appSender({ url: BUG, field: 'shot', getToken: tokenOf('staff'), headers }),
    artwork
  },
  finishers: {
    'bug-report': bugReportFinisher(sendBug),
    claim: async (a, photos, { key }) => { await sendClaim(a as ClaimSave, photos, key); },
    // each photo of a job is a group of its own, so the step looks for them itself and is tried again until they are there
    shopStep: async (a, _none, { key }) => {
      const s = a as StepSave;
      if (shotsOnTheWay(s.id)) throw new Error('the photos are on their way');
      await sendStep(s, key);
    }
  },
  words: { tray: (n) => `Sending ${n} file${n === 1 ? '' : 's'}` }
});
uploads.onSaved((group) => { if (group.startsWith('qc:')) uploads.wake(); });

/** The app's own copy of a picked file: the picker's is in a cache the phone may empty. A full phone sends the picker's. */
async function own(f: { uri: string; type: string }): Promise<string> {
  const dir = `${FileSystem.documentDirectory}uploads/`, to = `${dir}p${randomUUID()}.bin`;
  try { await FileSystem.makeDirectoryAsync(dir, { intermediates: true }).catch(() => {}); await FileSystem.copyAsync({ from: f.uri, to }); return to; } catch { return f.uri; }
}
/** One file that is all its place needs (a print file, a proof): it goes by itself. Answers a problem in plain words, or null. */
export async function sendFile(f: Picked, o: { group: string; sender: string; args: Record<string, string>; mb: number }): Promise<string | null> {
  const i = await FileSystem.getInfoAsync(f.uri).catch(() => null), size = i?.exists ? i.size : 1;
  if (size > o.mb * 1024 * 1024) return uploads.words.big(o.mb);
  const uri = await own(f);
  uploads.clear(o.group);   // a refused file gives way to the new one
  return uploads.add({ group: o.group, file: { uri, type: f.type, size, name: f.name }, name: f.name, sender: o.sender, args: o.args, shrink: false, alone: true, limit: { bytes: o.mb * 1024 * 1024 } }) === null ? uploads.words.signIn : null;
}
/** All missing photos of a job from one pick: they fill the list in its order. */
export async function pickShots(job: string, shots: string[]): Promise<string | null> {
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8, exif: false, allowsMultipleSelection: true, selectionLimit: shots.length, orderedSelection: true,
    preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible }).catch(() => null);
  if (!r) return uploads.words.unreadable;
  if (r.canceled) return null;
  let note: string | null = r.assets.length > shots.length ? `${r.assets.length - shots.length} not added: the list needs ${shots.length}.` : null;
  for (const [i, a] of r.assets.slice(0, shots.length).entries())
    note = (await sendFile({ uri: a.uri, name: a.fileName ?? '', type: a.mimeType ?? 'image/jpeg' }, { group: shotGroup(job, shots[i]!), sender: 'qc', args: { id: job, shot: shots[i]! }, mb: 15 })) ?? note;
  return note;
}

/** Who the queue belongs to: this phone, until someone signs out. */
export function usePhone(): string | undefined {
  const [id, setId] = useState<string>();
  useEffect(() => { void who().then((w) => setId(w.phone)); }, []);
  return id;
}
/** Read the screen again when files or a save of these groups went through. */
export function useSaved(start: string, load: () => unknown): void {
  const fn = useLatest(load);
  useEffect(() => uploads.onSaved((g) => { if (g.startsWith(start)) void fn(); }), [start, fn]);
}
