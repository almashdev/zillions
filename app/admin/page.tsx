import { cookies } from "next/headers";
import { createServiceClient } from "@/lib/supabase/server";
import { formatCADFromDollars } from "@/lib/utils";
import { format } from "date-fns";
import Link from "next/link";
import Image from "next/image";
import AdminLoginForm from "./LoginForm";
import { AdminOrdersSection } from "./AdminOrdersSection";
import { AddDecoratorButton } from "./AddDecoratorModal";

export default async function AdminPage() {
  const cookieStore = await cookies();
  if (cookieStore.get("admin_auth")?.value !== "1") {
    return <AdminLoginForm />;
  }

  const serviceClient = await createServiceClient();

  const [{ data: tenants }, { data: orders }, { data: applications }] = await Promise.all([
    serviceClient.from("tenants").select("*").order("created_at", { ascending: false }),
    serviceClient
      .from("orders")
      .select("*, order_items(id, product_name, print_method, quantity, line_total, canvas_render_url, design_file_url)")
      .order("created_at", { ascending: false })
      .limit(200),
    serviceClient.from("decorator_applications").select("*").eq("status", "pending").order("created_at", { ascending: false }),
  ]);

  const allTenants = tenants ?? [];
  const allOrders = orders ?? [];

  const zillionsTenant = allTenants.find((t) => t.is_zillions);
  const zillionsTenantId = zillionsTenant?.id ?? "";

  const totalRevenue = allOrders.reduce((sum, o) => sum + Number(o.total_cad), 0);
  const pendingOrders = allOrders.filter((o) => o.status === "pending").length;

  return (
    <div className="min-h-screen bg-brand-grey">
      <div className="bg-brand-black text-white px-6 py-4 flex items-center gap-4">
        <Link href="/" className="flex-shrink-0">
          <Image
            src="/zillions logo white.png"
            alt="Zillions"
            width={140}
            height={38}
            className="h-9 w-auto"
          />
        </Link>
        <span className="font-subheading text-sm text-white/40 uppercase tracking-widest">Admin</span>
        <div className="ml-auto">
          <form action="/api/admin/logout" method="POST">
            <button type="submit" className="font-subheading text-xs text-white/30 uppercase tracking-widest hover:text-white transition-colors">
              Sign Out
            </button>
          </form>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 flex flex-col gap-10">

        {/* Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            { label: "Total Storefronts", value: (allTenants.filter((t) => !t.is_zillions).length).toString() },
            { label: "Total Orders", value: allOrders.length.toString() },
            { label: "Pending Orders", value: pendingOrders.toString() },
            { label: "Total Revenue", value: formatCADFromDollars(totalRevenue) },
          ].map((s) => (
            <div key={s.label} className="bg-white border border-brand-grey-dark p-5">
              <p className="font-body text-xs text-brand-black/40 uppercase tracking-wide">{s.label}</p>
              <p className="font-display text-3xl tracking-widest mt-1">{s.value}</p>
            </div>
          ))}
        </div>

        {/* Pending decorator applications */}
        {applications && applications.length > 0 && (
          <section>
            <h2 className="font-display text-3xl tracking-widests mb-4">Pending Applications</h2>
            <div className="bg-white border border-brand-grey-dark overflow-hidden">
              <table className="w-full">
                <thead className="bg-brand-grey border-b border-brand-grey-dark">
                  <tr>
                    {["Business", "Email", "Location", "Types", "Date", ""].map((h) => (
                      <th key={h} className="px-4 py-3 text-left font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/40">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-brand-grey-dark">
                  {applications.map((app) => (
                    <tr key={app.id}>
                      <td className="px-4 py-3 font-body text-sm font-semibold">{app.business_name}</td>
                      <td className="px-4 py-3 font-body text-sm text-brand-black/60">{app.email}</td>
                      <td className="px-4 py-3 font-body text-sm text-brand-black/60">{app.location}</td>
                      <td className="px-4 py-3 font-body text-xs text-brand-black/40">{app.decoration_types.join(", ")}</td>
                      <td className="px-4 py-3 font-body text-xs text-brand-black/40">{format(new Date(app.created_at), "MMM d")}</td>
                      <td className="px-4 py-3 flex gap-2">
                        <ApproveButton id={app.id} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Orders */}
        <AdminOrdersSection
          orders={allOrders as unknown as Parameters<typeof AdminOrdersSection>[0]["orders"]}
          tenants={allTenants}
          zillionsTenantId={zillionsTenantId}
        />

        {/* All Storefronts */}
        <section>
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-3xl tracking-widest">All Storefronts</h2>
            <AddDecoratorButton onAdded={() => { /* refresh handled client-side */ }} />
          </div>
          <div className="bg-white border border-brand-grey-dark overflow-hidden">
            <table className="w-full">
              <thead className="bg-brand-grey border-b border-brand-grey-dark">
                <tr>
                  {["Storefront", "Plan", "Fee", "Stripe", "Active", "Created", ""].map((h) => (
                    <th key={h} className="px-4 py-3 text-left font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/40">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-brand-grey-dark">
                {allTenants.map((tenant) => (
                  <tr key={tenant.id}>
                    <td className="px-4 py-3 font-body text-sm font-semibold">
                      {tenant.name}
                      <br />
                      <span className="text-xs text-brand-black/40">{tenant.slug}</span>
                    </td>
                    <td className="px-4 py-3 font-body text-sm capitalize">{tenant.plan}</td>
                    <td className="px-4 py-3 font-body text-sm">{tenant.platform_fee_pct}%</td>
                    <td className="px-4 py-3 font-body text-xs text-brand-black/40">
                      {tenant.stripe_account_id ? "Connected" : "-"}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`font-body text-xs font-semibold ${tenant.is_active ? "text-green-700" : "text-red-600"}`}>
                        {tenant.is_active ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-body text-xs text-brand-black/40">
                      {format(new Date(tenant.created_at), "MMM d, yyyy")}
                    </td>
                    <td className="px-4 py-3">
                      <Link
                        href={`/${tenant.slug}`}
                        target="_blank"
                        className="font-subheading text-xs text-brand-black/30 uppercase tracking-wide hover:text-brand-red transition-colors"
                      >
                        View
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Tools */}
        <section>
          <h2 className="font-display text-3xl tracking-widest mb-4">Tools</h2>
          <div className="flex gap-3 flex-wrap">
            <SyncButton />
            <Link
              href="/admin/pricing"
              className="px-4 py-2 bg-brand-black text-white font-subheading text-xs font-semibold uppercase tracking-wide hover:bg-brand-red transition-colors"
            >
              Edit Base Pricing
            </Link>
            <Link
              href="/admin/invoices"
              className="px-4 py-2 bg-brand-black text-white font-subheading text-xs font-semibold uppercase tracking-wide hover:bg-brand-red transition-colors"
            >
              Invoices
            </Link>
            <Link
              href="/admin/products"
              className="px-4 py-2 bg-brand-black text-white font-subheading text-xs font-semibold uppercase tracking-wide hover:bg-brand-red transition-colors"
            >
              Manage Products
            </Link>
            <Link
              href="/admin/customers"
              className="px-4 py-2 bg-brand-black text-white font-subheading text-xs font-semibold uppercase tracking-wide hover:bg-brand-red transition-colors"
            >
              Import Customers
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}

function ApproveButton({ id }: { id: string }) {
  return (
    <form action={`/api/admin/applications/${id}/approve`} method="POST">
      <button type="submit" className="px-3 py-1.5 bg-green-600 text-white font-subheading text-xs font-semibold uppercase tracking-wide hover:bg-green-700 transition-colors">
        Approve
      </button>
    </form>
  );
}

function SyncButton() {
  return (
    <a
      href="/api/cron/sync-sanmar"
      className="px-4 py-2 bg-brand-black text-white font-subheading text-xs font-semibold uppercase tracking-wide hover:bg-brand-red transition-colors"
    >
      Trigger SanMar Sync
    </a>
  );
}
