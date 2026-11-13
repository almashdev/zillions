/**
 * TypeScript types for the Supabase database schema.
 * Keep in sync with supabase/migrations/*.sql
 */

export type TenantPlan = "free" | "paid";
export type OrderStatus =
  | "pending"
  | "confirmed"
  | "in_production"
  | "shipped"
  | "delivered"
  | "cancelled"
  | "refunded";
export type PrintMethod = "screen_print" | "embroidery" | "dtf" | "dtg";
export type SpeedTier = "economy" | "standard" | "rush";
export type PrintLocation =
  | "front"
  | "back"
  | "left_chest"
  | "right_chest"
  | "left_sleeve"
  | "right_sleeve"
  | "hood"
  | "under_brim";
export type ProductType =
  | "t-shirt"
  | "hoodie"
  | "crewneck"
  | "hat-snapback"
  | "hat-fitted"
  | "hat-dad"
  | "tote-bag"
  | "long-sleeve"
  | "polo"
  | "jacket"
  | "promo";
export type DecoratorApplicationStatus = "pending" | "approved" | "rejected";
export type OrderRoutingStatus = "pending" | "accepted" | "rejected";

export interface Database {
  public: {
    Tables: {
      tenants: {
        Row: Tenant;
        Insert: TenantInsert;
        Update: Partial<TenantInsert>;
        Relationships: [];
      };
      tenant_pricing: {
        Row: TenantPricing;
        Insert: TenantPricingInsert;
        Update: Partial<TenantPricingInsert>;
        Relationships: [];
      };
      products: {
        Row: Product;
        Insert: ProductInsert;
        Update: Partial<ProductInsert>;
        Relationships: [];
      };
      product_print_areas: {
        Row: ProductPrintArea;
        Insert: ProductPrintAreaInsert;
        Update: Partial<ProductPrintAreaInsert>;
        Relationships: [];
      };
      customer_profiles: {
        Row: CustomerProfile;
        Insert: CustomerProfileInsert;
        Update: Partial<CustomerProfileInsert>;
        Relationships: [];
      };
      orders: {
        Row: Order;
        Insert: OrderInsert;
        Update: Partial<OrderInsert>;
        Relationships: [];
      };
      order_items: {
        Row: OrderItem;
        Insert: OrderItemInsert;
        Update: Partial<OrderItemInsert>;
        Relationships: [];
      };
      design_uploads: {
        Row: DesignUpload;
        Insert: DesignUploadInsert;
        Update: Partial<DesignUploadInsert>;
        Relationships: [];
      };
      quotes: {
        Row: Quote;
        Insert: QuoteInsert;
        Update: Partial<QuoteInsert>;
        Relationships: [];
      };
      decorator_applications: {
        Row: DecoratorApplication;
        Insert: DecoratorApplicationInsert;
        Update: Partial<DecoratorApplicationInsert>;
        Relationships: [];
      };
      order_routing: {
        Row: OrderRouting;
        Insert: OrderRoutingInsert;
        Update: Partial<OrderRoutingInsert>;
        Relationships: [];
      };
      chat_sessions: {
        Row: ChatSession;
        Insert: ChatSessionInsert;
        Update: Partial<ChatSessionInsert>;
        Relationships: [];
      };
      invoices: {
        Row: Invoice;
        Insert: InvoiceInsert;
        Update: Partial<InvoiceInsert>;
        Relationships: [];
      };
      imported_customers: {
        Row: ImportedCustomer;
        Insert: ImportedCustomerInsert;
        Update: Partial<ImportedCustomerInsert>;
        Relationships: [];
      };
    };
    Views: { [K in never]: never };
    Functions: { [K in never]: never };
    Enums: { [K in never]: never };
    CompositeTypes: { [K in never]: never };
  };
}

// ─── Tenant ────────────────────────────────────────────────────────────────

export type BrandColors = {
  primary: string;
  secondary: string;
  accent?: string;
}

export type Tenant = {
  id: string;
  slug: string;
  custom_domain: string | null;
  name: string;
  logo_url: string | null;
  brand_colors: BrandColors;
  plan: TenantPlan;
  stripe_account_id: string | null;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  platform_fee_pct: number; // e.g. 5 = 5%
  is_zillions: boolean;
  is_active: boolean;
  owner_user_id: string;
  contact_email: string;
  contact_phone: string | null;
  created_at: string;
  updated_at: string;
}

export type TenantInsert = Omit<Tenant, "id" | "created_at" | "updated_at">;

// ─── Tenant Pricing ────────────────────────────────────────────────────────

export type TenantPricing = {
  id: string;
  tenant_id: string;
  method: PrintMethod;
  qty_tier_min: number;
  qty_tier_max: number | null; // null = unlimited
  color_count: number | null; // screen_print only
  stitch_count: number | null; // embroidery only
  price_per_piece: number; // CAD dollars
  setup_fee: number; // CAD dollars
  created_at: string;
  updated_at: string;
}

export type TenantPricingInsert = Omit<
  TenantPricing,
  "id" | "created_at" | "updated_at"
>;

// ─── Product ───────────────────────────────────────────────────────────────

export type ProductVariant = {
  color: string;
  color_hex: string;
  sizes: string[];
  images: string[];
}

export type Product = {
  id: string;
  sanmar_style: string | null;
  name: string;
  description: string;
  product_type: ProductType;
  brand: string;
  available_methods: PrintMethod[];
  variants: ProductVariant[];
  base_price: number; // CAD dollars, placeholder until SanMar pricing connected
  is_active: boolean;
  synced_at: string | null;
  created_at: string;
  updated_at: string;
}

export type ProductInsert = Omit<Product, "id" | "created_at" | "updated_at">;

// ─── Product Print Area ────────────────────────────────────────────────────

export type ProductPrintArea = {
  id: string;
  product_type: ProductType;
  location: PrintLocation;
  label: string; // e.g. "Left Chest"
  max_width_inches: number;
  max_height_inches: number;
  canvas_x_pct: number; // 0–100, position on canvas as % of canvas width
  canvas_y_pct: number;
  canvas_width_pct: number;
  canvas_height_pct: number;
  available_methods: PrintMethod[];
  created_at: string;
}

export type ProductPrintAreaInsert = Omit<ProductPrintArea, "id" | "created_at">;

// ─── Customer Profile ──────────────────────────────────────────────────────

export type CustomerProfile = {
  id: string;
  user_id: string;
  tenant_id: string;
  name: string;
  email: string;
  phone: string | null;
  created_at: string;
  updated_at: string;
}

export type CustomerProfileInsert = Omit<
  CustomerProfile,
  "id" | "created_at" | "updated_at"
>;

// ─── Order ─────────────────────────────────────────────────────────────────

export type Order = {
  id: string;
  tenant_id: string;
  customer_id: string | null; // null for guest checkout
  customer_email: string;
  customer_name: string;
  customer_phone: string | null;
  shipping_address: ShippingAddress;
  stripe_payment_intent_id: string | null;
  status: OrderStatus;
  subtotal_cad: number;
  setup_fees_cad: number;
  shipping_cad: number;
  total_cad: number;
  speed_tier: SpeedTier;
  expected_delivery_date: string; // ISO date
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export type ShippingAddress = {
  line1: string;
  line2?: string;
  city: string;
  province: string;
  postal_code: string;
  country: string;
}

export type OrderInsert = Omit<Order, "id" | "created_at" | "updated_at">;

// ─── Order Item ────────────────────────────────────────────────────────────

export type OrderItemSpecs = {
  color_count?: number;
  stitch_count?: number;
  print_size: "small" | "medium" | "large" | "custom";
  custom_width_inches?: number;
  custom_height_inches?: number;
  canvas_state?: string; // Fabric.js JSON string
}

export type OrderItem = {
  id: string;
  order_id: string;
  product_id: string;
  sanmar_style: string | null;
  product_name: string;
  color: string;
  size: string;
  quantity: number;
  print_method: PrintMethod;
  locations: PrintLocation[];
  specs: OrderItemSpecs;
  garment_unit_price: number; // CAD
  decoration_price_per_piece: number; // CAD, per location total
  setup_fees: number; // CAD total
  unit_price: number; // garment + decoration, no setup
  line_total: number; // (unit_price * qty) + setup_fees
  design_file_url: string | null;
  canvas_render_url: string | null;
  created_at: string;
}

export type OrderItemInsert = Omit<OrderItem, "id" | "created_at">;

// ─── Design Upload ─────────────────────────────────────────────────────────

export type DesignUpload = {
  id: string;
  tenant_id: string;
  customer_session_id: string;
  file_url: string;
  file_type: string;
  original_filename: string;
  file_size_bytes: number;
  created_at: string;
}

export type DesignUploadInsert = Omit<DesignUpload, "id" | "created_at">;

// ─── Quote ─────────────────────────────────────────────────────────────────

export type Quote = {
  id: string;
  tenant_id: string;
  name: string;
  email: string;
  phone: string | null;
  product_type: string;
  quantity: number;
  method: PrintMethod;
  locations: PrintLocation[];
  color_count: number | null;
  stitch_count: number | null;
  print_size: string;
  speed_tier: SpeedTier;
  notes: string | null;
  file_url: string | null;
  estimated_low: number | null; // CAD
  estimated_high: number | null; // CAD
  status: "new" | "viewed" | "responded" | "converted";
  created_at: string;
  updated_at: string;
}

export type QuoteInsert = Omit<Quote, "id" | "created_at" | "updated_at">;

// ─── Decorator Application ─────────────────────────────────────────────────

export type DecoratorApplication = {
  id: string;
  business_name: string;
  email: string;
  phone: string | null;
  decoration_types: PrintMethod[];
  equipment: string;
  location: string;
  monthly_capacity: number | null;
  status: DecoratorApplicationStatus;
  created_at: string;
  updated_at: string;
}

export type DecoratorApplicationInsert = Omit<
  DecoratorApplication,
  "id" | "created_at" | "updated_at"
>;

// ─── Order Routing ─────────────────────────────────────────────────────────

export type OrderRouting = {
  id: string;
  order_id: string;
  from_tenant_id: string;
  to_tenant_id: string;
  status: OrderRoutingStatus;
  note: string | null;
  created_at: string;
  updated_at: string;
}

export type OrderRoutingInsert = Omit<
  OrderRouting,
  "id" | "created_at" | "updated_at"
>;

// ─── Chat Session ──────────────────────────────────────────────────────────

export type ChatMessage = {
  role: "user" | "assistant";
  content: string;
  timestamp: string;
}

export type ChatSession = {
  id: string;
  tenant_id: string;
  session_token: string;
  messages: ChatMessage[];
  created_at: string;
  updated_at: string;
}

export type ChatSessionInsert = Omit<
  ChatSession,
  "id" | "created_at" | "updated_at"
>;

// ─── Invoice ────────────────────────────────────────────────────────────────

export type InvoiceLineItem = {
  description: string;
  amount: number;
};

export type Invoice = {
  id: string;
  tenant_id: string;
  created_by: string | null;
  client_name: string;
  client_email: string;
  line_items: InvoiceLineItem[];
  notes: string | null;
  total_cad: number;
  status: "unpaid" | "paid";
  payment_method: string | null;
  paid_at: string | null;
  created_at: string;
  updated_at: string;
};

export type InvoiceInsert = Omit<Invoice, "id" | "created_at" | "updated_at" | "paid_at"> & { paid_at?: string | null };

// ─── Imported Customer ───────────────────────────────────────────────────────

export type ImportedCustomer = {
  id: string;
  tenant_id: string;
  imported_by: string | null;
  email: string;
  name: string | null;
  phone: string | null;
  notes: string | null;
  created_at: string;
};

export type ImportedCustomerInsert = Omit<ImportedCustomer, "id" | "created_at">;

// ─── Tenant Context (used throughout the app) ──────────────────────────────

export type TenantContext = {
  id: string;
  slug: string;
  name: string;
  plan: TenantPlan;
  logo_url: string | null;
  brand_colors: BrandColors;
  contact_email: string;
  contact_phone: string | null;
  platform_fee_pct: number;
  stripe_account_id: string | null;
  is_active: boolean;
  is_zillions: boolean; // true if this is the root Zillions tenant
}
