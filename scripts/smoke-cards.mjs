// The card part of the smoke: the built site with Airwallex switched on against a small fake of its API. A customer orders, the
// signed payment message settles the order, and one signed refund message and one dispute message leave their rows.
import { spawn } from 'node:child_process';
import { createHmac } from 'node:crypto';
import { createServer } from 'node:http';

export async function cardSmoke({ env, port, buyer, check, dbo }) {
  const SECRET = 'smoke-cards-' + 'webhook', intents = new Map(), refunds = [], disputes = [];
  const fake = createServer(async (req, res) => {
    let raw = ''; for await (const c of req) raw += c;
    const url = new URL(req.url, 'http://x'), p = url.pathname.replace('/api/v1/', ''), body = raw ? JSON.parse(raw) : {}, of = url.searchParams.get('payment_intent_id');
    const send = (x, s = 200) => { res.writeHead(s, { 'content-type': 'application/json' }); res.end(JSON.stringify(x)); };
    if (p === 'authentication/login') return send({ token: 't', expires_at: new Date(Date.now() + 1_800_000).toISOString() });
    if (p === 'pa/payment_intents/create') { const id = `int_smoke${intents.size}`; const i = { id, status: 'REQUIRES_PAYMENT_METHOD', client_secret: `cs_${id}`, captured_amount: 0, created_at: new Date().toISOString(), ...body }; intents.set(id, i); return send(i); }
    const one = /^pa\/payment_intents\/([^/]+)$/.exec(p);
    if (one) return intents.has(one[1]) ? send(intents.get(one[1])) : send({ code: 'not_found' }, 404);
    if (p === 'pa/refunds') return send({ items: refunds.filter((x) => x.payment_intent_id === of), has_more: false });
    if (p === 'pa/payment_disputes') return send({ items: disputes.filter((x) => x.payment_intent_id === of), has_more: false });
    return send({ items: [], has_more: false });
  });
  await new Promise((r) => fake.listen(0, '127.0.0.1', r));
  const BASE = `http://127.0.0.1:${port}`;
  const site = spawn('node', ['--import', new URL('./fake-airwallex-fetch.mjs', import.meta.url).href, '.next/standalone/server.js'], { stdio: 'ignore', env: { ...env, PORT: String(port), SITE_ORIGIN: BASE, PAYMENTS_FAKE: '', PAYMENTS_PROVIDER: 'airwallex',
    AIRWALLEX_ENV: 'demo', AIRWALLEX_CLIENT_ID: 'smoke-client', AIRWALLEX_API_KEY: 'smoke-key', AIRWALLEX_WEBHOOK_SECRET: SECRET, FAKE_AIRWALLEX_URL: `http://127.0.0.1:${fake.address().port}` } });
  try {
    for (let i = 0; i < 60; i++) { try { if ((await fetch(`${BASE}/api/health`)).status < 600) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 250)); }
    const tell = async (name, object, secret = SECRET) => {
      const raw = JSON.stringify({ id: `evt_${name}_${object.id}`, name, data: { object } }), at = String(Date.now());
      const r = await fetch(`${BASE}/api/webhooks/airwallex`, { method: 'POST', body: raw, headers: { 'content-type': 'application/json', 'x-timestamp': at, 'x-signature': createHmac('sha256', secret).update(at + raw).digest('hex') } });
      return { status: r.status, body: await r.json().catch(() => ({})) };
    };
    const made = await (await fetch(`${BASE}/api/checkout`, { method: 'POST', body: JSON.stringify({ ...buyer, email: 'card@example.test', name: 'Card Example' }), headers: { 'content-type': 'application/json', origin: BASE, 'sec-fetch-site': 'same-origin' } })).json();
    const [token, orderId, total] = dbo(`select token || '|' || id || '|' || total_cents from zil.orders where number = '${made.number}'`).split('|');
    const page = await (await fetch(`${BASE}/order/${token}`)).text(), intent = [...intents.values()][0];
    check('with cards on, the order page opens one Airwallex payment for what the order owes', page.includes(made.number) && intents.size === 1 && Math.round(intent.amount * 100) === Number(total), `${intents.size} payments`);
    Object.assign(intent, { status: 'SUCCEEDED', captured_amount: intent.amount });
    check('a payment message with a wrong signature is refused', (await tell('payment_intent.succeeded', intent, 'wrong')).status === 400 && dbo(`select status from zil.orders where id = '${orderId}'`) === 'new');
    const paid = await tell('payment_intent.succeeded', intent);
    check('the signed payment message settles the order', paid.status === 200 && dbo(`select paid_cents = total_cents from zil.orders where id = '${orderId}'`) === 't', JSON.stringify(paid));
    refunds.push({ id: 'rfd_smoke', payment_intent_id: intent.id, amount: 10, currency: 'CAD', status: 'SETTLED' });
    const back = await tell('refund.settled', { id: 'rfd_smoke', payment_intent_id: intent.id });
    check('a signed refund message is kept on the order', back.status === 200 && dbo(`select refunded_cents from zil.orders where id = '${orderId}'`) === '1000', JSON.stringify(back));
    disputes.push({ id: 'dsp_smoke', payment_intent_id: intent.id, amount: 20, currency: 'CAD', status: 'REQUIRES_RESPONSE', reason: { type: 'FRAUD' }, due_at: new Date(Date.now() + 5 * 86_400_000).toISOString() });
    const claim = await tell('payment_dispute.requires_response', { id: 'dsp_smoke', payment_intent_id: intent.id });
    check('a signed dispute message is kept for the Disputes desk, with its order', claim.status === 200 && dbo(`select status || '|' || amount_cents || '|' || (app.dispute_order(d) = '${orderId}') from app.payment_dispute d where dispute_id = 'dsp_smoke'`) === 'needs_response|2000|true', JSON.stringify(claim));
    dbo('select app.disputes_tick()');
    check('Finance gets a To do to answer it', dbo("select count(*) from app.todo where source like 'dispute:dsp_smoke:%' and done_at is null") === '1');
    disputes.push({ ...disputes[0], id: 'dsp_other', payment_intent_id: 'int_other_site' });
    const other = await tell('payment_dispute.requires_response', { id: 'dsp_other', payment_intent_id: 'int_other_site' });
    check('a dispute of a payment of another site is left alone', other.status === 200 && dbo("select count(*) from app.payment_dispute where dispute_id = 'dsp_other'") === '0', JSON.stringify(other));
  } finally { site.kill('SIGTERM'); fake.close(); }
}
