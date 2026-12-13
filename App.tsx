import { DarkTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator, type NativeStackScreenProps } from '@react-navigation/native-stack';
import { StatusBar } from 'expo-status-bar';
import { vars } from 'nativewind';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import MediaStore from './src/audio/NativeMediaStore';
import { MiniPlayer } from './src/components/player/MiniPlayer';
import { LibraryScreen } from './src/screens/LibraryScreen';
import { PlayerScreen } from './src/screens/PlayerScreen';
import { usePlayerStore } from './src/store/usePlayerStore';
import type { LibraryStackParams, RootStackParams } from './src/types/navigation';

const Root = createNativeStackNavigator<RootStackParams>();
const Library = createNativeStackNavigator<LibraryStackParams>();

function Browse({ navigation }: NativeStackScreenProps<RootStackParams, 'Browse'>) {
  return (
    <View className="flex-1 bg-canvas">
      <Library.Navigator screenOptions={{ headerShown: false }}>
        <Library.Screen name="Library" component={LibraryScreen} />
        <Library.Screen name="Collection" component={LibraryScreen} />
      </Library.Navigator>
      <MiniPlayer onOpen={() => navigation.navigate('Player')} />
    </View>
  );
}

function useArtworkTheme() {
  const uri = usePlayerStore((state) => state.currentTrack?.albumArtUri);
  const [accent, setAccent] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setAccent(null);
    if (uri && MediaStore) {
      MediaStore.getArtworkAccent(uri).then(
        (color) => { if (active) setAccent(color); },
        () => { if (active) setAccent(null); },
      );
    }
    return () => { active = false; };
  }, [uri]);

  return vars(accent ? { '--orb-primary': accent } : {});
}

export default function App() {
  const theme = useArtworkTheme();
  return (
    <GestureHandlerRootView>
      <SafeAreaProvider>
        <StatusBar style="light" />
        <SafeAreaView className="flex-1 bg-canvas" style={theme}>
          <NavigationContainer theme={DarkTheme}>
            <Root.Navigator screenOptions={{ headerShown: false }}>
              <Root.Screen name="Browse" component={Browse} />
              <Root.Screen name="Player" component={PlayerScreen} options={{ animation: 'slide_from_bottom' }} />
            </Root.Navigator>
          </NavigationContainer>
        </SafeAreaView>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
