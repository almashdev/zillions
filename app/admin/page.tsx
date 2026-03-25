import { redirect } from "next/navigation";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { formatCADFromDollars } from "@/lib/utils";
import { format } from "date-fns";
import Link from "next/link";
import AdminLoginForm from "./LoginForm";

// Simple admin protection - check user email against the owner's email
const ADMIN_EMAIL = "info@zillions.ca";

export default async function AdminPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user || user.email !== ADMIN_EMAIL) {
    return <AdminLoginForm />;
  }

  const serviceClient = await createServiceClient();

  const [{ data: tenants }, { data: orders }, { data: applications }] = await Promise.all([
    serviceClient.from("tenants").select("*").order("created_at", { ascending: false }),
    serviceClient.from("orders").select("*").order("created_at", { ascending: false }).limit(100),
    serviceClient.from("decorator_applications").select("*").eq("status", "pending").order("created_at", { ascending: false }),
  ]);

  const totalRevenue = (orders ?? []).reduce((sum, o) => sum + Number(o.total_cad), 0);

  return (
    <div className="min-h-screen bg-brand-grey">
      <div className="bg-brand-black text-white px-6 py-4">
        <span className="font-display text-2xl tracking-widest text-brand-red">ZILLIONS</span>
        <span className="ml-3 font-subheading text-sm text-white/40 uppercase tracking-widest">Admin</span>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 flex flex-col gap-10">

        {/* Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            { label: "Total Tenants", value: (tenants?.length ?? 0).toString() },
            { label: "Total Orders", value: (orders?.length ?? 0).toString() },
            { label: "Total Revenue", value: formatCADFromDollars(totalRevenue) },
            { label: "Pending Applications", value: (applications?.length ?? 0).toString() },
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

        {/* All Tenants */}
        <section>
          <h2 className="font-display text-3xl tracking-widest mb-4">All Storefronts</h2>
          <div className="bg-white border border-brand-grey-dark overflow-hidden">
            <table className="w-full">
              <thead className="bg-brand-grey border-b border-brand-grey-dark">
                <tr>
                  {["Storefront", "Plan", "Fee", "Stripe", "Active", "Created"].map((h) => (
                    <th key={h} className="px-4 py-3 text-left font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/40">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-brand-grey-dark">
                {(tenants ?? []).map((tenant) => (
                  <tr key={tenant.id}>
                    <td className="px-4 py-3 font-body text-sm font-semibold">
                      {tenant.name}
                      <br />
                      <span className="text-xs text-brand-black/40">{tenant.slug}</span>
                    </td>
                    <td className="px-4 py-3 font-body text-sm capitalize">{tenant.plan}</td>
                    <td className="px-4 py-3 font-body text-sm">{tenant.platform_fee_pct}%</td>
                    <td className="px-4 py-3 font-body text-xs text-brand-black/40">
                      {tenant.stripe_account_id ? "✓" : "-"}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`font-body text-xs font-semibold ${tenant.is_active ? "text-green-700" : "text-red-600"}`}>
                        {tenant.is_active ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-body text-xs text-brand-black/40">
                      {format(new Date(tenant.created_at), "MMM d, yyyy")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Manual sync trigger */}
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
