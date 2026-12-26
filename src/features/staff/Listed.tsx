import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { listData, type ListData, type ListOptions } from "@almash/kit/list";
import { ListRows, ListTools } from "@almash/kit/list/tools";

type El = ReactElement<{ children?: ReactNode; "data-l"?: string }>;

/** The part of the page with <ListRows/> in place of the rows, and the rows. Null: no table or list in it. */
function open(node: ReactNode): { drawn: ReactNode; rows: ReactNode[] } | null {
  if (!isValidElement(node)) return null;
  const el = node as El, kids = [el.props.children].flat() as ReactNode[];
  if (el.type === "tbody" || el.type === "ul" || el.type === "ol") return { drawn: cloneElement(el, {}, <ListRows />), rows: Children.toArray(kids) };
  for (const [i, k] of kids.entries()) { const got = open(k); if (got) return { drawn: cloneElement(el, {}, ...kids.with(i, got.drawn)), rows: got.rows }; }
  return null;
}

/** Find, filter and sort (kit list, REQ-112) around a table or a list as the page draws it: the first <tbody>, <ul> or <ol>
 *  inside keeps its look and gets its rows from the tools. The columns are the data-l of the cells. `by` says the columns
 *  row by row where the cells do not: a list, or a cell that holds a status and more. */
export function Listed({ children, by, ...list }: ListOptions & { children: ReactNode; by?: Array<Record<string, string>> }) {
  const { drawn, rows } = open(children) ?? { drawn: children, rows: [] };
  const first = rows[0], heads = isValidElement(first) ? Children.toArray((first as El).props.children).map((c) => (isValidElement(c) ? (c as El).props["data-l"] ?? "" : "")) : [];
  let data: ListData = listData(rows, heads.some(Boolean) ? heads : [], list);
  if (data.tools && by?.length) {
    const said = listData(by.map((r, i) => <tr key={i}>{Object.values(r).map((v, j) => <td key={j}>{v}</td>)}</tr>), Object.keys(by[0]!), list);
    data = { ...data, filters: said.filters, sorts: said.sorts, def: said.def, items: data.items.map((x, i) => ({ ...x, t: `${x.t} ${said.items[i]!.t}`, n: said.items[i]!.n, d: said.items[i]!.d, f: said.items[i]!.f })) };
  }
  return <ListTools data={data}>{drawn}</ListTools>;
}
