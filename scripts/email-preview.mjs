#!/usr/bin/env -S node --experimental-strip-types --no-warnings
// Every email of the catalogue as an HTML file, to look at in a browser: npm run emails:preview [folder]
// (default .data/emails). The words are samples (example.test, made-up names); nothing is sent and no database is read.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { layout } from '../emails/theme.ts';
import { TEMPLATES } from '../emails/templates.ts';
import { sampleFor, SAMPLE_SENDER, SAMPLE_STORE } from '../emails/sample.ts';

const out = process.argv[2] ?? '.data/emails';
mkdirSync(out, { recursive: true });
const rows = [];
for (const [code, t] of Object.entries(TEMPLATES)) {
  const c = t.build(sampleFor(code), { origin: SAMPLE_SENDER.origin });
  const r = layout(c, SAMPLE_SENDER, t.category === 'marketing' ? `${SAMPLE_SENDER.origin}/unsubscribe?t=x` : null, null, `${SAMPLE_SENDER.origin}/notifications/sample`);
  writeFileSync(join(out, `${code}.html`), r.html);
  if (code.startsWith('customer_')) writeFileSync(join(out, `store-${code}.html`), layout(t.build(sampleFor(code), { origin: SAMPLE_STORE.origin }), SAMPLE_SENDER, null, SAMPLE_STORE).html);
  rows.push(`<li><a href="${code}.html">${code}</a>: ${r.subject.replace(/</g, '&lt;')}</li>`);
}
writeFileSync(join(out, 'index.html'), `<!doctype html><meta charset="utf-8"><title>Emails</title><ul>${rows.join('')}</ul>`);
console.log(`${rows.length} emails written to ${out}`);
