import { StorefrontLayout } from "@/features/layout/StorefrontLayout";

// A choices link that is not valid any more: a real 404 with a way forward.
export default function NotificationsLinkNotFound() {
  return (
    <StorefrontLayout>
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-10 font-body">
        <h1 className="font-display text-4xl sm:text-5xl tracking-widest mb-4">What we send you</h1>
        <p role="alert">This link is not valid any more. Open the link in a newer email from us, or sign in to your account and open Notifications.</p>
      </div>
    </StorefrontLayout>
  );
}
