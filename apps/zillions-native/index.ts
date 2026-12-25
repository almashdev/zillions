import { registerRootComponent } from 'expo';
import * as Device from 'expo-device';
import { startErrorReports } from '@almash/kit/native-app/problem';
import { getMessaging, setBackgroundMessageHandler } from '@react-native-firebase/messaging';
import App from './App';
import app from './app.json';
import { SITE } from './src/session';
import { glance } from './src/glance';

// an error never closes the app: it goes to the site's own error list
startErrorReports({ url: `${SITE}/api/client-error`, version: app.expo.version });

// an alert that arrives while the app is closed also renews the widget and the card
if (Device.isDevice) setBackgroundMessageHandler(getMessaging(), () => glance.run(true));   // a Simulator build has no Firebase
registerRootComponent(App);
