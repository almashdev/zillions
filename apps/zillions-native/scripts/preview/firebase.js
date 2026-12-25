// Web preview only (metro.config.js): a browser gets no phone alerts, so the calls src/push.ts makes answer with nothing.
const nothing = async () => null, stop = () => () => {};
module.exports = { getMessaging: () => ({}), getInitialNotification: nothing, getToken: nothing, deleteToken: nothing, registerDeviceForRemoteMessages: nothing, onMessage: stop, setBackgroundMessageHandler: () => {}, onNotificationOpenedApp: stop, onTokenRefresh: stop };
