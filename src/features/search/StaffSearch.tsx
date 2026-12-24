"use client";
import { useRouter } from "next/navigation";
import "@almash/kit/search/search.css";
import { SiteSearch } from "@almash/kit/search/widget";

/** Search in the staff portal: "/" or Ctrl+K opens it. It finds the pages of the person's role and the records they may open: an
 *  order, a quote or a job by number, a person by name, email or phone. Everything comes from `mineUrl`, which knows who is signed
 *  in; the kit asks `indexUrl` without the session, so it is only the empty public list here. */
export function StaffSearch() {
  const router = useRouter();
  return <SiteSearch brand="Zillions staff" groups={{}} indexUrl="/api/search/staff" mineUrl="/api/search/staff" navigate={router.push} placeholder="A name, a number, an email or a page" />;
}
