import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import type { TenantContext } from "@/types/database";

// Terms and privacy for a print shop's store, in the store's own name. They describe the same order flow as the main
// site (proofs, production, shipping, refunds) without naming the platform the store runs on.
export function StoreLegal({ kind, tenant }: { kind: "terms" | "privacy"; tenant: TenantContext }) {
  const n = tenant.name;
  return (
    <StorefrontLayout>
      <article className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12 font-body flex flex-col gap-4 [&_h2]:font-display [&_h2]:text-3xl [&_h2]:tracking-widest [&_h2]:mt-4">
        <h1 className="font-display text-5xl tracking-widest">{kind === "terms" ? "Terms of sale" : "Privacy policy"}</h1>
        {kind === "terms" ? <>
          <p>These terms apply to every order placed on the {n} store. &ldquo;We&rdquo; means {n}; &ldquo;you&rdquo; means the person or organization placing the order.</p>
          <h2>Prices</h2><p>Prices are in Canadian dollars and include the garment, the decoration and any setup shown. Sales tax is added at checkout from the province you ship to.</p>
          <h2>Your artwork</h2><p>You confirm you own your artwork or have the right to use it. We use it only to make your order and show you its proof, and may decline artwork that is unlawful or infringes someone else&rsquo;s rights.</p>
          <h2>Proofs</h2><p>Before printing we send a proof. Production starts only when you approve it, and we print what you approve.</p>
          <h2>Payment</h2><p>You pay in full at checkout by card through our secure payment processor. We never see or store your card number.</p>
          <h2>Production and shipping</h2><p>Your order is printed after the proof is approved and shipped to the address you gave, with a tracking number by email.</p>
          <h2>Cancellations and refunds</h2><p>You may cancel for a full refund until you approve the proof. Once production has started, custom items cannot be returned unless they arrive misprinted or damaged; then we reprint them or refund them. Tell us within 14 days of delivery with a photo.</p>
          <h2>Contact</h2><p>Write to {tenant.contact_email}{tenant.contact_phone ? ` or call ${tenant.contact_phone}` : ""}.</p>
        </> : <>
          <p>How {n} collects, uses and protects your personal information, under Canada&rsquo;s Personal Information Protection and Electronic Documents Act (PIPEDA).</p>
          <h2>What we collect</h2><p>Your name, email address, phone number if you give it, shipping address, the artwork you upload and your order history. Card details go straight to our payment processor.</p>
          <h2>Why</h2><p>To make and ship your order, send you its proof and updates, answer your questions and keep the records the law requires.</p>
          <h2>Who sees it</h2><p>Only the people and service providers who make, ship and process your order, each bound to protect it. We do not sell personal information.</p>
          <h2>Email</h2><p>Order emails are sent because you ordered. We send news only if you agreed, and every news email has an unsubscribe link.</p>
          <h2>Your choices</h2><p>Ask to see, correct or delete your information at {tenant.contact_email}. Orders are kept as long as the tax rules require.</p>
        </>}
      </article>
    </StorefrontLayout>
  );
}
