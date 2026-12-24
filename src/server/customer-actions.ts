"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { dbMessage } from "./db";
import { customersImport, formFile, importProblem } from "./csv-imports";
import { currentStaff } from "./session";
import type { ActionState } from "./staff-actions";

// The customer import (Admin): a CSV file or pasted rows, read on the server, written through the door. An imported
// person is a customer record only; no marketing consent is written for them.
export async function importCustomers(_prev: ActionState, form: FormData): Promise<ActionState> {
  const staff = await currentStaff();
  if (!staff) redirect("/sso/start");
  try {
    const message = await customersImport(staff, { bytes: await formFile(form), rows: String(form.get("rows") ?? "") });
    revalidatePath("/staff/customers");
    return { ok: true, message };
  } catch (e) { return { ok: false, message: importProblem(e, dbMessage) }; }
}
