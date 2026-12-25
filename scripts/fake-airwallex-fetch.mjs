// Loaded into the site by the card smoke alone (node --import): Airwallex's sandbox address answers from the fake in smoke-cards.mjs.
const real = globalThis.fetch, FAKE = process.env.FAKE_AIRWALLEX_URL;
globalThis.fetch = (u, o) => { const url = String(u?.url ?? u); return url.startsWith('https://api.sandbox.airwallex.com/') ? real(url.replace('https://api.sandbox.airwallex.com', FAKE), o) : real(u, o); };
