import 'react-native-get-random-values';

import { registerRootComponent } from 'expo';
import notifee from '@notifee/react-native';

import App from './App';

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
// Notifications tapped while the app is closed: the app opens on "To handle" (see privateRoutes)
notifee.onBackgroundEvent(async () => {});

registerRootComponent(App);
