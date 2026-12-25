import { DarkTheme, NavigationContainer, useNavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import MediaStore, { type PlayerArtwork } from './src/audio/NativeMediaStore';
import { attachPlayerUI } from './src/audio/service';
import { PlayerSheet } from './src/components/player/PlayerSheet';
import { Pressable, Text, View } from 'react-native';
import { Icon } from './src/components/common/Icon';
import { generatedPalette } from './src/utils/theme';
import { DiscoverScreen } from './src/screens/DiscoverScreen';
import { LibraryScreen } from './src/screens/LibraryScreen';
import { VideosScreen, videoText } from './src/screens/VideosScreen';
import { LibrarySettings } from './src/screens/LibrarySettings';
import { usePlayerStore } from './src/store/usePlayerStore';
import type { Destination, LibraryStackParams } from './src/types/navigation';

const Library = createNativeStackNavigator<LibraryStackParams>();

function useArtwork() {
  const seed = usePlayerStore(state => state.currentTrack?.title);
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
    palette: result?.trackUri === trackUri && result?.artwork ? result.artwork : seed ? generatedPalette(seed) : undefined,
    cover: result?.trackUri === trackUri ? result?.artwork?.uri : albumUri ?? undefined,
  };
}

const destinations = [
  { name: 'Discover', icon: 'planet-outline', label: videoText('Discover', 'کاوش') },
  { name: 'Library', icon: 'library-outline', label: videoText('Library', 'کتابخانه') },
  { name: 'Videos', icon: 'videocam-outline', label: videoText('Videos', 'ویدیوها') },
  { name: 'Search', icon: 'search-outline', label: videoText('Search', 'جستجو') },
] as const;

function Dock({ active, select }: { active: string; select: (name: Destination) => void }) {
  return <View className="mx-4 mb-2 flex-row items-center rounded-full border border-white/10 bg-surface p-1">
    {destinations.map(({ name, icon, label }) => (
      <Pressable key={name} accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected: active === name }}
        onPress={() => select(name)} className={active === name
          ? 'min-h-14 flex-1 items-center justify-center gap-1 rounded-full bg-white/10'
          : 'min-h-14 flex-1 items-center justify-center gap-1'}>
        <Icon name={icon} size={21} className={active === name ? 'text-signal' : 'text-quiet'} />
        <Text maxFontSizeMultiplier={1.3} numberOfLines={1} className={active === name ? 'shrink text-xs font-bold text-signal' : 'shrink text-xs font-semibold text-quiet'}>{label}</Text>
      </Pressable>
    ))}
  </View>;
}

export default function App() {
  const navigation = useNavigationContainerRef<LibraryStackParams>();
  const [route, setRoute] = useState<keyof LibraryStackParams>('Discover');
  function select(name: Destination) {
    if (!navigation.isReady() || navigation.getCurrentRoute()?.name === name) return;
    navigation.resetRoot({ index: 0, routes: [{ name }] });
  }
  useEffect(attachPlayerUI, []);
  const { palette, cover } = useArtwork();
  return (
    <GestureHandlerRootView>
      <SafeAreaProvider>
        <StatusBar style="light" />
        <NavigationContainer ref={navigation} theme={DarkTheme}
          onStateChange={() => setRoute(navigation.getCurrentRoute()?.name ?? 'Discover')}>
          <PlayerSheet palette={palette} cover={cover} dock={
              route !== 'Settings' && route !== 'Collection' ? <Dock active={route} select={select} /> : null
            }>
            <Library.Navigator screenOptions={{ headerShown: false, animation: 'none' }}>
              <Library.Screen name="Discover" component={DiscoverScreen} />
              <Library.Screen name="Search" component={LibraryScreen} />
              <Library.Screen name="Library" component={LibraryScreen} />
              <Library.Screen name="Videos" component={VideosScreen} />
              <Library.Screen name="Collection" component={LibraryScreen} />
              <Library.Screen name="Settings" component={LibrarySettings} />
            </Library.Navigator>
          </PlayerSheet>
        </NavigationContainer>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
