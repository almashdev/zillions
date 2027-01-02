import { currentCustomer } from "@/server/session";
import { shopDocumentFile } from "@/server/shop-documents";

// A document of the signed-in person's own print shop.
export const dynamic = "force-dynamic";
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await currentCustomer();
  return me ? shopDocumentFile(me.id, (await params).id) : new Response("Not found", { status: 404 });
}
