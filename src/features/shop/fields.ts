import { typedMoney } from '@/lib/typed-money';
// The print shop profile form read into the shape app.print_shop_apply_fields takes (shop portal and Admin).
const int = (v: FormDataEntryValue | null): number | undefined => { const n = Number(String(v ?? "").trim()); return String(v ?? "").trim() !== "" && Number.isInteger(n) && n >= 0 ? n : undefined; };
const cents = (v: FormDataEntryValue | null): string => { const t = typedMoney(v); return /^\d+(\.\d{1,2})?$/.test(t) ? String(Math.round(Number(t) * 100)) : ""; };
const METHODS = ["screen_print", "embroidery", "dtf", "dtg"];

/** Fields of the shop profile form, shared by the shop portal and the Admin page. */
export function shopFields(form: FormData): Record<string, unknown> {
  const p: Record<string, unknown> = {
    contact_name: String(form.get("contact_name") ?? ""), phone: String(form.get("phone") ?? ""),
    address: { line1: String(form.get("line1") ?? "").trim(), line2: String(form.get("line2") ?? "").trim(), city: String(form.get("city") ?? "").trim(),
      province: String(form.get("province") ?? "").trim().toUpperCase(), postal_code: String(form.get("postal_code") ?? "").trim().toUpperCase() },
    capabilities: METHODS.filter((m) => form.get(`cap_${m}`) === "on"),
    service_provinces: String(form.get("service_provinces") ?? "").split(/[\s,]+/).map((x) => x.trim().toUpperCase()).filter(Boolean),
    capacity_per_day: int(form.get("capacity_per_day")), turnaround_days: int(form.get("turnaround_days")),
    rates: METHODS.map((m) => ({ method: m, unit_cents: cents(form.get(`rate_${m}`)), setup_cents: cents(form.get(`setup_${m}`)) || "0", extra_location_cents: cents(form.get(`extra_${m}`)) || "0" }))
  };
  if (form.get("name")) p.name = String(form.get("name"));
  return p;
}

