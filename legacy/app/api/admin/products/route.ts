import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServiceClient } from "@/lib/supabase/server";

async function checkAdmin() {
  const cookieStore = await cookies();
  return cookieStore.get("admin_auth")?.value === "1";
}

// GET /api/admin/products - list all products
export async function GET() {
  if (!await checkAdmin()) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const serviceClient = await createServiceClient();
  const { data, error } = await serviceClient
    .from("products")
    .select("id, name, brand, product_type, is_active, created_at")
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ products: data ?? [] });
}

// POST /api/admin/products - create a product
export async function POST(req: NextRequest) {
  if (!await checkAdmin()) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const { name, brand, product_type, available_methods, variants, description } = body;

  if (!name || !product_type) {
    return NextResponse.json({ error: "name and product_type are required" }, { status: 400 });
  }

  const serviceClient = await createServiceClient();
  const { data, error } = await serviceClient
    .from("products")
    .insert({
      name,
      brand: brand ?? "",
      product_type,
      available_methods: available_methods ?? ["screen_print", "embroidery", "dtf", "dtg"],
      variants: variants ?? [],
      description: description ?? "",
      is_active: true,
      sanmar_style: null,
      base_price: 0,
      synced_at: null,
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ product: data }, { status: 201 });
}
