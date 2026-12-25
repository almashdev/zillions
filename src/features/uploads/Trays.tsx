'use client';

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { UploadTray } from "@almash/kit/uploads/tray";
import { guestKey, type Outbox } from "@almash/kit/uploads";
import "@almash/kit/uploads/uploads.css";
import { orderUploads, staffUploads, uploads } from "./queue";

function Tray({ box, user }: { box: Outbox; user?: string | null }) {
  const router = useRouter();
  return <UploadTray box={box} user={user} onSaved={() => router.refresh()} link={(href, text, c) => <Link href={href} className={c}>{text}</Link>} />;
}
/** What is still on its way for the signed-in customer or print shop member (their id; null when signed out). */
export const AccountTray = ({ user }: { user: string | null }) => <Tray box={uploads} user={user} />;
export const StaffTray = ({ user }: { user: string }) => <Tray box={staffUploads} user={user} />;
/** An order page needs no sign-in: this browser has a random key for a day. */
export function OrderTray() {
  useEffect(() => { void orderUploads.setUser(guestKey("zillions")); }, []);
  return <Tray box={orderUploads} />;
}
