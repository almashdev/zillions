import test from 'node:test';
import assert from 'node:assert/strict';
import { matchPath, resolve, type RouteDef } from './routes.ts';

const defs: RouteDef[] = [{ pattern: '/product/:id', screen: 'Product' }, { pattern: '/for/*', screen: 'Page' }, { pattern: '/account/orders/:number', screen: 'Order' }, { pattern: '/', screen: 'Home' }];
test('named and rest segments', () => {
  assert.deepEqual(matchPath(defs, '/product/abc')?.params, { id: 'abc', path: '/product/abc' });
  assert.deepEqual(matchPath(defs, '/for/hoodies/toronto')?.rest, ['hoodies', 'toronto']);
  assert.equal(matchPath(defs, '/for'), null);
  assert.equal(matchPath(defs, '/product/a/b'), null);
  assert.equal(matchPath(defs, '/')?.screen, 'Home');
});
test('queries ride along as q_ params and the full address', () => {
  const m = matchPath(defs, 'https://zillions.ink/product/x?color=red')!;
  assert.equal(m.params.q_color, 'red');
  assert.equal(m.params.path, '/product/x?color=red');
});
test('unlisted public pages read in the reader; private ones open nothing; other sites never open', () => {
  assert.equal(resolve(defs, '/about')?.screen, 'Page');
  assert.equal(resolve(defs, '/staff/orders'), null);
  assert.equal(resolve(defs, '/account/orders/ZIL-1')?.screen, 'Order');
  assert.equal(resolve(defs, 'https://evil.test/about'), null);
});
