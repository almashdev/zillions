import Link from "next/link";
import { PageHead } from "@almash/kit/ui";

/** A signed-in person who is not on any active shop's member list. */
export function NotMember({ email }: { email: string }) {
  return (
    <>
      <PageHead title="No print shop on this email" purpose={`${email} is not a member of an approved print shop.`} />
      <p className="font-body mb-3">Applied already? We email you as soon as your shop is approved. Want to join? <Link href="/for-print-shops" className="underline">Apply as a print shop</Link>.</p>
      <p className="font-body">Signed in with another email before? Sign out and use the address your shop gave us.</p>
    </>
  );
}
