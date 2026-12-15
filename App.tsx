import { DarkTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import MediaStore, { type PlayerArtwork } from './src/audio/NativeMediaStore';
import { attachPlayerUI } from './src/audio/service';
import { PlayerSheet } from './src/components/player/PlayerSheet';
import { LibraryScreen } from './src/screens/LibraryScreen';
import { LibrarySettings } from './src/screens/LibrarySettings';
import { usePlayerStore } from './src/store/usePlayerStore';
import type { LibraryStackParams } from './src/types/navigation';

const Library = createNativeStackNavigator<LibraryStackParams>();

function useArtwork() {
  const trackUri = usePlayerStore((state) => state.currentTrack?.uri);
  const albumUri = usePlayerStore((state) => state.currentTrack?.albumArtUri);
  const [result, setResult] = useState<{ trackUri: string; artwork: PlayerArtwork | null } | null>(null);

  useEffect(() => {
    if (!trackUri || !MediaStore) {
      setResult(null);
      return;
    }
    let active = true;
    MediaStore.getPlayerArtwork(trackUri, albumUri ?? null).then(
      (artwork) => { if (active) setResult({ trackUri, artwork }); },
      () => { if (active) setResult({ trackUri, artwork: null }); },
    );
    return () => { active = false; };
  }, [trackUri, albumUri]);

  return {
    palette: result?.artwork,
    cover: result?.trackUri === trackUri ? result?.artwork?.uri : albumUri ?? undefined,
  };
}

export default function App() {
  useEffect(attachPlayerUI, []);
  const { palette, cover } = useArtwork();
  return (
    <GestureHandlerRootView>
      <SafeAreaProvider>
        <StatusBar style="light" />
        <NavigationContainer theme={DarkTheme}>
          <PlayerSheet palette={palette} cover={cover}>
            <Library.Navigator screenOptions={{ headerShown: false }}>
              <Library.Screen name="Library" component={LibraryScreen} />
              <Library.Screen name="Collection" component={LibraryScreen} />
              <Library.Screen name="Settings" component={LibrarySettings} />
            </Library.Navigator>
          </PlayerSheet>
        </NavigationContainer>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
