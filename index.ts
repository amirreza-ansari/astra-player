import 'react-native-gesture-handler';
import './global.css';

import { registerRootComponent } from 'expo';
import { LogBox } from 'react-native';
import TrackPlayer from 'react-native-track-player';

import App from './App';
import { playbackService } from './src/audio/service';

if (__DEV__) {
  LogBox.ignoreLogs(['ImageBackground is deprecated and will be removed in a future release.']);
}

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);
TrackPlayer.registerPlaybackService(() => playbackService);
void playbackService();
