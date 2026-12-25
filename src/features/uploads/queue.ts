'use client';

import { createUploads, formSender, Refused, WORDS, readAnswer, type Result, type Sender } from "@almash/kit/uploads";
import { bugReportFinisher, bugShotSender } from "@almash/kit/bug-report/queue";

// Photos and files sent behind the person (kit uploads, REQ-112). Three queues, because three kinds of people use one browser
// side by side: a customer or a print shop member, a staff member, and a visitor with an order link. Groups and args hold ids
// only. Every Sign out goes through SignOutForm, which empties them.

/** Posts a waiting save with its key, so a retry after a lost answer is saved once. */
async function save(url: string, key: string, body: FormData | string): Promise<Result> {
  const r = await fetch(url, { method: "POST", body, headers: { "Idempotency-Key": key, Accept: "application/json", ...(typeof body === "string" ? { "Content-Type": "application/json" } : {}) } });
  return readAnswer(r.status, await r.text(), WORDS);
}

export interface ClaimSave { fields: Array<[string, string]> }
export interface ShopStepSave { id: string; step: string; fields: Array<[string, string]> }
const formOf = (fields: Array<[string, string]>) => { const f = new FormData(); for (const [k, v] of fields) f.append(k, v); return f; };
/** A problem report: what the customer typed, with the ids its photos got when they arrived. */
export const sendClaim = (a: ClaimSave, photos: Result[], key: string) => save("/api/account/claim", key, formOf([...a.fields, ...photos.map((p): [string, string] => ["photo_id", String(p.id)])]));

export const shotGroup = (job: string, shot: string) => `qc:${job}:${shot}`;
/** Quality check photos of a job that are not on the server yet. */
export const shotsOnTheWay = (job: string) => uploads.jobs.filter((j) => j.sender === "qc" && j.args.id === job).length;

export const uploads = createUploads({
  name: "zillions-account",
  senders: { claim: formSender("/api/account/claim-photo"), qc: formSender("/api/shop/qc", { field: "photo" }) },
  finishers: {
    claim: async (a, photos, { key }) => { await sendClaim(a as ClaimSave, photos, key); },
    // the photos of a job are in one group each, so the step looks for them itself and is tried again until they are there
    shopStep: async (a, _none, { key }) => {
      const s = a as ShopStepSave;
      if (shotsOnTheWay(s.id)) throw new Error("the photos are on their way");
      await save("/api/shop/step", key, formOf(s.fields));
    },
  },
});
uploads.onSaved((group) => { if (group.startsWith("qc:")) uploads.wake(); });

export const staffUploads = createUploads({ name: "zillions-staff", senders: { proof: formSender("/api/staff/proof"), "bug-shot": bugShotSender() }, finishers: { "bug-report": bugReportFinisher() } });

// a print file: stored first, then put on its item; both calls carry the same key
const store = formSender("/api/upload");
const artwork: Sender = async (job, ctx) => {
  const { url } = await store({ ...job, args: { kind: "design" } }, ctx);
  if (typeof url !== "string") throw new Refused(WORDS.refused);
  return save("/api/order/artwork", ctx.key, JSON.stringify({ token: job.args.token, item: job.args.item, url, name: job.name }));
};
export const orderUploads = createUploads({ name: "zillions-order", senders: { artwork }, words: { tray: (n) => `Sending ${n} file${n === 1 ? "" : "s"}` } });
