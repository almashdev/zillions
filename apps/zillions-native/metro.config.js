// Only for the web preview (scripts/preview): the packages that exist on a phone alone are empty there, and the sign-in is
// kept in the browser; react-native-web's empty Alert is the browser's own box. The phone builds use Expo's own settings unchanged.
const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
const PHONE_ONLY = /^(airwallex-payment-react-native|@expo\/app-integrity)$/;
const STAND_IN = { 'expo-secure-store': 'secure-store.js', '@react-native-firebase/messaging': 'firebase.js' };
const ours = config.resolver.resolveRequest;
config.resolver.resolveRequest = (ctx, name, platform) => {
  if (platform === 'web' && PHONE_ONLY.test(name)) return { type: 'empty' };
  if (platform === 'web' && name in STAND_IN) return { type: 'sourceFile', filePath: path.resolve(__dirname, 'scripts/preview', STAND_IN[name]) };
  if (platform === 'web' && /\/exports\/Alert$/.test(name)) return { type: 'sourceFile', filePath: path.resolve(__dirname, 'scripts/preview/alert.js') };
  return ours ? ours(ctx, name, platform) : ctx.resolveRequest(ctx, name, platform);
};
module.exports = config;
