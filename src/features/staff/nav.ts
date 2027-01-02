// The staff portal menu, by role: one list for the header, the staff search and the app's Menu tab. Each role has a short main
// menu (at most seven) in the order of its day; everything else it may open sits under More, in five groups.
type Role = "admin" | "sales" | "support" | "production" | "finance";
const ALL: Role[] = ["admin", "sales", "support", "production", "finance"];
const GROUPS = ["Customers", "Production", "Money", "Grow", "Help and you", "Admin"] as const;
type Page = readonly [href: string, label: string, group: (typeof GROUPS)[number], roles?: Role[]];
const PAGES: Page[] = [
  ["/staff", "Today", "Help and you"], ["/staff/orders", "Orders", "Customers"], ["/staff/leads", "Leads", "Customers"], ["/staff/quotes", "Quotes", "Customers"], ["/staff/customers", "Customers", "Customers"], ["/staff/documents", "Documents to sign", "Customers"],
  ["/staff/inbox", "Inbox", "Customers", ["admin", "sales", "support"]], ["/staff/follow-ups", "Follow-ups", "Customers", ["admin", "sales", "support"]], ["/staff/chat", "Live chat", "Customers", ["admin", "sales", "support"]], ["/staff/replies", "Saved replies", "Customers", ["admin", "sales", "support", "production"]], ["/staff/reviews", "Reviews", "Customers"],
  ["/staff/fulfilment", "Fulfilment", "Production"], ["/staff/claims", "Problems", "Production"], ["/staff/print-shops", "Print shops", "Production"], ["/staff/blanks", "Blanks", "Production", ["admin", "production"]], ["/staff/supplier-prices", "Supplier prices", "Production", ["admin", "production", "finance"]], ["/staff/stores", "Stores", "Production"], ["/staff/data-checks", "Data checks", "Production"],
  ["/staff/invoices", "Invoices", "Money", ["admin", "finance", "sales", "support"]], ["/staff/payouts", "Payouts", "Money", ["admin", "finance"]], ["/staff/money", "Money", "Money", ["admin", "finance"]], ["/staff/accounting", "Accounting", "Money", ["admin", "finance"]],
  ["/staff/gift-cards", "Gift cards", "Money", ["admin", "finance", "support"]], ["/staff/disputes", "Disputes", "Money", ["admin", "finance", "support"]], ["/staff/evidence", "Evidence", "Money", ["admin", "finance", "support"]], ["/staff/investors", "Investors", "Money", ["admin", "finance"]],
  ["/staff/visitors", "Visitors", "Grow"], ["/staff/prospects", "Find print shops", "Grow", ["admin", "sales"]], ["/staff/listings", "Listings", "Grow", ["admin", "sales"]], ["/staff/social", "Content", "Grow", ["admin", "sales"]], ["/staff/partners", "Partners", "Grow", ["admin", "finance", "sales"]], ["/staff/reports", "Reports", "Grow"],
  ["/staff/alerts", "Alerts", "Help and you"], ["/staff/guides", "Guides", "Help and you"], ["/staff/academy", "Academy", "Help and you"], ["/staff/work-chats", "Work chats", "Help and you"], ["/staff/meetings", "Calls and calendar", "Help and you"], ["/staff/agents", "Agents", "Help and you", ["sales", "support", "production", "finance"]], ["/staff/notifications", "Notifications", "Help and you"], ["/staff/bug-reports", "Bug reports", "Help and you"],
  ...([["/admin/settings", "Settings"], ["/admin/staff-access", "Staff access"], ["/admin/payouts", "Payouts to banks"], ["/admin/rewards", "Rewards"], ["/admin/promos", "Promos"], ["/admin/terms", "Terms"], ["/admin/agreements", "Agreements and fees"], ["/admin/company-documents", "Company documents"], ["/admin/investors", "Investor documents"], ["/admin/deck", "Investor deck"],
    ["/admin/academy", "Academy setup"], ["/admin/seo", "Search"], ["/admin/lens", "Lens"], ["/admin/reply-channels", "Reply channels"], ["/admin/ops", "Server"], ["/admin/self-healing", "Self-healing"], ["/admin/agents", "Agents"], ["/admin/audit", "Audit log"]] as const).map(([h, l]): Page => [h, l, "Admin", ["admin"]])
];
const MAIN: Record<Role, string[]> = {
  admin: ["/staff", "/staff/orders", "/staff/leads", "/staff/quotes", "/staff/fulfilment", "/staff/claims", "/staff/money"],
  sales: ["/staff", "/staff/leads", "/staff/quotes", "/staff/customers", "/staff/orders", "/staff/inbox", "/staff/listings"],
  support: ["/staff", "/staff/orders", "/staff/claims", "/staff/inbox", "/staff/leads", "/staff/customers", "/staff/reviews"],
  production: ["/staff", "/staff/orders", "/staff/fulfilment", "/staff/claims", "/staff/print-shops", "/staff/blanks"],
  finance: ["/staff", "/staff/invoices", "/staff/payouts", "/staff/money", "/staff/accounting", "/staff/disputes", "/staff/orders"]
};
export type NavItem = readonly [href: string, label: string];
const may = (role: string) => PAGES.filter((p) => (p[3] ?? ALL).includes(role as Role));

/** The header menu of a role: its main items, then the rest by group. */
export function staffMenu(role: string): { main: NavItem[]; groups: Array<{ label: string; items: NavItem[] }> } {
  const pages = may(role), order = MAIN[role as Role] ?? MAIN.support;
  const main = order.flatMap((h): NavItem[] => { const p = pages.find((x) => x[0] === h); return p ? [[p[0], p[1]]] : []; });
  return { main, groups: GROUPS.map((label) => ({ label, items: pages.filter((p) => p[2] === label && !order.includes(p[0])).map((p): NavItem => [p[0], p[1]]) })).filter((g) => g.items.length) };
}
/** Every page of a role, main items first (the search and the app). */
export function staffNav(role: string): NavItem[] {
  const m = staffMenu(role);
  return [...m.main, ...m.groups.flatMap((g) => g.items)];
}
