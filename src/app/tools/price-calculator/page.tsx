import { faq } from "@almash/kit/seo";
import { VizFaq } from "@almash/kit/seo-viz";
import "@/features/seo/viz";
import { MethodChart } from "@/features/tools/MethodChart";
import { PriceCalc } from "@/features/tools/PriceCalc";
import { ToolPage } from "@/features/tools/ToolPage";
import { siteData } from "@/server/settings";
import { staticMeta } from "@/lib/pages";
import { money, shippingFacts } from "@/lib/seo-pages";
import { defaultSpec, FULL_COLOUR, quoteFor, screenBeatsDtf } from "@/lib/price-options";

export const metadata = staticMeta("/tools/price-calculator");
export default async function Calculator() {
  await siteData();
  const ship = shippingFacts(); const at = (q: number) => quoteFor(defaultSpec("t-shirt", "screen_print", q), "screen_print")!;
  const one = quoteFor(defaultSpec("t-shirt", "dtf", 1), "dtf")!; const cross = screenBeatsDtf("t-shirt", 1);
  const items = [
    { question: "What is in the price?", answer: `The garment, the decoration, the setup and the speed you pick. Sales tax and shipping come on top: shipping in Canada is ${money(ship.flat)}, and free from ${money(ship.freeFrom)}.` },
    { question: "How much do 50 custom T-shirts cost?", answer: `${money(at(50).total)} before tax with a one colour screen print, or ${money(at(50).each)} a shirt with the setup included.` },
    { question: "How much is one custom T-shirt?", answer: `${money(one.total)} before tax and shipping, with a full-colour DTF print up to 10 by 10 inches.` },
    ...(cross ? [{ question: "When is screen printing cheaper than DTF?", answer: `For a one colour print on a T-shirt, from ${cross} pieces. Each added colour needs its own screen, so the point moves up with every colour.` }] : [])
  ];
  return (
    <ToolPage path="/tools/price-calculator" h1="Custom merch price calculator" lead="Set the quantity, the colours and the size. You see the price a piece and the total with every method that works, from the same pricing as our checkout." nodes={[faq(items)]}>
      <PriceCalc pickProduct />
      <h2 className="text-3xl mt-12 mb-4">One colour, by quantity</h2><MethodChart />
      <h2 className="text-3xl mt-12 mb-4">Full colour, by quantity</h2><MethodChart colours={FULL_COLOUR} />
      <div className="mt-10"><VizFaq items={items} /></div>
    </ToolPage>
  );
}
