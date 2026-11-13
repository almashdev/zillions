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
