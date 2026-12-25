import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (f: string) => JSON.parse(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'));

// Expo and Firebase both write the Android alert channel into the app's manifest: two different values stop the build.
test('the Android alert channel is the same for Expo and Firebase', () => {
  const expo = read('app.json').expo.plugins.find((p: unknown) => Array.isArray(p) && p[0] === 'expo-notifications')[1];
  assert.equal(read('firebase.json')['react-native'].messaging_android_notification_channel_id, expo.defaultChannel);
});
