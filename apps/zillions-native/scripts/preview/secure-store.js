// Web preview only (metro.config.js): the browser has no keychain. The phone builds use the real one.
module.exports = {
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 0,
  getItemAsync: async (k) => globalThis.localStorage.getItem(k),
  setItemAsync: async (k, v) => { globalThis.localStorage.setItem(k, v); },
  deleteItemAsync: async (k) => { globalThis.localStorage.removeItem(k); }
};
