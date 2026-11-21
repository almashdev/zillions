// The bot check of public forms (Cloudflare Turnstile), asked for when a form is sent. The site key is read from the
// page at run time (the layout's <meta name="zil-bot-key">, filled from the server's env file), never from the build,
// so one image works with whatever key the server holds. Without a key (local runs, previews) no check is drawn and the
// server allows the form outside production. The widget shows only when Cloudflare needs the visitor to click.
interface Api { render: (el: HTMLElement, o: Record<string, unknown>) => string; remove: (id: string) => void }
const SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
const WAIT_MS = 30_000;
let loading: Promise<Api | null> | null = null;

function load(): Promise<Api | null> {
  const w = window as unknown as { turnstile?: Api };
  if (w.turnstile) return Promise.resolve(w.turnstile);
  loading ??= new Promise((resolve) => {
    const s = document.createElement('script');
    s.src = SRC; s.async = true;
    s.onload = () => resolve(w.turnstile ?? null);
    s.onerror = () => { loading = null; resolve(null); };
    document.head.appendChild(s);
  });
  return loading;
}

/** The site key the page was drawn with, or '' when the server has none. */
export const botKey = (): string => document.querySelector('meta[name="zil-bot-key"]')?.getAttribute('content') ?? '';

/** A fresh one-use bot check answer for this action, or '' (no key, the check could not load, or it timed out). */
export async function botToken(action: string): Promise<string> {
  const key = botKey();
  if (!key) return '';
  const t = await load();
  if (!t) return '';
  return new Promise<string>((resolve) => {
    const box = document.createElement('div');
    box.setAttribute('data-testid', 'bot-check');
    box.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:60;max-width:calc(100vw - 32px)';
    document.body.appendChild(box);
    let id: string | null = null; let done = false;
    const finish = (v: string) => {
      if (done) return;
      done = true;
      if (id) { try { t.remove(id); } catch { /* already gone */ } }
      box.remove();
      resolve(v);
    };
    try {
      id = t.render(box, { sitekey: key, action, appearance: 'interaction-only',
        callback: (token: string) => finish(token), 'error-callback': () => finish(''), 'timeout-callback': () => finish('') });
    } catch { finish(''); }
    setTimeout(() => finish(''), WAIT_MS);
  });
}
