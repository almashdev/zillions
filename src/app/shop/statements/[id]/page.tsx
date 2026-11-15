import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { StatementView, type Statement } from "@/features/shop/StatementView";
import { call } from "@/server/db";
import { currentCustomer } from "@/server/session";

export const metadata = { title: "Statement" };
export const dynamic = "force-dynamic";

export default async function ShopStatement({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await currentCustomer();
  if (!me) redirect(`/account/login?next=/shop/statements/${id}`);
  const s = /^[0-9a-f-]{36}$/.test(id) ? await call<Statement | null>("shop_statement", me.id, id) : null;
  if (!s) notFound();
  return <><p className="font-body text-sm mb-3 print:hidden"><Link href="/shop/statements" className="underline">All statements</Link></p><StatementView s={s} /></>;
}
