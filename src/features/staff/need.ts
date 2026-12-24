import "server-only";
import { redirect } from "next/navigation";
import { currentStaff, door, suspendedStaffId, type Staff } from "@/server/session";
import { dayClock } from "@/lib/clock";

/** The signed-in staff member, or a redirect to sign-in. */
export async function needStaff(): Promise<Staff> {
  const s = await currentStaff();
  if (!s) redirect((await suspendedStaffId()) ? "/staff-restore" : "/sso/start");
  return s;
}
/** A door read that answers null when the role may not read it (the page then says so in plain words). */
export async function read<T>(staff: Staff, kind: "staff_read" | "admin_read", name: string, p: Record<string, unknown> = {}): Promise<T | null> {
  try { return await door<T>(staff, kind, name, p); } catch (e) { if ((e as { code?: string }).code === "42501") return null; throw e; }
}
// the kit clock: the same text on the server and in the browser (the reference platform's Release 46)
export const when = (iso: string | null) => (iso ? dayClock(iso) : "");
/** The same time as the last words of a sentence: "p.m." already ends it. */
export const whenEnd = (iso: string | null) => when(iso).replace(/\.?$/, ".");
