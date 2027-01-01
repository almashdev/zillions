import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { clockSide, frameOf, inRows, keepPlace, packed, stayAt, tileColumns } from './frame-size.ts';

test('the room is the window less the safe areas: iPhone Duo closed, open, turned and beside another app', () => {
  assert.deepEqual([frameOf(466, 0, 84).room, frameOf(466, 0, 84).pair], [382, false]);
  assert.deepEqual([frameOf(951, 0, 84).room, frameOf(951, 0, 84).pair], [867, true]);
  assert.equal(frameOf(669, 0, 0).pair, false);
  assert.equal(frameOf(469, 0, 84).pair, false);
  assert.equal(frameOf(820, 0, 0).pair, true);
  assert.equal(frameOf(375, 0, 0).pair, false);
});
test('only the iPhone Duo has a clock at its side; a phone held sideways, an iPad and the turned Duo have none', () => {
  assert.deepEqual([clockSide(0, 84), clockSide(84, 0), clockSide(62, 62), clockSide(0, 0)], ['right', 'left', null, null]);
});
test('one column of words is never wider than a page is easy to read', () => {
  for (const w of [375, 466, 669, 951, 1366]) assert.ok(frameOf(w, 0, 0).max <= 640);
});
test('tiles: two on a phone, more as the window grows', () => {
  assert.deepEqual([343, 382, 669, 867, 1180, 2000].map(tileColumns), [2, 2, 3, 3, 5, 5]);
  assert.deepEqual(inRows([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
});
test('two columns of cards: a short card leaves no hole under it', () => {
  // left 100, 50, 30; right 300, 40: the rows would be 300, 50 and 30 high
  assert.deepEqual(packed([100, 300, 50, 40, 30], 10), { up: [0, 0, 200, 0, 200], less: 50 });
  assert.deepEqual(packed([80, 80, 80, 80], 10), { up: [0, 0, 0, 0], less: 0 });
  assert.equal(packed([100, undefined], 10), null);
});
test('folding keeps the place: two columns to one and back', () => {
  assert.deepEqual(keepPlace({ pair: true, part: 1, y: 200 }, 900), { part: 0, y: 1100 });
  assert.deepEqual(keepPlace({ pair: false, part: 0, y: 1100 }, 900), { part: 1, y: 200 });
  assert.deepEqual(keepPlace({ pair: false, part: 0, y: 300 }, 900), { part: 0, y: 300 });
});

test('folding keeps the place in a page of one column: the same share of a shorter or longer page, and back', () => {
  assert.equal(stayAt({ y: 900, high: 3000 }, 1500), 450);
  assert.equal(stayAt({ y: 900, high: 3000 }, 3000), 900);
  assert.equal(stayAt({ y: 120, high: 0 }, 900), 120);
});

// A size read once, when the app starts, or a question about the device's name is wrong after a fold, a turn or a split.
const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => { const p = `${dir}/${f}`; return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(f) && !/\.test\.ts$/.test(f) ? [p] : []; });
test('no screen reads the size at the start, asks if it is an iPad or asks which way up it is', () => {
  const root = new URL('.', import.meta.url).pathname.replace(/\/$/, '');
  const bad: string[] = [];
  for (const f of [...files(root), `${root}/../App.tsx`]) {
    readFileSync(f, 'utf8').split('\n').forEach((l, i) => {
      if (/Dimensions\.(get|addEventListener)|\bisPad\b|\bisTablet\b|\bisLandscape\b|DeviceType|useDeviceOrientation|ScreenOrientation/.test(l)) bad.push(`${f.slice(root.length + 1)}:${i + 1}`);
      if (/from '@almash\/kit\/native-app\/Layout'/.test(l)) bad.push(`${f.slice(root.length + 1)}:${i + 1} (use src/frame.ts: it counts the safe areas)`);
    });
  }
  assert.deepEqual(bad, []);
});
test('the app may turn, and runs on iPad and beside another app', () => {
  const e = (JSON.parse(readFileSync(new URL('../app.json', import.meta.url).pathname, 'utf8')) as { expo: { orientation: string; ios: { supportsTablet: boolean; requireFullScreen?: boolean } } }).expo;
  assert.equal(e.orientation, 'default'); assert.equal(e.ios.supportsTablet, true); assert.notEqual(e.ios.requireFullScreen, true);
  assert.equal('tour' in ((e as { extra?: object }).extra ?? {}), false, 'the test walk (src/tour.ts) is never in a store build');
});
