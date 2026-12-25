// `node scripts/sim-prepare.mjs prepare`, before the build on the Mac (.github/workflows/widget-shots.yml): the shared workflow points the
// error reports at the test server by their full address. Its own file, because only the app's packages are there at that moment.
import { readFileSync, writeFileSync } from 'node:fs';
const code = readFileSync('index.ts', 'utf8'), full = code.replace('`${SITE}/api/client-error`', "'https://zillions.ink/api/client-error'");
if (full === code) throw new Error('index.ts: the address of the error reports moved');
writeFileSync('index.ts', full);
