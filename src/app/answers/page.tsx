import { AnswerList } from "@almash/kit/answers/view";
import { ContentPage } from "@/features/site/ContentPage";
import { answers } from "@/lib/answers";
import { staticMeta } from "@/lib/pages";
import { siteData } from "@/server/settings";

export const metadata = staticMeta("/answers");

export default async function Answers() {
  await siteData();
  return <ContentPage offers path="/answers" title="Answers before you order" lead="What people ask about custom shirts, hoodies, hats and totes, with today's prices."><AnswerList all={answers()} /></ContentPage>;
}
