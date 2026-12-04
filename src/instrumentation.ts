// The server's own request errors (0064; reference platform release 50, 4701): kept beside the browser's crashes, one To do per
// error, read by self-healing. Not-found and redirect signals are left out (kit serverErrorRow).
export async function onRequestError(err: unknown, request: { path?: string }) {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { serverErrorRow } = await import('@almash/kit/client-error');
  const row = serverErrorRow(err, request);
  if (!row) return;
  const { call } = await import('@/server/db');
  await call('site_error_log', { ...row, path: row.path.replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[email]') }).catch(() => {});
}
