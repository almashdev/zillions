import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const at = (f: string) => String(readFileSync(`${import.meta.dirname}/../${f}`));

// iOS asks each screen for the clock's colour. Every header is black, so without both lines the clock is black on black on a light phone.
test('the clock and battery are white on the black header', () => {
  assert.equal(JSON.parse(at('app.json')).expo.ios.infoPlist.UIViewControllerBasedStatusBarAppearance, true);
  assert.match(at('App.tsx'), /screenOptions=\{\{[^}]*statusBarStyle: 'light'/);
});
