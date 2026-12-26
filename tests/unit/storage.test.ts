import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, test, vi } from "vitest";

// Artwork is kept on the server's own folder in production; with no place to keep it nothing is accepted, and health says so.
const db = vi.fn(async (fn: string, ...args: unknown[]): Promise<unknown> => (fn === "files_unused" && args.length === 0 ? [] : null));
const load = async (vars: Record<string, string>) => {
  vi.resetModules();
  for (const k of ["LOCAL_FILES_DIR", "STORAGE_ENDPOINT", "STORAGE_BUCKET", "STORAGE_ACCESS_KEY_ID", "STORAGE_SECRET_ACCESS_KEY"]) vi.stubEnv(k, vars[k]);
  vi.doMock("@/server/db", () => ({ call: db }));
  vi.doMock("@/server/env", () => ({ env: { isProduction: true, storage: { endpoint: undefined } } }));
  return import("@/server/storage");
};
afterEach(() => { vi.unstubAllEnvs(); vi.doUnmock("@/server/env"); vi.doUnmock("@/server/db"); db.mockClear(); });

describe("where files are kept in production", () => {
  test("a folder of the server keeps a file and gives it back", async () => {
    const s = await load({ LOCAL_FILES_DIR: mkdtempSync(join(tmpdir(), "files-")) });
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const r = await s.saveDesign(png, "designs", true);
    expect(r.ok).toBe(true);
    const key = (r as { key: string }).key;
    expect(await s.files().get(key)).toEqual({ body: png, contentType: "image/png" });
    expect(await s.filesReady()).toBe(true);
    await s.files().delete(key);
    expect(await s.files().get(key)).toBeNull();
  });
  test("the nightly job lists what is in the folder and deletes only what the database lets go", async () => {
    const s = await load({ LOCAL_FILES_DIR: mkdtempSync(join(tmpdir(), "files-")) });
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const keys = await Promise.all([0, 1, 2].map(async () => ((await s.saveDesign(png, "designs", false)) as { key: string }).key));
    await s.files().put("proofs/2026/01/00000000-0000-4000-8000-000000000001.png", png, "image/png");
    db.mockClear();
    db.mockImplementation(async (fn, key) => (fn === "files_unused" ? [keys[0], keys[1]] : fn === "file_drop" ? key === keys[0] : null));
    expect(await s.dropUnusedFiles()).toBe(1);
    const walked = db.mock.calls.filter((c) => c[0] === "file_kept");
    expect(walked.map((c) => c[1]).sort()).toEqual([...keys].sort());                       // proofs are never on the list
    expect(walked.find((c) => c[1] === keys[0])).toEqual(["file_kept", keys[0], true, null]); // a cart may hold it: 60 days from now
    expect(await s.files().get(keys[0]!)).toBeNull();
    expect(await s.files().get(keys[1]!)).not.toBeNull();                                    // a cart took it a moment ago
    expect(await s.files().get(keys[2]!)).not.toBeNull();
  });
  test("no folder and no storage: refused, and health is not ok", async () => {
    const s = await load({});
    expect(() => s.files()).toThrow("storage is not configured");
    expect(await s.filesReady()).toBe(false);
  });
});
