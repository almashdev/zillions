// Prints the pricing matrices as JSON (the value of the `pricing` setting). Run with: node --experimental-strip-types scripts/pricing-json.mjs
import * as m from '../src/lib/pricing/matrices.ts';
const out = {};
for (const [k, v] of Object.entries(m)) if (typeof v !== 'function') out[k] = v;
console.log(JSON.stringify(out));
