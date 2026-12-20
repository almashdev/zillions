import { NextResponse } from 'next/server';

// Where the app's universal link points. With the app installed the phone opens the app and this page never loads. In a
// browser (no app, or the phone did not hand the link over) it shows one button that opens the app by its own address
// and says what to do otherwise. It reads no session and keeps no code: the code is only passed on to the app.
export const dynamic = 'force-dynamic';
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export function GET(req: Request) {
  const code = new URL(req.url).searchParams.get('code') ?? '';
  const good = /^[A-Za-z0-9_-]{43}$/.test(code);
  const open = good ? `zillions://staff/app-return?code=${code}` : '';
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Open Zillions</title>
<style>body{font:16px/1.5 system-ui,sans-serif;margin:0;background:#f5f5f5;color:#0a0a0a;display:flex;min-height:100dvh;align-items:center;justify-content:center}main{max-width:26rem;padding:1.5rem;text-align:center}a.b{display:inline-block;min-height:48px;line-height:48px;padding:0 1.5rem;background:#cc0000;color:#fff;text-decoration:none;font-weight:700}</style></head>
<body><main><h1>Open the Zillions app</h1>${good ? `<p>Tap the button to finish signing in. This sign-in works once and expires in two minutes.</p><p><a class="b" href="${esc(open)}">Open Zillions</a></p>` : '<p>This sign-in expired or was already used. Start again from the app.</p>'}<p>No app yet? Install Zillions from the store, then start again from its staff sign-in.</p></main></body></html>`;
  return new NextResponse(html, { status: good ? 200 : 410, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', 'x-robots-tag': 'noindex', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" } });
}
