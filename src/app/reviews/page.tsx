import { ContentPage } from "@/features/site/ContentPage";
import { call } from "@/server/db";
import { staticMeta } from "@/lib/pages";

export const metadata = staticMeta("/reviews");
export const revalidate = 300;

interface Row { rating: number; comment: string | null; name: string; date: string }

// Reviews the team published, newest first. No star rating is put in the page's structured data: search engines treat a
// business rating of its own site as self-serving, so the reviews stay readable text.
export default async function Reviews() {
  const rows = await call<Row[]>("reviews_published", 50).catch(() => []);
  return (
    <ContentPage offers path="/reviews" title="Customer reviews" lead="What customers say after their order arrives. Every review comes from a delivered order.">
      {rows.length === 0 ? <p>No reviews are published yet. After your order is delivered we email you a link to leave one.</p> : rows.map((r, i) => (
        <section key={i}>
          <h2>{r.rating} of 5 stars</h2>
          {r.comment ? <p>{r.comment}</p> : null}
          <p>{r.name}</p>
        </section>
      ))}
    </ContentPage>
  );
}
