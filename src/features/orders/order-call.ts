/** Post one step of an order, a list or a cart to its route and read the answer; a lost connection gets plain words. */
export async function post<T extends object = object>(path: string, payload: Record<string, unknown>): Promise<{ ok: boolean; message?: string } & Partial<T>> {
  try {
    const res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    const d = (await res.json().catch(() => null)) as ({ ok: boolean; message?: string } & Partial<T>) | null;
    return d ?? ({ ok: false, message: "That did not go through. Try again in a minute." } as { ok: boolean; message?: string } & Partial<T>);
  } catch { return { ok: false, message: "You seem to be offline. Check your connection and try again." } as { ok: boolean; message?: string } & Partial<T>; }
}
