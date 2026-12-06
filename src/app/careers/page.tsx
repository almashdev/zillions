import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { JsonLd, Crumbs } from "@/features/seo/JsonLd";
import { openRoles } from "@/server/careers";
import { staticMeta } from "@/lib/pages";

export const metadata = staticMeta("/careers");

export default async function Careers() {
  const { roles, allRolesUrl, reachable } = await openRoles();
  const trail = [["Home", "/"], ["Careers"]] as const;
  return (
    <StorefrontLayout>
      <JsonLd path="/careers" trail={trail} />
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <Crumbs trail={trail} />
        <h1 className="font-display text-5xl tracking-widest mb-4">Careers at Zillions</h1>
        <p className="font-body text-lg text-brand-black/80 mb-8">Zillions is part of Almash. Applications for every role go through one Almash application, so you fill it in once.</p>
        {roles.length > 0 ? (
          <ul className="flex flex-col gap-4">
            {roles.map((r) => (
              <li key={r.id} className="border border-brand-grey-dark p-5 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-2xl">{r.title}</h2>
                  <p className="font-body text-sm text-brand-black/80">{[r.location, r.type].filter(Boolean).join(", ")}</p>
                  {r.summary && <p className="font-body mt-2 max-w-2xl">{r.summary}</p>}
                </div>
                <a data-bm="primary" href={r.applyUrl} className="inline-flex h-12 items-center px-6 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red-dark" aria-label={`Apply for ${r.title}`}>Apply</a>
              </li>
            ))}
          </ul>
        ) : (
          <p className="font-body border-l-4 border-brand-black bg-brand-grey px-4 py-3" role="status">{reachable ? "There are no open Zillions roles today." : "The list of open roles is loading slowly right now."} You can see every open role across Almash on the central careers page.</p>
        )}
        <p className="mt-8"><a href={allRolesUrl} className="underline underline-offset-2 hover:text-brand-red font-body">See all open roles at Almash</a></p>
      </div>
    </StorefrontLayout>
  );
}
