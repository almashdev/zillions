import { expect, test } from 'vitest';
import { fromOwnPage } from '@/lib/own-page';

const browser = { 'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1',
  'accept-language': 'en-CA', origin: 'https://shop.example.test', host: 'shop.example.test', 'sec-fetch-site': 'same-origin' };
const sent = (over: Record<string, string>) => fromOwnPage({ headers: new Headers({ ...browser, ...over }) });

test('a customer on the site is let through, a script or another site is not', () => {
  expect(sent({})).toBe(true);
  expect(sent({ 'sec-fetch-site': '' })).toBe(true);
  expect(sent({ host: 'web:3000', 'x-forwarded-host': 'shop.example.test' })).toBe(true);
  expect(sent({ 'user-agent': 'Mozilla/5.0 (Linux; Android 11; CUBOT KINGKONG 5) Chrome/120.0 Mobile Safari/537.36' })).toBe(true);   // a phone brand
  expect(sent({ 'user-agent': 'curl/8.5' })).toBe(false);
  expect(sent({ 'user-agent': 'Mozilla/5.0 (compatible; examplebot/1.0)' })).toBe(false);
  expect(sent({ origin: 'https://evil.example.test' })).toBe(false);
  expect(sent({ origin: '' })).toBe(false);
  expect(sent({ 'sec-fetch-site': 'cross-site' })).toBe(false);
});
