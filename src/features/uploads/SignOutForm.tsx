'use client';

import { forgetKept } from "@almash/kit/forms/keep";
import { orderUploads, staffUploads, uploads } from "./queue";

/** Every Sign out: files of this person that still wait on the device and contact details kept in a form and the live chat are deleted first, then the form is sent as usual. */
export function SignOutForm({ action, className, children }: { action: string; className?: string; children: React.ReactNode }) {
  async function out(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    for (const name of ["quote-contact", "contact", "partner", "print-shop"]) forgetKept(name);
    try { localStorage.removeItem("ak_chat"); } catch { /* no storage in this browser: nothing was kept */ }   // the live chat (kit chat widget)
    // a browser that never answers does not keep anyone signed in
    await Promise.race([Promise.all([uploads, staffUploads, orderUploads].map((b) => b.signOut())), new Promise((r) => setTimeout(r, 2000))]).catch(() => undefined);
    form.submit();
  }
  return <form action={action} method="post" className={className} onSubmit={out}>{children}</form>;
}
