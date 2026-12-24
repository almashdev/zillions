// app.json is the app. This file only changes it for a Simulator or emulator test build (.github/workflows/apps-sim.yml),
// which sets ZIL_TEST_SITE to the test server on the same machine: that build reads its pages from there, opens the pages the
// test server names (src/tour.ts) and has no Firebase files. A store build never sets it.
const TEST_SITE = process.env.ZIL_TEST_SITE;

module.exports = ({ config }) => {
  if (!TEST_SITE) return config;
  const { googleServicesFile: _i, entitlements: _e, associatedDomains: _d, ...ios } = config.ios;
  const { googleServicesFile: _a, ...android } = config.android;
  return {
    ...config, ios, android,
    plugins: config.plugins.filter((p) => !String(p).startsWith('@react-native-firebase/')).map((p) => (Array.isArray(p) && p[0] === 'expo-build-properties'
      ? [p[0], { ...p[1], android: { ...p[1].android, usesCleartextTraffic: true } }] : p)),
    extra: { ...config.extra, site: TEST_SITE, apiBase: `${TEST_SITE}/api/m/v1`, tour: true }
  };
};
