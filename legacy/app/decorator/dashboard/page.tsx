import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/server";
import { DecoratorDashboardClient } from "./DecoratorDashboardClient";

export default async function DecoratorDashboardPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    redirect("/decorator/login");
  }

  const serviceClient = await createServiceClient();

  const { data: tenant } = await serviceClient
    .from("tenants")
    .select("*")
    .eq("owner_user_id", user.id)
    .maybeSingle();

  if (!tenant) {
    redirect("/decorator/signup");
  }

  // Fetch orders
  const { data: orders } = await serviceClient
    .from("orders")
    .select("*, order_items(*)")
    .eq("tenant_id", tenant.id)
    .order("created_at", { ascending: false })
    .limit(50);

  // Fetch quotes
  const { data: quotes } = await serviceClient
    .from("quotes")
    .select("*")
    .eq("tenant_id", tenant.id)
    .order("created_at", { ascending: false })
    .limit(20);

  return (
    <DecoratorDashboardClient
      tenant={tenant}
      orders={orders ?? []}
      quotes={quotes ?? []}
    />
  );
}
