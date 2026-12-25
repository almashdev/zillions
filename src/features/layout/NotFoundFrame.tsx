"use client";

import { usePathname } from "next/navigation";
import { StorefrontLayout } from "./StorefrontLayout";

// A missing page on the public site keeps the menu, the search and the footer. Inside a portal its own frame is already around it.
const PORTAL = /^\/(staff|admin|shop|account|investor)(\/|$)/;
export function NotFoundFrame({ children }: { children: React.ReactNode }) {
  return PORTAL.test(usePathname()) ? <main>{children}</main> : <StorefrontLayout>{children}</StorefrontLayout>;
}
