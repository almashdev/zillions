import { describe, expect, test, vi } from 'vitest';
import { fetchPhoto, MAX_SUPPLIER_PHOTO, photoType } from '@/server/supplier-photo';

const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const answer = (body: Uint8Array, o: ResponseInit = {}) => vi.fn(async () => new Response(Buffer.from(body), o)) as unknown as typeof fetch;

describe('supplier photos on our own address', () => {
  test('a stored photo of a listed host is read, with the type taken from the bytes and no redirect followed', async () => {
    const f = answer(JPG, { headers: { 'content-type': 'text/html' } });
    expect((await fetchPhoto('https://media.sanmarcanada.com/a/b.jpg', f))?.contentType).toBe('image/jpeg');
    expect(vi.mocked(f).mock.calls[0]![1]).toMatchObject({ redirect: 'error' });
  });
  test('any other host, scheme, port or sign-in in the address is never asked', async () => {
    const f = answer(JPG);
    for (const a of ['https://example.test/a.jpg', 'http://media.sanmarcanada.com/a.jpg', 'https://media.sanmarcanada.com:8443/a.jpg', 'https://a@media.sanmarcanada.com/a.jpg', 'https://media.sanmarcanada.com.example.test/a.jpg', 'http://169.254.169.254/', 'nonsense'])
      expect(await fetchPhoto(a, f), a).toBeNull();
    expect(f).not.toHaveBeenCalled();
  });
  test('a page, a drawing with scripts, an error and a file over the limit are refused', async () => {
    const at = 'https://media.sanmarcanada.com/a.jpg';
    expect(await fetchPhoto(at, answer(new TextEncoder().encode('<html>')))).toBeNull();
    expect(await fetchPhoto(at, answer(new TextEncoder().encode('<svg onload="x()">')))).toBeNull();
    expect(await fetchPhoto(at, answer(JPG, { status: 404 }))).toBeNull();
    const big = new Uint8Array(MAX_SUPPLIER_PHOTO + 1); big.set(JPG); expect(await fetchPhoto(at, answer(big))).toBeNull();
    expect(photoType(new Uint8Array(0))).toBeNull();
  });
});
