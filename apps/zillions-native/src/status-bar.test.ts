import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const at = (f: string) => String(readFileSync(`${import.meta.dirname}/../${f}`));

// iOS asks each screen for the clock's colour. Every header is black, so without both lines the clock is black on black on a light phone.
test('the clock and battery are white on the black header', () => {
  assert.equal(JSON.parse(at('app.json')).expo.ios.infoPlist.UIViewControllerBasedStatusBarAppearance, true);
  assert.match(at('App.tsx'), /screenOptions=\{\{[^}]*statusBarStyle: 'light'/);
});

// A page that stops above the home bar looks cut off. iOS adds the room inside the page that scrolls, so the frame around it adds none.
test('a page runs under the home bar of an iPhone', () => {
  assert.match(at('App.tsx'), /paddingBottom: Platform\.OS === 'ios' \? 0 : i\.bottom/);
  for (const f of ['src/ui.tsx', 'src/stay.tsx']) assert.match(at(f), /contentInsetAdjustmentBehavior="automatic"/);
});
