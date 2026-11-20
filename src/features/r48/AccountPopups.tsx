import { call } from "@/server/db";
import { currentCustomer } from "@/server/session";
import { DataCheckPopup, TermsPopup, type DataCheck, type TermsPending } from "./Popups";

/** The updated terms for the signed-in customer (their print shop's first, when they have one). Nothing for a visitor. */
export async function AccountTerms() {
  const me = await currentCustomer();
  if (!me) return null;
  return <TermsPopup terms={await call<TermsPending | null>("customer_terms", me.id).catch(() => null)} />;
}
/** The details to fix on the signed-in customer's own record, or on the print shop they own. */
export async function AccountChecks({ only }: { only: "customer" | "shop" }) {
  const me = await currentCustomer();
  if (!me) return null;
  const checks = await call<DataCheck[]>("customer_data_checks", me.id).catch(() => [] as DataCheck[]);
  return <DataCheckPopup checks={checks.filter((c) => c.kind === only)} />;
}
