import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, test, vi } from "vitest";

// Artwork is kept on the server's own folder in production; with no place to keep it nothing is accepted, and health says so.
const load = async (vars: Record<string, string>) => {
  vi.resetModules();
  for (const k of ["LOCAL_FILES_DIR", "STORAGE_ENDPOINT", "STORAGE_BUCKET", "STORAGE_ACCESS_KEY_ID", "STORAGE_SECRET_ACCESS_KEY"]) vi.stubEnv(k, vars[k]);
  vi.doMock("@/server/env", () => ({ env: { isProduction: true, storage: { endpoint: undefined } } }));
  return import("@/server/storage");
};
afterEach(() => { vi.unstubAllEnvs(); vi.doUnmock("@/server/env"); });

describe("where files are kept in production", () => {
  test("a folder of the server keeps a file and gives it back", async () => {
    const s = await load({ LOCAL_FILES_DIR: mkdtempSync(join(tmpdir(), "files-")) });
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const r = await s.saveDesign(png, "designs");
    expect(r.ok).toBe(true);
    const key = (r as { key: string }).key;
    expect(await s.files().get(key)).toEqual({ body: png, contentType: "image/png" });
    expect(await s.filesReady()).toBe(true);
    await s.files().delete(key);
    expect(await s.files().get(key)).toBeNull();
  });
  test("no folder and no storage: refused, and health is not ok", async () => {
    const s = await load({});
    expect(() => s.files()).toThrow("storage is not configured");
    expect(await s.filesReady()).toBe(false);
  });
});
