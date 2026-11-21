import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { NotifyChoices, type NotifyView } from "@/features/r48/NotifyChoices";
import { call } from "@/server/db";
import { privateMeta } from "@/lib/pages";

export const metadata: Metadata = privateMeta("Your notification choices");
export const dynamic = "force-dynamic";

// Opened from the link at the foot of any email: the choices of the person the email was for, without signing in. The
// link holds no address; it only opens these choices (never an order, a payment or an account).
export default async function NotificationsByLink({ params }: { params: Promise<{ token: string }> }) {
  const token = (await params).token;
  const view = /^[0-9a-f]{64}$/.test(token) ? await call<NotifyView | null>("notify_by_token", token).catch(() => null) : null;
  // a link that is not valid any more is a real 404 (its own not-found.tsx says what to do), never a 200
  if (!view) notFound();
  return (
    <StorefrontLayout>
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-10 font-body">
        <h1 className="font-display text-4xl sm:text-5xl tracking-widest mb-4">What we send you</h1>
        <p className="mb-6">Choose what reaches you by email, text and phone alert. Every update also shows in your account.</p><NotifyChoices view={view} as="token" token={token} />
      </div>
    </StorefrontLayout>
  );
}
