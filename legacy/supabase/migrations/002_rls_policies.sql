-- ============================================================
-- ZILLIONS PLATFORM — Row Level Security Policies
-- ============================================================

-- Enable RLS on all tables
alter table tenants enable row level security;
alter table tenant_pricing enable row level security;
alter table products enable row level security;
alter table product_print_areas enable row level security;
alter table customer_profiles enable row level security;
alter table orders enable row level security;
alter table order_items enable row level security;
alter table design_uploads enable row level security;
alter table quotes enable row level security;
alter table decorator_applications enable row level security;
alter table order_routing enable row level security;
alter table chat_sessions enable row level security;

-- ─── TENANTS ───────────────────────────────────────────────

-- Anyone can read active tenants (needed for middleware subdomain lookup)
create policy "Public can read active tenants"
  on tenants for select
  using (is_active = true);

-- Tenant owners can update their own tenant
create policy "Tenant owners can update own tenant"
  on tenants for update
  using (auth.uid() = owner_user_id);

-- Service role can do everything (bypasses RLS)

-- ─── TENANT PRICING ────────────────────────────────────────

-- Pricing is readable by anyone (needed for the pricing engine on storefronts)
create policy "Public can read tenant pricing"
  on tenant_pricing for select
  using (true);

-- Only the tenant owner can update their pricing
create policy "Tenant owners can manage their pricing"
  on tenant_pricing for all
  using (
    exists (
      select 1 from tenants
      where tenants.id = tenant_pricing.tenant_id
        and tenants.owner_user_id = auth.uid()
    )
  );

-- ─── PRODUCTS ──────────────────────────────────────────────

-- Active products are publicly readable
create policy "Public can read active products"
  on products for select
  using (is_active = true);

-- ─── PRODUCT PRINT AREAS ───────────────────────────────────

-- Print areas are publicly readable
create policy "Public can read print areas"
  on product_print_areas for select
  using (true);

-- ─── CUSTOMER PROFILES ─────────────────────────────────────

-- Customers can read/update their own profile
create policy "Customers can manage own profile"
  on customer_profiles for all
  using (auth.uid() = user_id);

-- Tenant owners can read profiles for their tenant
create policy "Tenant owners can read their customer profiles"
  on customer_profiles for select
  using (
    exists (
      select 1 from tenants
      where tenants.id = customer_profiles.tenant_id
        and tenants.owner_user_id = auth.uid()
    )
  );

-- ─── ORDERS ────────────────────────────────────────────────

-- Customers can see their own orders
create policy "Customers can read own orders"
  on orders for select
  using (
    customer_id in (
      select id from customer_profiles where user_id = auth.uid()
    )
  );

-- Tenant owners can read all orders on their storefront
create policy "Tenant owners can read their orders"
  on orders for select
  using (
    exists (
      select 1 from tenants
      where tenants.id = orders.tenant_id
        and tenants.owner_user_id = auth.uid()
    )
  );

-- Tenant owners can update order status
create policy "Tenant owners can update their order status"
  on orders for update
  using (
    exists (
      select 1 from tenants
      where tenants.id = orders.tenant_id
        and tenants.owner_user_id = auth.uid()
    )
  );

-- ─── ORDER ITEMS ───────────────────────────────────────────

-- Order items visible to order owner
create policy "Order items readable by order owner"
  on order_items for select
  using (
    exists (
      select 1 from orders
      where orders.id = order_items.order_id
        and (
          orders.customer_id in (
            select id from customer_profiles where user_id = auth.uid()
          )
          or exists (
            select 1 from tenants
            where tenants.id = orders.tenant_id
              and tenants.owner_user_id = auth.uid()
          )
        )
    )
  );

-- ─── DESIGN UPLOADS ────────────────────────────────────────

-- Design uploads are private — only accessible via signed URLs (service role)
-- No public RLS policy — all access goes through server-side code

-- ─── QUOTES ────────────────────────────────────────────────

-- Anyone can insert a quote (public form submission)
create policy "Anyone can submit a quote"
  on quotes for insert
  with check (true);

-- Tenant owners can read and update their quotes
create policy "Tenant owners can manage their quotes"
  on quotes for all
  using (
    exists (
      select 1 from tenants
      where tenants.id = quotes.tenant_id
        and tenants.owner_user_id = auth.uid()
    )
  );

-- ─── DECORATOR APPLICATIONS ────────────────────────────────

-- Anyone can submit an application
create policy "Anyone can submit a decorator application"
  on decorator_applications for insert
  with check (true);

-- ─── ORDER ROUTING ─────────────────────────────────────────

-- Receiving decorators can see routing requests sent to them
create policy "Tenant owners can see routing for their tenants"
  on order_routing for select
  using (
    exists (
      select 1 from tenants
      where (tenants.id = order_routing.from_tenant_id or tenants.id = order_routing.to_tenant_id)
        and tenants.owner_user_id = auth.uid()
    )
  );

-- ─── CHAT SESSIONS ─────────────────────────────────────────

-- Chat sessions are server-managed only (no public direct access)
-- Access only via service role in API routes
