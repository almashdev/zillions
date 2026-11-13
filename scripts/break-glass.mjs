#!/usr/bin/env -S node --experimental-strip-types --no-warnings
// Set, rotate or switch off the break-glass admin (hub spec 6.6). Run on the server as the database owner; the site's
// own role cannot do this. The password is read from the terminal, never from an argument, and nothing secret is
// stored in a file. The authenticator setup line is shown once.
//
//   ZIL_PGURL=postgresql://postgres@127.0.0.1:5432/postgres ZIL_DB=zillions node --experimental-strip-types scripts/break-glass.mjs set
//   ... scripts/break-glass.mjs off
//   ... scripts/break-glass.mjs set --dry-run     (checks the password rule and prints nothing secret)
import { spawnSync } from 'node:child_process';
import { createInterface } from 'node:readline';
import { hashPassword, MIN_PASSWORD } from '../src/lib/break-glass.ts';
import { newSecret, otpauthUri } from '../packages/kit/src/auth/totp.ts';

const [cmd, ...flags] = process.argv.slice(2);
const dry = flags.includes('--dry-run');
if (!['set', 'off'].includes(cmd ?? '')) { console.error('usage: break-glass.mjs set|off [--dry-run]'); process.exit(2); }
const url = process.env.ZIL_PGURL;
if (!url && !dry) { console.error('ZIL_PGURL (a database owner connection) is required'); process.exit(2); }
const run = (sql, vars) => {
  const u = `${url.replace(/\/[^/]*$/, '')}/${process.env.ZIL_DB ?? 'zillions'}`;
  const r = spawnSync('psql', ['-X', '-q', '-v', 'ON_ERROR_STOP=1', ...Object.entries(vars).flatMap(([k, v]) => ['-v', `${k}=${v}`]), u], { input: sql, encoding: 'utf8' });
  if (r.status !== 0) { console.error((r.stderr || 'psql failed').split('\n')[0]); process.exit(1); }
};

if (cmd === 'off') {
  if (!dry) run('select app.local_admin_set(null, null, false);', {});
  console.log(dry ? 'dry run: would switch the break-glass admin off' : 'The break-glass admin is off.');
  process.exit(0);
}

const ask = (q) => new Promise((resolve) => {
  const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  const out = rl.output; rl._writeToOutput = (s) => { if (s.includes(q)) out.write(s); };   // typed characters are not echoed
  rl.question(q, (a) => { rl.close(); out.write('\n'); resolve(a); });
});
const password = process.stdin.isTTY ? await ask(`New break-glass password (at least ${MIN_PASSWORD} characters): `) : (await new Promise((r) => { let d = ''; process.stdin.on('data', (c) => { d += c; }); process.stdin.on('end', () => r(d.trim())); }));
let hash;
try { hash = hashPassword(String(password)); } catch (e) { console.error(e.message); process.exit(1); }
const secret = newSecret();
if (dry) { console.log('dry run: the password passes the rule; nothing was stored'); process.exit(0); }
run("select app.local_admin_set(:'hash', :'totp', true);", { hash, totp: secret });
console.log('The break-glass admin is set. Add this to an authenticator app now; it is not shown again:');
console.log(otpauthUri(secret, 'break-glass', 'Zillions'));
console.log('To use it while the hub is down: set BREAK_GLASS=1 for the site, open /staff/break-glass, then unset it.');
