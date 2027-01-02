import type { Metadata } from "next";
import { forStore } from "@/server/store-meta";
import Link from "next/link";
import { ContentPage } from "@/features/site/ContentPage";
import { StoreLegal } from "@/features/site/StoreLegal";
import { currentTenant } from "@/server/tenant";
import { staticMeta } from "@/lib/pages";
import { ORG } from "@/lib/site-seo";

export function generateMetadata(): Promise<Metadata> { return forStore(staticMeta("/privacy"), "Privacy policy"); }

export default async function Privacy() {
  const tenant = await currentTenant().catch(() => null);
  if (tenant && !tenant.is_platform) return <StoreLegal kind="privacy" tenant={tenant} />;
  return (
    <ContentPage path="/privacy" title="Privacy policy" lead="Last updated January 2, 2027. How Zillions collects, uses and protects personal information, under Canada&rsquo;s Personal Information Protection and Electronic Documents Act (PIPEDA).">
      <h2>What we collect</h2>
      <ul>
        <li>What you give us: your name, email, phone, company, shipping address, artwork and the details of your order or quote request.</li>
        <li>What you typed and did not send: if you leave your email or phone in one of our forms or the checkout and go without sending it, we keep that contact and the name of the form for up to 90 days, so a person can offer to help you finish. We keep nothing else you typed. If you agreed to our news and offers, we may send you one email with the link to finish; if you did not, no such email goes out. We do not do this if you chose only what is needed in the cookie notice, or if your browser sends Global Privacy Control. Ask us and we delete it.</li>
        <li>Payment: your card is handled by our payment processor; we receive only a confirmation, the card brand and its last four digits.</li>
        <li>How you use the site: the pages you view and the forms you start, measured by our own analytics on our own server. For our staff&rsquo;s visitor map we keep the town and a point about 1 km wide for each visit, for 8 days, and never your network address. We use no advertising trackers.</li>
      </ul>
      <h2>Why we use it</h2>
      <p>To quote, make, ship and support your order; to send the emails your order needs (receipts, proofs, shipping updates); to answer your messages; to prevent fraud; and to improve the site. We keep what the law requires for tax and accounting, and delete the rest when it is no longer needed.</p>
      <h2>Marketing emails</h2>
      <p>We may send you news and offers by email when Canada&rsquo;s Anti-Spam Legislation (CASL) allows it, for example after you order or ask for a quote. Every marketing email has a one-click unsubscribe link, and unsubscribing never stops the emails your order needs.</p>
      <h2>Who we share it with</h2>
      <p>Only the service providers that help us run Zillions, each bound to protect it: our payment processor, our email providers, our shipping carriers, our hosting, the AI services named under Chat and messages, and Google, which delivers the app&rsquo;s alerts. We do not sell personal information. A print shop storefront on Zillions receives the orders placed in its own store.</p>
      <h2>Chat and messages</h2>
      <p>What you write to us in the chat or the contact form is read by AI services run by Cloudflare and Anthropic, to write answers. Our team reads it too. In the app, we ask you before your first chat words are sent.</p>
      <h2>Phone alerts and app error reports</h2>
      <p>When you turn alerts on in the app, we keep the token your phone gives for them and use it only to send them, through Google. When something goes wrong in the app, it sends our server a report: what went wrong, the app version and the screen, with email addresses and long numbers masked.</p>
      <h2>Voice in the app</h2>
      <p>When you press &quot;Speak instead of typing&quot; or &quot;Fill by voice&quot;, the recording goes through our server to Cloudflare, whose speech service turns it into words. We do not keep the recording.</p>
      <h2>Cookies</h2>
      <p>We use cookies to keep your cart and your sign-in, and a first-party cookie to count visits. If you choose "all" in the cookie notice, we also keep where you click and how far you read on our public pages, with the page text masked and nothing you type, and a signed-in customer keeps clicks only. It is kept for a short time (30 days unless we change it) and then deleted. You can choose in the cookie notice and clear cookies in your browser at any time.</p>
      <h2>Your choices</h2>
      <p>You can ask to see, correct or delete the personal information we hold about you, or withdraw consent, by writing to <a href={`mailto:${ORG.email}`}>{ORG.email}</a> or through the <Link href="/contact">contact page</Link>. We reply within 30 days. If you are not satisfied, you can contact the Office of the Privacy Commissioner of Canada.</p>
      <h2>Security</h2>
      <p>Information is sent over encrypted connections and stored on access-controlled servers. Staff see only what their role needs, and every sensitive change is logged.</p>
      <p>See also our <Link href="/terms">terms of sale and use</Link>.</p>
    </ContentPage>
  );
}
