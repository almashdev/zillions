"use server";

import { revalidatePath } from "next/cache";
import { call } from "./db";
import { currentCustomer } from "./session";

/** Ask for the account to be deleted (Support removes it within 30 days; orders stay for the tax record), or take it back. */
export async function accountDeletion(fd: FormData): Promise<void> {
  const me = await currentCustomer();
  if (!me) return;
  await call("customer_deletion", me.id, fd.get("do") === "withdraw" ? "withdraw" : "request");
  revalidatePath("/account/updates");
}

