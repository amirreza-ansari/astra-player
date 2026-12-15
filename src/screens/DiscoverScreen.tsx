import { useIsFocused } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { FlashList } from '@shopify/flash-list';
import { useEffect, useMemo, useState } from 'react';
import { Alert, AppState, Linking, Pressable, Text, useWindowDimensions, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import MediaStore, { type PlayerArtwork } from '../audio/NativeMediaStore';
import { Artwork } from '../components/common/Artwork';
import { Icon } from '../components/common/Icon';
import { Wordmark } from '../components/common/Orbit';
import { RecordDeck } from '../components/common/RecordDeck';
import { AmbientBackground } from '../components/player/AmbientBackground';
import { PulseOrb } from '../components/visualizer/PulseOrb';
import { setFavorite } from '../db/queries';
import { useDiscoveryStore, type Shelf } from '../store/useDiscoveryStore';
import { useLibraryStore } from '../store/useLibraryStore';
import { usePlayerStore } from '../store/usePlayerStore';
import type { DiscoveryTrack } from '../types/library';
import type { LibraryStackParams } from '../types/navigation';
import { generatedPalette, identity, themeVars } from '../utils/theme';

function reason(track: DiscoveryTrack) {
  if (track.lastPlayed && Date.now() - track.lastPlayed > 30 * 86400000) {
    return track.favorite ? 'Forgotten favorite' : 'Worth another listen';
  }
  if (track.favorite) return 'From your favorites';
  if (track.dateAdded > Date.now() / 1000 - 30 * 86400) return 'Recently added';
  return track.playCount ? 'Back in rotation' : 'From your collection';
}

function ListeningShelf({ shelf }: { shelf: Shelf }) {
  return <View className="mb-7">
    <Text className="mb-3 px-5 text-2xl font-bold tracking-tight text-white">{shelf.title}</Text>
    <FlashList horizontal showsHorizontalScrollIndicator={false} data={shelf.tracks}
      contentContainerStyle={{ paddingHorizontal: 20 }} keyExtractor={track => track.id}
      renderItem={({ item, index }) => (
        <Pressable accessibilityRole="button" accessibilityLabel={'Play ' + item.title + ' by ' + item.artist}
          className="mr-4 w-[134px] active:opacity-70"
          onPress={() => usePlayerStore.getState().playTrack(shelf.tracks, index)}>
          <Artwork uri={item.albumArtUri} size={134} seed={item.title} />
          <Text className="mt-2 text-base font-semibold text-white" numberOfLines={1}>{item.title}</Text>
          <Text className="text-sm text-quiet" numberOfLines={1}>{item.artist}</Text>
        </Pressable>
      )} />
  </View>;
}

function Welcome({ paused }: { paused: boolean }) {
  const { width, height } = useWindowDimensions();
  const status = useLibraryStore(state => state.status);
  const scan = useLibraryStore(state => state.scanDevice);
  const scanning = status === 'scanning';
  const blocked = status === 'blocked';
  const scanned = useLibraryStore(state => state.availability > 0);
  const description = blocked || status === 'denied' ? 'Allow audio access to find songs on this device.'
    : status === 'error' ? 'Couldn’t read your music. Try scanning again.'
    : scanned ? 'No songs found. Check your folders or add tracks at least 15 seconds long.'
    : 'Find the songs on your phone and get a fresh mix every day. All offline.';
  return <View className="items-center px-6 pb-8">
    <PulseOrb size={Math.min(width - 48, height * 0.42, 390)} paused={paused} />
    <Text className="text-center text-[42px] font-black leading-[46px] tracking-tight text-white">Your music.</Text>
    <Text style={{ fontFamily: 'serif', fontStyle: 'italic' }} className="text-center text-[40px] leading-[52px] text-signal">In orbit.</Text>
    <Text accessibilityLiveRegion="polite" className="mb-7 mt-3 max-w-[310px] text-center text-base leading-6 text-slate-300">{description}</Text>
    <Pressable accessibilityRole="button" disabled={scanning} onPress={blocked ? Linking.openSettings : scan}
      className="min-h-14 flex-row items-center justify-center gap-3 rounded-full bg-signal px-8 active:opacity-75">
      <Icon name={blocked ? 'settings-outline' : 'scan-outline'} size={21} className="text-canvas" />
      <Text className="text-base font-bold text-canvas">{blocked ? 'Open app settings' : scanning ? 'Finding music…' : 'Find my music'}</Text>
    </Pressable>
  </View>;
}

function MixActions({ mix, index }: { mix: DiscoveryTrack[]; index: number }) {
  const track = mix[index];
  const { playTrack, enqueue } = usePlayerStore.getState();
  async function favorite() {
    try {
      await setFavorite(track.id, !track.favorite);
      useLibraryStore.getState().refresh();
    } catch { Alert.alert('Couldn’t update favorites.'); }
  }
  return <View className="mb-8 mt-5 flex-row items-center justify-center gap-4 px-5">
    <Pressable accessibilityLabel={track.favorite ? 'Remove favorite' : 'Favorite song'} accessibilityRole="button"
      accessibilityState={{ selected: !!track.favorite }} onPress={favorite} className="h-12 w-12 items-center justify-center rounded-full bg-white/10">
      <Icon name={track.favorite ? 'heart' : 'heart-outline'} size={23} className={track.favorite ? 'text-signal' : 'text-white'} />
    </Pressable>
    <Pressable accessibilityRole="button" className="min-h-14 max-w-[220px] flex-1 flex-row items-center justify-center gap-2 rounded-full bg-signal px-2 active:opacity-75"
      onPress={() => playTrack([...mix.slice(index), ...mix.slice(0, index)], 0)}>
      <Icon name="play" size={22} className="text-canvas" />
      <Text className="shrink text-base font-bold text-canvas">Play mix</Text>
    </Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel="Queue options" className="h-12 w-12 items-center justify-center rounded-full bg-white/10"
      onPress={() => Alert.alert(track.title, track.artist, [
        { text: 'Cancel', style: 'cancel' }, { text: 'Play next', onPress: () => void enqueue(track, true) },
        { text: 'Add to queue', onPress: () => void enqueue(track, false) },
      ])}>
      <Icon name="add" size={26} className="text-white" />
    </Pressable>
  </View>;
}

export function DiscoverScreen({ navigation }: NativeStackScreenProps<LibraryStackParams, 'Discover'>) {
  const mix = useDiscoveryStore(state => state.mix);
  const shelves = useDiscoveryStore(state => state.shelves);
  const refresh = useDiscoveryStore(state => state.refresh);
  const error = useDiscoveryStore(state => state.error);
  const day = useDiscoveryStore(state => state.day);
  const revision = useLibraryStore(state => state.revision);
  const focused = useIsFocused();
  const reduced = useReducedMotion();
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  const [selected, setSelected] = useState('');
  const index = Math.max(0, mix.findIndex(track => track.id === selected));
  const track = mix[index];
  const [art, setArt] = useState<{ key: string; palette: PlayerArtwork }>();
  const key = track?.uri + ':' + track?.fingerprint;
  const palette = useMemo(() => art?.key === key ? art.palette : track ? generatedPalette(track.title) : identity,
    [art, key, track?.title]);

  useEffect(() => {
    const listener = AppState.addEventListener('change', state => setForeground(state === 'active'));
    return () => listener.remove();
  }, []);
  useEffect(() => {
    if (!focused || !foreground) return;
    void refresh(revision);
    const midnight = new Date();
    midnight.setHours(24, 0, 0, 0);
    const timer = setTimeout(() => void refresh(revision), midnight.getTime() - Date.now() + 100);
    return () => clearTimeout(timer);
  }, [focused, foreground, refresh, revision, day]);
  useEffect(() => {
    if (!focused || !foreground || !track || !MediaStore) return;
    let live = true;
    MediaStore.getPreviewArtwork(track.uri, track.albumArtUri).then(result => {
      if (live && result) setArt({ key, palette: result });
    }).catch(() => undefined);
    return () => { live = false; };
  }, [focused, foreground, key, track?.uri, track?.albumArtUri]);

  return <View className="flex-1 bg-canvas" style={themeVars(palette)}>
    <AmbientBackground palette={palette} />
    <FlashList data={shelves} keyExtractor={shelf => shelf.title} showsVerticalScrollIndicator={false}
      ListHeaderComponent={<View>
        <View className="flex-row items-center justify-between px-5 pt-2">
          <Wordmark />
          <Pressable accessibilityRole="button" accessibilityLabel="Library settings" onPress={() => navigation.navigate('Settings')}
            className="h-12 w-12 items-center justify-center rounded-full bg-white/10">
            <Icon name="options-outline" className="text-white" size={22} />
          </Pressable>
        </View>
        {error && <Pressable className="p-5" onPress={() => refresh(revision)}>
          <Text accessibilityRole="alert" className="text-white">Couldn’t refresh your mix. Tap to retry.</Text>
        </Pressable>}
        {track ? <>
          <View className="mt-5 flex-row items-baseline justify-between px-5">
            <Text accessibilityRole="header" className="shrink text-[34px] font-black tracking-tight text-white">Daily mix</Text>
            <Text className="text-xs font-bold uppercase tracking-[2px] text-signal">{new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</Text>
          </View>
          <RecordDeck tracks={mix} index={index} choose={setSelected} cover={palette.uri} />
          <View className="items-center px-5 pt-2">
            <Text className="mb-1 text-[11px] font-bold uppercase tracking-[2px] text-signal">{reason(track)}</Text>
            <Text numberOfLines={2} className="text-center text-[29px] font-bold leading-[35px] tracking-tight text-white">{track.title}</Text>
            <Text numberOfLines={1} className="mt-1 text-center text-base text-slate-300">{track.artist}</Text>
          </View>
          <MixActions mix={mix} index={index} />
        </> : day ? <Welcome paused={reduced || !focused || !foreground} /> : !error &&
          <Text className="px-5 py-10 text-slate-300">Opening your collection…</Text>}
      </View>}
      renderItem={({ item }) => <ListeningShelf shelf={item} />} />
  </View>;
}
