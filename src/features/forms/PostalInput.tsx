"use client";
import { nearPostal, withPostal } from "@/lib/postal";

/** The postal code box of a form that keeps its own values (the browser sends them): a whole code fills in the city and
 *  province boxes of the same form. Forms with their own state call withPostal. */
export function PostalInput(p: Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange" | "name">) {
  return <input {...p} name="postal_code" onChange={(e) => {
    const box = (n: string) => e.target.form?.elements.namedItem(n) as HTMLInputElement | HTMLSelectElement | null;
    const city = box("city"), province = box("province");
    if (!nearPostal(e.target.value) || !city || !province) return;
    const a = withPostal({ postal_code: "", city: city.value, province: province.value }, e.target.value);
    e.target.value = a.postal_code; city.value = a.city; province.value = a.province;
  }} />;
}
