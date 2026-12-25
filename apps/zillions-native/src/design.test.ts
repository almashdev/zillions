import { test } from 'node:test';
import assert from 'node:assert/strict';
import { areaBox, carrySizes, effectiveSize, initialBreakdown, inkOn, lineOf, orderSides, printSizesFor, sidesWithArt, STITCH_BY_SIZE } from './design.ts';
import * as site from '../../../src/lib/editor/print-size.ts';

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

test('the sides that carry artwork are the ones printed and priced, front first', () => {
  const areas = ['back', 'front', 'left_chest', 'left_sleeve'].map((location) => ({ location }));
  assert.deepEqual(orderSides(areas).map((a) => a.location), ['front', 'left_chest', 'back', 'left_sleeve']);
  assert.deepEqual(sidesWithArt(areas, []), []);
  assert.deepEqual(sidesWithArt(areas, [{ side: 'back' }]), ['back']);
  assert.deepEqual(sidesWithArt(areas, [{ side: 'back', kind: 'text', text: ' ' }, { side: 'left_sleeve', kind: 'text', text: 'Hi' }]), ['left_sleeve'], 'words that were deleted print nothing and cost nothing');
  assert.deepEqual(sidesWithArt(areas, [{ side: 'left_sleeve' }, { side: 'back' }, { side: 'back' }]), ['back', 'left_sleeve']);
  assert.equal(inkOn('#0A0A0A'), '#FFFFFF'); assert.equal(inkOn('#FFFFFF'), '#000000'); assert.equal(inkOn(undefined), '#000000');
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
test('print sizes follow the same rules as the site', () => {
  for (const [w, h] of [[4, 4], [4, 3], [14, 16], [9, 9], [12, 4]] as const) {
    const a = { max_width_inches: w, max_height_inches: h };
    assert.deepEqual(printSizesFor(a).map((s) => s.value), site.printSizesFor(a).map((s) => s.value));
    for (const s of ['small', 'medium', 'large', 'custom'] as const) assert.equal(effectiveSize(s, a), site.effectiveSize(s, a));
  }
  assert.deepEqual(STITCH_BY_SIZE, site.STITCH_BY_SIZE);
});
