import { test } from 'node:test';
import assert from 'node:assert/strict';
import { areaBox, carrySizes, effectiveSize, initialBreakdown, lineOf, printSizesFor, toggleLocation } from './design.ts';

const small = { max_width_inches: 4, max_height_inches: 4 };
const big = { max_width_inches: 14, max_height_inches: 16 };

test('a print area only offers the sizes that fit, and always custom', () => {
  assert.deepEqual(printSizesFor(small).map((s) => s.value), ['small', 'custom']);
  assert.deepEqual(printSizesFor(big).map((s) => s.value), ['small', 'medium', 'large', 'custom']);
  assert.equal(printSizesFor().length, 4);
});

test('a size the area does not take falls back to the largest one it does', () => {
  assert.equal(effectiveSize('large', small), 'small');
  assert.equal(effectiveSize('medium', big), 'medium');
});

test('the editor starts with 24 pieces in the second size, and a new colour keeps typed sizes', () => {
  assert.deepEqual(initialBreakdown({ sizes: ['S', 'M', 'L'] }), { S: 0, M: 24, L: 0 });
  assert.deepEqual(carrySizes({ S: 3, M: 24 }, { sizes: ['M', 'XL'] }), { M: 24, XL: 0 });
});

test('one location always stays selected', () => {
  assert.deepEqual(toggleLocation(['front'], 'front'), ['front']);
  assert.deepEqual(toggleLocation(['front'], 'back'), ['front', 'back']);
  assert.deepEqual(toggleLocation(['front', 'back'], 'front'), ['back']);
});

test('the line keeps only the specs of its print method and drops empty sizes', () => {
  const o = { productId: 'p', color: 'Black', sizeBreakdown: { S: 0, M: 5 }, locations: ['front'], colorCount: 2, stitchCount: 8000, threadColors: 3, printSize: 'large' as const, speedTier: 'economy' as const };
  const s = lineOf({ ...o, printMethod: 'screen_print' });
  assert.deepEqual(s.sizeBreakdown, { M: 5 });
  assert.equal(s.specs.color_count, 2);
  assert.equal(s.specs.stitch_count, undefined);
  const e = lineOf({ ...o, printMethod: 'embroidery' });
  assert.equal(e.specs.stitch_count, 8000);
  assert.equal(e.specs.color_count, undefined);
});

test('the print area box is a fraction of the picture', () => {
  assert.deepEqual(areaBox({ canvas_x_pct: 25, canvas_y_pct: 20, canvas_width_pct: 50, canvas_height_pct: 40 }), { left: 0.25, top: 0.2, width: 0.5, height: 0.4 });
});
