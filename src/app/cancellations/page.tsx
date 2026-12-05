import Link from "next/link";
import { ContentPage } from "@/features/site/ContentPage";
import { staticMeta } from "@/lib/pages";

export const metadata = staticMeta("/cancellations");

export default function Cancellations() {
  return (
    <ContentPage path="/cancellations" title="Cancellations and refunds" lead="What happens if you change your mind, and what we do if something arrives wrong.">
      <h2>Before we print</h2>
      <p>You can cancel an order until you approve its proof. Any payment is refunded to the way you paid, and you get an email when the refund is sent.</p>
      <h2>After you approve the proof</h2>
      <p>Printing starts at once, so the order cannot be cancelled. If you need a change, write to us right away and we will see what is still possible.</p>
      <h2>If something arrives wrong</h2>
      <p>Reply to your delivery email within 14 days with a photo. A misprint or damage on our side is reprinted or refunded.</p>
      <h2>Need help?</h2>
      <p>The full wording is in our <Link href="/terms">terms</Link>. You can also <Link href="/contact">send us a message</Link>.</p>
    </ContentPage>
  );
}
