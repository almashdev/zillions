// One customer as app.customer_page answers it (0094), shared by the site and the app.
export interface CustomerPage { id: string; name: string | null; email: string; phone: string | null; notes: string | null; person_only: boolean; mail_back: boolean; created_at: string;
  orders: Array<{ id: string; number: string; status: string; total_cents: number; paid_cents: number; refunded_cents: number; created_at: string; items: string | null }>;
  quotes: Array<{ id: string; number: string; status: string; total_cents: number; created_at: string }>;
  leads: Array<{ id: string; kind: string; status: string; message: string | null; created_at: string }>;
  claims: Array<{ id: string; number: string; status: string; kind: string; created_at: string }>;
  reviews: Array<{ rating: number; comment: string | null; created_at: string }> }
export const MAIL_BACK = 'Our emails to this address do not arrive. Call or text, and ask for another address.';
export const customerTotals = (c: Pick<CustomerPage, 'orders' | 'claims'>) => ({ paidOrders: c.orders.filter((o) => o.paid_cents > 0).length, paidCents: c.orders.reduce((n, o) => n + o.paid_cents - o.refunded_cents, 0),
  openClaims: c.claims.filter((k) => !['resolved', 'declined'].includes(k.status)).length });
