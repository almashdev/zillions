"use client";
import { useRouter } from "next/navigation";
import "@almash/kit/search/search.css";
import { SiteSearch } from "@almash/kit/search/widget";

/** Search in the staff portal: "/" or Ctrl+K opens it; it lists the portal's own pages for the person's role. */
export function StaffSearch() {
  const router = useRouter();
  return <SiteSearch brand="Zillions staff" groups={{ desks: "Desks" }} indexUrl="/api/search/staff" navigate={router.push} placeholder="A desk, like Leads or Reports" />;
}
