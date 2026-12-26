import { notFound } from "next/navigation";
import "@almash/kit/sign-docs/sign-docs.css";
import "@almash/kit/supplier-quotes/supplier-quotes.css";
import type { QuoteBoard, QuoteStart, QuoteWords } from "@almash/kit/supplier-quotes";
import { SupplierQuotes } from "@almash/kit/supplier-quotes/SupplierQuotes";
import { PageHead } from "@/features/staff/kit";
import { Live } from "@/features/staff/Live";
import { needStaff, read } from "@/features/staff/need";

export const metadata = { title: "Supplier prices" };
const WORDS: QuoteWords = { api: "/api/staff/supplier-quotes", kinds: [["blanks", "Blanks"], ["printer", "Print shop"], ["other", "Other"]], buys: "both", currencies: ["CAD", "USD"] };

// Prices of suppliers side by side (REQ-112): blanks and print work. A job opens it with ?job= and what the job needs.
export default async function SupplierPrices({ searchParams }: { searchParams: Promise<{ job?: string }> }) {
  const staff = await needStaff(), job = String((await searchParams).job ?? "");
  const board = await read<QuoteBoard>(staff, "staff_read", "sourcing");
  if (!board) notFound();
  const j = /^[0-9a-f-]{36}$/.test(job) ? await read<{ id: string; number: string; item: string; quantity: number }>(staff, "staff_read", "fulfilment_job", { id: job }) : null;
  // a job that is compared already is in the list below: the form opens for a job we have no prices for yet
  const known = j && board.items.some((i) => !i.closed && i.about?.href === `/staff/fulfilment/${j.id}`);
  const start: QuoteStart | undefined = j && !known ? { about_kind: "job", about_ref: j.id, title: `Job ${j.number}`, spec: j.item, quantity: j.quantity } : undefined;
  return (
    <>
      <Live topics={["supplier_prices"]} />
      <PageHead title="Supplier prices" purpose="Add each supplier's price for the same thing and see them side by side." />
      <SupplierQuotes board={board} words={WORDS} start={start} />
    </>
  );
}
