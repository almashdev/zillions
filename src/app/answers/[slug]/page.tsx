import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { answerBySlug, answerNodes, answerPath } from "@almash/kit/answers";
import { AnswerBody } from "@almash/kit/answers/view";
import { ContentPage } from "@/features/site/ContentPage";
import { answers } from "@/lib/answers";
import { dynamicMeta } from "@/lib/pages";
import { SITE } from "@/lib/site-seo";
import { siteData } from "@/server/settings";

type Props = { params: Promise<{ slug: string }> };
/** The list with the prices of this minute, and the page asked for. */
async function read(p: Props) {
  await siteData();
  const all = answers();
  return { all, page: answerBySlug(all, (await p.params).slug) ?? notFound() };
}

export async function generateMetadata(p: Props): Promise<Metadata> {
  const { page } = await read(p);
  return dynamicMeta({ title: page.title, description: page.description, path: answerPath(page) });
}

export default async function Answer(p: Props) {
  const { all, page } = await read(p);
  return (
    <ContentPage offers path={answerPath(page)} title={page.question} parent={["Answers", "/answers"]} nodes={answerNodes(SITE, page).slice(1)}>
      <AnswerBody page={page} all={all} button="inline-flex min-h-12 items-center px-6 !bg-brand-red !text-white !no-underline font-subheading font-semibold uppercase tracking-widest text-sm hover:!bg-brand-red-dark" />
    </ContentPage>
  );
}
