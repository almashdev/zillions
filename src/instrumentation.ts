// The time each page of a portal takes on this server (0251, kit page-time): its route's pattern and the milliseconds, nothing of a person.
// Written once a minute in one call; a failed write never touches a page.
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { watchPages } = await import('@almash/kit/page-time');
  watchPages({ under: ['/staff', '/admin', '/account', '/shop', '/partner', '/investor'], save: async (rows) => (await import('@/server/db')).call('page_time_add', rows) });
}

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
