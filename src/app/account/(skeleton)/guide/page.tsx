import type { Metadata } from "next";
import "@almash/kit/learn/learn.css";
import { forStore } from "@/server/store-meta";
import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { privateMeta } from "@/lib/pages";
import { GuideReader } from "@/features/learn/GuideReader";
import { renderGuide } from "@almash/kit/guides";
import type { GuideKind } from "@almash/kit/learn";
import guide from "../../../../../docs/guides/content/customer.json";

export function generateMetadata(): Promise<Metadata> { return forStore(privateMeta("Your guide")); }

// The customer guide, from docs/guides/src/customer.md (built into content JSON by npm run learn:build).
const html = renderGuide(guide.sections.map((s) => ({ id: s.slug, slug: s.slug, kind: s.kind, title: s.title, body_md: s.body_md }))).html;
const book = [{ portal: guide.portal, title: guide.title, blurb: guide.blurb,
  sections: guide.sections.map((s) => ({ slug: s.slug, kind: s.kind as GuideKind, title: s.title, blurb: s.blurb ?? "", html: html[s.slug] ?? "" })) }];

export default function AccountGuide() {
  return <StorefrontLayout><div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10"><GuideReader guides={book} base="/account/guide" /></div></StorefrontLayout>;
}
