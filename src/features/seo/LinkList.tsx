export function LinkList({ title, links }: { title: string; links: Array<{ href: string; label: string }> }) {
  if (links.length === 0) return null;
  return (
    <section className="mt-10">
      <h2 className="text-3xl mb-4">{title}</h2>
      <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-2 font-body">
        {links.map((l) => <li key={l.href}><a href={l.href} className="underline underline-offset-2 hover:text-brand-red">{l.label}</a></li>)}
      </ul>
    </section>
  );
}
