export const plain = (html: string) => html.replace(/<[^>]*>/g, " ").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/\s+/g, " ").toLowerCase();

/** The sections that hold every word asked for. A section whose title does not match shows only its parts (from one
 *  heading to the next) that do, so an answer in a long section is on the screen at once. */
export function findInGuide<S extends { title: string; blurb: string; html: string }>(sections: S[], query: string): S[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean), has = (t: string) => words.every((w) => t.includes(w));
  if (query.trim().length < 2) return sections;
  return sections.flatMap((s) => {
    if (has(plain(`${s.title} ${s.blurb}`))) return [s];
    const parts = s.html.split(/(?=<h3[ >])/).filter((p) => has(plain(p)));
    return parts.length ? [{ ...s, html: parts.join("") }] : has(plain(s.html)) ? [s] : [];
  });
}
