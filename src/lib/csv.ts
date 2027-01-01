import { typedMoney } from '@/lib/typed-money';
// A small CSV reader for the customer import: quoted fields, doubled quotes, commas or semicolons, CRLF. The first row
// is the header; the columns are found by name (email, name or first and last name, phone, notes), in any order.
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, "");
  const delim = (src.split(/\r?\n/, 1)[0] ?? "").split(";").length > (src.split(/\r?\n/, 1)[0] ?? "").split(",").length ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]!;
    if (quoted) {
      if (ch === '"') { if (src[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += ch;
    } else if (ch === '"' && cell === "") quoted = true;
    else if (ch === delim) { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") { if (ch === "\r" && src[i + 1] === "\n") i++; row.push(cell); cell = ""; if (row.some((c) => c.trim() !== "")) rows.push(row); row = []; }
    else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== "")) rows.push(row);
  return rows;
}

export interface ImportRow { email: string; name: string; phone: string; notes: string }
export function customersFromCsv(text: string): { rows: ImportRow[]; problem?: string } {
  const all = parseCsv(text);
  if (all.length < 2) return { rows: [], problem: "The file needs a header row and at least one person." };
  const head = all[0]!.map((h) => h.trim().toLowerCase().replace(/[^a-z]/g, ""));
  const col = (...names: string[]) => head.findIndex((h) => names.includes(h));
  const email = col("email", "emailaddress", "customeremail"), name = col("name", "fullname", "customername"), first = col("firstname", "first"), last = col("lastname", "last"),
    phone = col("phone", "mobile", "phonenumber", "cell"), notes = col("notes", "note", "comment", "comments");
  if (email < 0) return { rows: [], problem: "The file needs a column named email." };
  const at = (r: string[], i: number) => (i >= 0 ? (r[i] ?? "").trim() : "");
  // a cell that starts with = + - or @ could run as a formula if the list is later opened in a spreadsheet
  const safe = (v: string) => v.replace(/^[=+\-@\t\r]+/, "");
  const rows = all.slice(1).map((r) => ({ email: at(r, email), name: safe(name >= 0 ? at(r, name) : [at(r, first), at(r, last)].filter(Boolean).join(" ")).slice(0, 120), phone: at(r, phone).slice(0, 40), notes: safe(at(r, notes)).slice(0, 2000) }));
  return rows.length > 2000 ? { rows: [], problem: "Import at most 2,000 people at a time. Split the file." } : { rows };
}

// A provider's catalogue file: style, colour, size, cost (dollars) or cost_cents, stock (blank: not reported), sku, lead days.
export interface SkuRow { style: string; color: string; size: string; cost_cents: string; stock: string; provider_sku: string; lead_days: string }
export function skusFromCsv(text: string): { rows: SkuRow[]; problem?: string } {
  const all = parseCsv(text);
  if (all.length < 2) return { rows: [], problem: "The file needs a header row and at least one item." };
  const head = all[0]!.map((h) => h.trim().toLowerCase().replace(/[^a-z]/g, ""));
  const col = (...names: string[]) => head.findIndex((h) => names.includes(h));
  const style = col("style", "stylenumber", "product"), color = col("color", "colour", "colorname"), size = col("size", "sizename"), cost = col("cost", "price", "unitcost", "pieceprice"),
    costCents = col("costcents"), stock = col("stock", "qty", "quantity", "inventory", "available"), sku = col("sku", "providersku", "itemnumber"), lead = col("leaddays", "lead");
  if (style < 0 || color < 0 || size < 0 || (cost < 0 && costCents < 0)) return { rows: [], problem: "The file needs columns named style, color, size and cost." };
  const at = (r: string[], i: number) => (i >= 0 ? (r[i] ?? "").trim() : "");
  const toCents = (v: string) => { const t = typedMoney(v); return /^\d+(\.\d{1,4})?$/.test(t) ? String(Math.round(Number(t) * 100)) : ""; };
  const rows = all.slice(1).map((r) => ({ style: at(r, style).slice(0, 60), color: at(r, color).slice(0, 60), size: at(r, size).slice(0, 12),
    cost_cents: costCents >= 0 ? at(r, costCents) : toCents(at(r, cost)), stock: at(r, stock).replace(/[,\s]/g, ""), provider_sku: at(r, sku).slice(0, 60), lead_days: at(r, lead) }));
  return rows.length > 20000 ? { rows: [], problem: "Import at most 20,000 rows at a time. Split the file." } : { rows };
}

/** One line of the card provider's itemized payout report, amounts in cents. */
export interface PayoutLine { balance_txn: string; payout_ref: string; paid_out_on: string; category: string; gross_cents: string; fee_cents: string; net_cents: string; intent_ref: string; charge_ref: string }
export function payoutLinesFromCsv(text: string): { rows: PayoutLine[]; problem?: string } {
  const all = parseCsv(text);
  if (all.length < 2) return { rows: [], problem: "The file needs a header row and at least one line." };
  const head = all[0]!.map((h) => h.trim().toLowerCase().replace(/[^a-z_]/g, ""));
  // the first name in the list that the file has wins (the payout date before the created date)
  const col = (...names: string[]) => { for (const n of names) { const i = head.indexOf(n); if (i >= 0) return i; } return -1; };
  const txn = col("balance_transaction_id", "id"), payout = col("automatic_payout_id", "payout_id"), on = col("automatic_payout_effective_at", "effective_at", "available_on", "created"),
    cat = col("reporting_category", "type", "category"), gross = col("gross", "amount"), fee = col("fee"), net = col("net"), pi = col("payment_intent_id"), ch = col("charge_id", "source_id");
  if (txn < 0 || on < 0 || cat < 0 || gross < 0 || net < 0) return { rows: [], problem: "This is not the itemized payout report: it needs balance_transaction_id, a payout date, reporting_category, gross and net." };
  const at = (r: string[], i: number) => (i >= 0 ? (r[i] ?? "").trim() : "");
  const cents = (v: string) => { const t = typedMoney(v); return /^-?\d+(\.\d{1,2})?$/.test(t) ? String(Math.round(Number(t) * 100)) : ""; };
  const rows = all.slice(1).filter((r) => r.some((x) => x.trim())).map((r) => ({ balance_txn: at(r, txn), payout_ref: at(r, payout), paid_out_on: at(r, on).slice(0, 10), category: at(r, cat).toLowerCase(),
    gross_cents: cents(at(r, gross)), fee_cents: cents(at(r, fee)) || "0", net_cents: cents(at(r, net)), intent_ref: at(r, pi), charge_ref: at(r, ch) }));
  return rows.length > 20000 ? { rows: [], problem: "Import at most 20,000 lines at a time. Split the file." } : { rows };
}
