"use server";
import { call } from "@/server/db";
import { currentStaff } from "@/server/session";

// The pop-up marks a release as seen the moment it opens. The database checks the name; a refusal changes nothing.
export async function markReleaseSeen(release: string): Promise<void> {
  const staff = await currentStaff();
  if (staff) await call("staff_release_seen_mark", staff.id, release).catch(() => undefined);
}
