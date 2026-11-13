// Container health: the process is up. (Database and schema state are on /api/health.)
export const dynamic = 'force-dynamic';
export const GET = () => new Response('ok', { headers: { 'cache-control': 'no-store' } });
