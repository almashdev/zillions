-- ============================================================
-- ZILLIONS — Invoices & Imported Customers
-- Run in Supabase SQL Editor
-- ============================================================

-- ─── INVOICES ──────────────────────────────────────────────
-- Used by both admin (Zillions) and decorators to track
-- offline/manual invoices (cash, cheque, e-transfer, etc.)
-- No platform fee is charged on these.

create table if not exists invoices (
  id              uuid primary key default uuid_generate_v4(),
  tenant_id       uuid not null references tenants(id) on delete cascade,
  created_by      uuid references auth.users(id) on delete set null,
  client_name     text not null,
  client_email    text not null,
  line_items      jsonb not null default '[]',
  notes           text,
  total_cad       numeric(10,2) not null default 0,
  status          text not null default 'unpaid' check (status in ('unpaid', 'paid')),
  payment_method  text,
  paid_at         timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index if not exists invoices_tenant_id_idx on invoices(tenant_id);
create index if not exists invoices_status_idx on invoices(status);

-- RLS
alter table invoices enable row level security;

-- Zillions admin can see all invoices
create policy "Admin full access to invoices"
  on invoices for all
  using (
    exists (
      select 1 from tenants t
      where t.id = invoices.tenant_id and t.slug = 'zillions'
        and auth.uid() = t.owner_user_id
    )
  );

-- Decorators can only see their own tenant's invoices
create policy "Decorators access own invoices"
  on invoices for all
  using (
    exists (
      select 1 from tenants t
      where t.id = invoices.tenant_id
        and auth.uid() = t.owner_user_id
    )
  );

-- ─── IMPORTED CUSTOMERS ────────────────────────────────────
-- Manual or CSV-imported customer list per tenant.
-- Separate from auth.users — these are offline/pre-existing clients.

create table if not exists imported_customers (
  id          uuid primary key default uuid_generate_v4(),
  tenant_id   uuid not null references tenants(id) on delete cascade,
  imported_by uuid references auth.users(id) on delete set null,
  email       text not null,
  name        text not null default '',
  phone       text,
  notes       text,
  created_at  timestamptz not null default now(),
  unique (email, tenant_id)
);

create index if not exists imported_customers_tenant_id_idx on imported_customers(tenant_id);

-- RLS
alter table imported_customers enable row level security;

create policy "Admin full access to imported_customers"
  on imported_customers for all
  using (
    exists (
      select 1 from tenants t
      where t.id = imported_customers.tenant_id and t.slug = 'zillions'
        and auth.uid() = t.owner_user_id
    )
  );

create policy "Decorators access own imported_customers"
  on imported_customers for all
  using (
    exists (
      select 1 from tenants t
      where t.id = imported_customers.tenant_id
        and auth.uid() = t.owner_user_id
    )
  );
