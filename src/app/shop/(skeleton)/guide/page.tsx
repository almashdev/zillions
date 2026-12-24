import "@almash/kit/learn/learn.css";
import { GuideReader } from "@/features/learn/GuideReader";
import { renderGuide } from "@almash/kit/guides";
import type { GuideKind } from "@almash/kit/learn";
import guide from "../../../../../docs/guides/content/print-shop.json";

export const metadata = { title: "Guide" };

// The print shop partner guide, from docs/guides/src/print-shop.md (built into content JSON by npm run learn:build).
const html = renderGuide(guide.sections.map((s) => ({ id: s.slug, slug: s.slug, kind: s.kind, title: s.title, body_md: s.body_md }))).html;
const book = [{ portal: guide.portal, title: guide.title, blurb: guide.blurb,
  sections: guide.sections.map((s) => ({ slug: s.slug, kind: s.kind as GuideKind, title: s.title, blurb: s.blurb ?? "", html: html[s.slug] ?? "" })) }];

export default function ShopGuide() {
  return <GuideReader guides={book} base="/shop/guide" />;
}
