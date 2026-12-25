#!/usr/bin/env node
// The files the phone app shares with the site: the garment drawings, the rules of the artwork check and the shape of a
// page. The app is its own package and cannot import from src, so this writes its copies: node scripts/app-copies.mjs.
// tests/unit/app-copies.test.ts fails when a copy is old.
import { readFileSync, writeFileSync } from 'node:fs';

const at = (p) => new URL(`../${p}`, import.meta.url);
const app = 'apps/zillions-native/src';
export const COPIES = [['src/lib/garments/index.ts', `${app}/design/garments.ts`], ['src/lib/artwork-check.ts', `${app}/artwork-check.ts`], ['src/features/mobile/blocks.ts', `${app}/blocks.ts`]];
/** What a copy should be: the file itself under one line that says where it comes from. */
export const copyOf = (from) => `// Made by scripts/app-copies.mjs from ${from}. Do not edit it here.\n${readFileSync(at(from), 'utf8')}`;
export const read = (to) => readFileSync(at(to), 'utf8');
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) for (const [from, to] of COPIES) writeFileSync(at(to), copyOf(from));
