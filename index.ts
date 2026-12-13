import 'react-native-gesture-handler';
import './global.css';

import { registerRootComponent } from 'expo';
import { LogBox } from 'react-native';

import App from './App';

if (__DEV__) {
  LogBox.ignoreLogs(['ImageBackground is deprecated and will be removed in a future release.']);
}

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);
