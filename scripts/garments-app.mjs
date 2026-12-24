#!/usr/bin/env node
// The app's copy of the garment drawings. The phone app is its own package and cannot import from src/lib, so this writes
// the copy: node scripts/garments-app.mjs. tests/unit/garments.test.ts fails when the copy is old.
import { readFileSync, writeFileSync } from 'node:fs';

const at = (p) => new URL(`../${p}`, import.meta.url);
/** The text of the copy: the file itself under one line that says where it comes from. */
export const appCopy = () => `// Made by scripts/garments-app.mjs from src/lib/garments/index.ts. Do not edit it here.\n${readFileSync(at('src/lib/garments/index.ts'), 'utf8')}`;
export const APP_COPY = at('apps/zillions-native/src/design/garments.ts');
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) writeFileSync(APP_COPY, appCopy());
