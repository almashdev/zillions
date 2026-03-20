-- ============================================================
-- ZILLIONS PLATFORM — Initial Database Schema
-- Run this in Supabase SQL Editor (or via supabase db push)
-- ============================================================

-- Enable required extensions
create extension if not exists "uuid-ossp";
create extension if not exists "pg_trgm"; -- for product search

-- ─── ENUMS ─────────────────────────────────────────────────

create type tenant_plan as enum ('free', 'paid');

create type order_status as enum (
  'pending', 'confirmed', 'in_production', 'shipped',
  'delivered', 'cancelled', 'refunded'
);

create type print_method as enum (
  'screen_print', 'embroidery', 'dtf', 'dtg'
);

create type speed_tier as enum ('economy', 'standard', 'rush');

create type print_location as enum (
  'front', 'back', 'left_chest', 'right_chest',
  'left_sleeve', 'right_sleeve', 'hood', 'under_brim'
);

create type product_type as enum (
  't-shirt', 'hoodie', 'crewneck',
  'hat-snapback', 'hat-fitted', 'hat-dad',
  'tote-bag', 'long-sleeve', 'polo', 'jacket', 'promo'
);

create type decorator_application_status as enum ('pending', 'approved', 'rejected');
create type order_routing_status as enum ('pending', 'accepted', 'rejected');
create type quote_status as enum ('new', 'viewed', 'responded', 'converted');

-- ─── TENANTS ───────────────────────────────────────────────

create table tenants (
  id                    uuid primary key default uuid_generate_v4(),
  slug                  text not null unique,           -- e.g. "zillions", "printshop-toronto"
  custom_domain         text unique,                    -- e.g. "theirshop.com" (paid tier)
  name                  text not null,
  logo_url              text,
  brand_colors          jsonb not null default '{"primary":"#cc0000","secondary":"#0a0a0a"}',
  plan                  tenant_plan not null default 'free',
  stripe_account_id     text,                           -- Stripe Connect account ID
  stripe_customer_id    text,                           -- Stripe customer (for subscription billing)
  stripe_subscription_id text,                          -- Stripe subscription (paid plan)
  platform_fee_pct      numeric(4,2) not null default 5.00, -- 5.00 = 5%
  is_active             boolean not null default true,
  owner_user_id         uuid references auth.users(id) on delete cascade,
  contact_email         text not null,
  contact_phone         text,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

-- Seed the root Zillions tenant
insert into tenants (
  slug, name, logo_url, brand_colors, plan,
  platform_fee_pct, is_active, contact_email, contact_phone
) values (
  'zillions',
  'Zillions',
  null,
  '{"primary":"#cc0000","secondary":"#0a0a0a"}',
  'paid',
  0.00,
  true,
  'info@zillions.ca',
  '+16475753377'
);

-- ─── TENANT PRICING ────────────────────────────────────────

create table tenant_pricing (
  id            uuid primary key default uuid_generate_v4(),
  tenant_id     uuid not null references tenants(id) on delete cascade,
  method        print_method not null,
  qty_tier_min  integer not null,
  qty_tier_max  integer,                    -- null = unlimited
  color_count   integer,                    -- screen_print only
  stitch_count  integer,                    -- embroidery only
  price_per_piece numeric(8,2) not null,    -- CAD
  setup_fee     numeric(8,2) not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (tenant_id, method, qty_tier_min, color_count, stitch_count)
);

-- ─── PRODUCTS ──────────────────────────────────────────────

create table products (
  id                uuid primary key default uuid_generate_v4(),
  sanmar_style      text unique,
  name              text not null,
  description       text not null default '',
  product_type      product_type not null,
  brand             text not null default 'SanMar',
  available_methods print_method[] not null default '{screen_print,embroidery,dtf,dtg}',
  variants          jsonb not null default '[]',   -- ProductVariant[]
  base_price        numeric(8,2) not null,          -- CAD, placeholder
  is_active         boolean not null default true,
  synced_at         timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

-- Full-text search on product name
create index products_name_trgm on products using gin (name gin_trgm_ops);
create index products_type_idx on products (product_type) where is_active = true;

-- ─── PRODUCT PRINT AREAS ───────────────────────────────────

create table product_print_areas (
  id                  uuid primary key default uuid_generate_v4(),
  product_type        product_type not null,
  location            print_location not null,
  label               text not null,              -- "Left Chest", "Front", etc.
  max_width_inches    numeric(5,2) not null,
  max_height_inches   numeric(5,2) not null,
  canvas_x_pct        numeric(5,2) not null,      -- position as % of canvas width
  canvas_y_pct        numeric(5,2) not null,
  canvas_width_pct    numeric(5,2) not null,
  canvas_height_pct   numeric(5,2) not null,
  available_methods   print_method[] not null,
  created_at          timestamptz not null default now(),
  unique (product_type, location)
);

-- ─── CUSTOMER PROFILES ─────────────────────────────────────

create table customer_profiles (
  id          uuid primary key default uuid_generate_v4(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  tenant_id   uuid not null references tenants(id) on delete cascade,
  name        text not null,
  email       text not null,
  phone       text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (user_id, tenant_id)
);

-- ─── ORDERS ────────────────────────────────────────────────

create table orders (
  id                        uuid primary key default uuid_generate_v4(),
  tenant_id                 uuid not null references tenants(id),
  customer_id               uuid references customer_profiles(id),
  customer_email            text not null,
  customer_name             text not null,
  customer_phone            text,
  shipping_address          jsonb not null,         -- ShippingAddress
  stripe_payment_intent_id  text unique,
  status                    order_status not null default 'pending',
  subtotal_cad              numeric(10,2) not null,
  setup_fees_cad            numeric(10,2) not null default 0,
  shipping_cad              numeric(10,2) not null default 0,
  total_cad                 numeric(10,2) not null,
  speed_tier                speed_tier not null default 'standard',
  expected_delivery_date    date not null,
  notes                     text,
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now()
);

create index orders_tenant_idx on orders (tenant_id, created_at desc);
create index orders_status_idx on orders (status);
create index orders_stripe_idx on orders (stripe_payment_intent_id);

-- ─── ORDER ITEMS ───────────────────────────────────────────

create table order_items (
  id                          uuid primary key default uuid_generate_v4(),
  order_id                    uuid not null references orders(id) on delete cascade,
  product_id                  uuid not null references products(id),
  sanmar_style                text,
  product_name                text not null,
  color                       text not null,
  size                        text not null,
  quantity                    integer not null check (quantity > 0),
  print_method                print_method not null,
  locations                   print_location[] not null,
  specs                       jsonb not null default '{}',   -- OrderItemSpecs
  garment_unit_price          numeric(8,2) not null,
  decoration_price_per_piece  numeric(8,2) not null,
  setup_fees                  numeric(8,2) not null default 0,
  unit_price                  numeric(8,2) not null,
  line_total                  numeric(10,2) not null,
  design_file_url             text,
  canvas_render_url           text,
  created_at                  timestamptz not null default now()
);

create index order_items_order_idx on order_items (order_id);

-- ─── DESIGN UPLOADS ────────────────────────────────────────

create table design_uploads (
  id                  uuid primary key default uuid_generate_v4(),
  tenant_id           uuid not null references tenants(id),
  customer_session_id text not null,
  file_url            text not null,
  file_type           text not null,
  original_filename   text not null,
  file_size_bytes     bigint not null,
  created_at          timestamptz not null default now()
);

create index design_uploads_session_idx on design_uploads (customer_session_id);

-- ─── QUOTES ────────────────────────────────────────────────

create table quotes (
  id              uuid primary key default uuid_generate_v4(),
  tenant_id       uuid not null references tenants(id),
  name            text not null,
  email           text not null,
  phone           text,
  product_type    text not null,
  quantity        integer not null,
  method          print_method not null,
  locations       print_location[] not null,
  color_count     integer,
  stitch_count    integer,
  print_size      text not null,
  speed_tier      speed_tier not null default 'standard',
  notes           text,
  file_url        text,
  estimated_low   numeric(10,2),
  estimated_high  numeric(10,2),
  status          quote_status not null default 'new',
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index quotes_tenant_idx on quotes (tenant_id, created_at desc);

-- ─── DECORATOR APPLICATIONS ────────────────────────────────

create table decorator_applications (
  id                  uuid primary key default uuid_generate_v4(),
  business_name       text not null,
  email               text not null,
  phone               text,
  decoration_types    print_method[] not null,
  equipment           text not null,
  location            text not null,
  monthly_capacity    integer,
  status              decorator_application_status not null default 'pending',
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

-- ─── ORDER ROUTING ─────────────────────────────────────────

create table order_routing (
  id              uuid primary key default uuid_generate_v4(),
  order_id        uuid not null references orders(id),
  from_tenant_id  uuid not null references tenants(id),
  to_tenant_id    uuid not null references tenants(id),
  status          order_routing_status not null default 'pending',
  note            text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

-- ─── CHAT SESSIONS ─────────────────────────────────────────

create table chat_sessions (
  id              uuid primary key default uuid_generate_v4(),
  tenant_id       uuid not null references tenants(id),
  session_token   text not null unique,
  messages        jsonb not null default '[]',
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index chat_sessions_token_idx on chat_sessions (session_token);

-- ─── UPDATED_AT TRIGGERS ───────────────────────────────────

create or replace function update_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

create trigger tenants_updated_at before update on tenants
  for each row execute function update_updated_at();

create trigger tenant_pricing_updated_at before update on tenant_pricing
  for each row execute function update_updated_at();

create trigger products_updated_at before update on products
  for each row execute function update_updated_at();

create trigger customer_profiles_updated_at before update on customer_profiles
  for each row execute function update_updated_at();

create trigger orders_updated_at before update on orders
  for each row execute function update_updated_at();

create trigger quotes_updated_at before update on quotes
  for each row execute function update_updated_at();

create trigger decorator_applications_updated_at before update on decorator_applications
  for each row execute function update_updated_at();

create trigger order_routing_updated_at before update on order_routing
  for each row execute function update_updated_at();

create trigger chat_sessions_updated_at before update on chat_sessions
  for each row execute function update_updated_at();
