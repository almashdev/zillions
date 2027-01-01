// Domain types shared by the public site, the portals and the server. Rows come from functions in schema app as JSON
// (see db/migrations); money is integer cents on orders and CAD dollars inside the pricing engine.

export type TenantPlan = "free" | "paid";
export type OrderStatus = "new" | "paid" | "in_production" | "shipped" | "delivered" | "cancelled" | "refunded";
export type PrintMethod = "screen_print" | "embroidery" | "dtf" | "dtg";
export type SpeedTier = "economy" | "standard" | "rush";
export type PrintLocation = "front" | "back" | "left_chest" | "right_chest" | "left_sleeve" | "right_sleeve" | "hood" | "under_brim";
export type ProductType = "t-shirt" | "hoodie" | "crewneck" | "hat-snapback" | "hat-fitted" | "hat-dad" | "tote-bag" | "long-sleeve" | "polo" | "jacket" | "promo";

export type BrandColors = { primary: string; secondary: string; accent?: string };

export type ProductVariant = { color: string; color_hex: string; sizes: string[]; images: string[] };

export type Product = {
  id: string;
  slug: string;
  sanmar_style: string | null;
  name: string;
  description: string;
  product_type: ProductType;
  brand: string;
  available_methods: PrintMethod[];
  variants: ProductVariant[];
  base_price: number;
  is_active: boolean;
  /** the one of each kind where we choose the brand (buy by category) */
  our_pick?: boolean;
  updated_at: string;
};

export type ProductPrintArea = {
  id: string;
  product_type: ProductType;
  location: PrintLocation;
  label: string;
  max_width_inches: number;
  max_height_inches: number;
  canvas_x_pct: number;
  canvas_y_pct: number;
  canvas_width_pct: number;
  canvas_height_pct: number;
  available_methods: PrintMethod[];
};

export type ShippingAddress = { line1: string; line2?: string | null; city: string; province: string; postal_code: string; country: string };

export type OrderItem = {
  id: string;
  product_id: string | null;
  product_name: string;
  color: string;
  sizes: Record<string, number>;
  quantity: number;
  print_method: PrintMethod;
  locations: PrintLocation[];
  specs: Record<string, unknown>;
  unit_cents: number;
  setup_cents: number;
  line_total_cents: number;
  has_design: boolean;
  has_render: boolean;
};

export type Order = {
  id: string;
  number: string;
  token: string | null;
  status: OrderStatus;
  speed_tier: SpeedTier;
  customer_id: string;
  customer_name: string;
  customer_email: string | null;
  shipping_address: ShippingAddress;
  province: string;
  subtotal_cents: number;
  setup_cents: number;
  discount_cents: number;
  /** the discount is that of a rewards member (0178) */
  member_discount?: boolean;
  shipping_cents: number;
  tax_cents: number;
  total_cents: number;
  paid_cents: number;
  refunded_cents: number;
  /** what the customer can pay now, what waits to go back because the price went down, and the changes of price (before tax) */
  owed_cents: number;
  /** a payment was taken back: held while the order waits for the rest before it goes on (0216) */
  held?: boolean;
  payment_back?: boolean;
  credit_cents: number;
  charges: Array<{ id: string; what: string; amount_cents: number; at: string }>;
  currency: "CAD";
  promo_code: string | null;
  expected_from: string | null;
  expected_to: string | null;
  notes: string | null;
  tracking: string | null;
  assignee_staff_id: string | null;
  created_at: string;
  paid_at: string | null;
  updated_at: string;
  items: OrderItem[];
};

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
  /** True on Zillions itself, false on a print shop's store (the name says nothing about the brand: it reaches the page). */
  is_platform: boolean;
  /** A print shop store's markup over the Zillions price (the floor), in percent; 0 on Zillions. */
  markup_pct: number;
  tagline: string | null;
  /** The store's own address for links (its verified domain, or its subdomain); the root origin on Zillions. */
  origin: string;
};
