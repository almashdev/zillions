import "server-only";
import { redirect } from "next/navigation";
import { currentStaff, door, type Staff } from "@/server/session";

/** The signed-in staff member, or a redirect to sign-in. */
export async function needStaff(): Promise<Staff> {
  const s = await currentStaff();
  if (!s) redirect("/sso/start");
  return s;
}
/** A door read that answers null when the role may not read it (the page then says so in plain words). */
export async function read<T>(staff: Staff, kind: "staff_read" | "admin_read", name: string, p: Record<string, unknown> = {}): Promise<T | null> {
  try { return await door<T>(staff, kind, name, p); } catch (e) { if ((e as { code?: string }).code === "42501") return null; throw e; }
}
export const when = (iso: string | null) => (iso ? new Intl.DateTimeFormat("en-CA", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Toronto" }).format(new Date(iso)) : "");
