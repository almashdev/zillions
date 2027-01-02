import Link from "next/link";
import { Act } from "@/features/staff/Act";
import { Card } from "@/features/staff/kit";
import { when } from "@/features/staff/need";
import { GREETING_NO_ADDRESS } from "@/lib/promo";
import { NEWS_MAX, NEWS_NONE, NEWS_STOPS, newProductLine, newsAsk, newsPeople, newsRun, type ProductNews } from "@/lib/product-news";
import { previewNews } from "@/server/email";

const button = "self-start inline-flex items-center h-11 px-5 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-xs";

/** Admin, Promos, New products (0238): choose, read the email as it will arrive, then send. Choosing only opens the preview. */
export async function NewProducts({ data, chosen, intro }: { data: ProductNews; chosen: string[]; intro: string }) {
  const picked = data.ready.filter((p) => chosen.includes(p.id)), ids = picked.map((p) => p.id).join(",");
  const mail = picked.length > 0 && picked.length <= NEWS_MAX ? await previewNews(picked, intro) : null;
  const warn = !data.address_ok ? GREETING_NO_ADDRESS : !data.stops_ok ? NEWS_STOPS : null;
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start font-body text-sm" data-testid="product-news">
      <Card title={`New products (${data.ready_all})`}>
        {warn && <p className="mb-3 text-brand-red font-semibold">{warn}</p>}
        <p className="mb-3">{newsPeople(data)}</p>
        {data.ready.length === 0 ? <p>{NEWS_NONE}</p> : (
          <form method="get" action="/admin/promos" className="flex flex-col gap-3"><input type="hidden" name="view" value="new" />
            <ul className="flex flex-col">{data.ready.map((p, i) => <li key={p.id} className="border-t border-brand-grey-dark"><label className="flex items-center gap-3 py-2 min-h-11"><input type="checkbox" name="p" value={p.id} defaultChecked={chosen.length ? chosen.includes(p.id) : i < NEWS_MAX} className="w-5 h-5 shrink-0" />
              {/* eslint-disable-next-line @next/next/no-img-element -- the photo route already serves the size it has */}
              {p.photo && <img src={p.photo} alt="" width={48} height={48} loading="lazy" className="w-12 h-12 object-contain shrink-0" />}
              <span className="min-w-0 break-words"><strong>{p.name}</strong><span className="block">{newProductLine(p)}</span></span></label></li>)}</ul>
            <label>Your own words above the list (optional)<br /><textarea name="intro" maxLength={400} defaultValue={intro} className="w-full h-20 px-3 py-2 border border-brand-grey-dark bg-white" /></label>
            <button data-bm="sm" className={button}>Show the email</button>
          </form>)}
      </Card>
      <div className="flex flex-col gap-6 min-w-0">
        {picked.length > NEWS_MAX && <p role="alert" className="text-brand-red font-semibold">Choose at most {NEWS_MAX} products for one email. You chose {picked.length}.</p>}
        {mail && <Card title="The email, as it arrives">
          <p className="mb-3 break-words"><strong>Subject:</strong> {mail.subject}</p>
          <iframe title="The email, as it arrives" sandbox="" srcDoc={mail.html} className="w-full h-[32rem] border border-brand-grey-dark bg-white mb-4" />
          {data.people > 0 && !warn && <Act action="product_news" label="Send the email" fields={{ do: "send", ids, intro }} ask={newsAsk(picked.length, data.people)} />}
          <div className="mt-3"><Act action="product_news" label="Set them aside, no email" tone="plain" fields={{ do: "skip", ids }} ask="Set these products aside? They will not be announced." /></div>
        </Card>}
        {data.runs.length > 0 && <Card title="Sent"><ul>{data.runs.map((r) => <li key={r.id} className="border-t border-brand-grey-dark py-2 first:border-t-0">{when(r.at)}: {newsRun(r)}.</li>)}</ul></Card>}
        <p>People choose this under <Link href="/admin/rewards" className="underline">Zillions Rewards</Link> in their notifications, and every email has an unsubscribe link.</p>
      </div>
    </div>
  );
}
