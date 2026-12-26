import { registerRootComponent } from 'expo';
import * as Device from 'expo-device';
import { startErrorReports } from '@almash/kit/native-app/problem';
import { getMessaging, setBackgroundMessageHandler } from '@react-native-firebase/messaging';
import App from './App';
import app from './app.json';
import { startVoice } from '@almash/kit/native-app/Speak';
import { API, BUILD, SITE } from './src/net-session';
import { getToken } from './src/session';
import { getStaffToken } from './src/staff-session';
import { glance } from './src/glance';

// an error never closes the app: it goes to the site's own error list
startErrorReports({ url: `${SITE}/api/client-error`, version: app.expo.version });

// "Speak instead of typing" and "Fill by voice" for staff and customers who are signed in
startVoice({ base: API, name: 'Zillions', getToken: async () => (await getStaffToken()) ?? getToken(), headers: () => ({ 'x-zillions-build': String(BUILD) }) });

// an alert that arrives while the app is closed also renews the widget and the card
if (Device.isDevice) setBackgroundMessageHandler(getMessaging(), () => glance.run(true));   // a Simulator build has no Firebase
registerRootComponent(App);
