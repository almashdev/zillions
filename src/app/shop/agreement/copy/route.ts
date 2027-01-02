import { currentCustomer } from "@/server/session";
import { shopAgreementCopy } from "@/server/fulfilment";

// The signed agreement of the signed-in person's own print shop, with its certificate.
export const dynamic = "force-dynamic";
export async function GET() {
  const me = await currentCustomer();
  return me ? shopAgreementCopy(me.id) : new Response("Not found", { status: 404 });
}
