import { FlashList } from '@shopify/flash-list';
import { useEffect, useState } from 'react';
import { Linking, Pressable, Text, useWindowDimensions, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { MiniPlayer } from '../components/player/MiniPlayer';
import { PulseOrb } from '../components/visualizer/PulseOrb';
import { useLibraryStore } from '../store/useLibraryStore';
import { usePlayerStore } from '../store/usePlayerStore';
import type { Track } from '../types/library';

function TrackItem({ item, index }: { item: Track; index: number }) {
  const seconds = Math.floor(item.duration / 1000);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Play ${item.title} by ${item.artist}`}
      className="flex-row items-center gap-4 border-t border-slate-800 py-3 active:opacity-60"
      onPress={() => usePlayerStore.getState().playTrack(item)}
    >
      <Text className="text-sm font-medium tabular-nums text-overtone">0{index + 1}</Text>
      <View className="flex-1">
        <Text className="text-base font-semibold text-slate-50" numberOfLines={1}>
          {item.title}
        </Text>
        <Text className="text-sm text-slate-400" numberOfLines={1}>{item.artist}</Text>
      </View>
      <Text className="text-sm tabular-nums text-slate-400">
        {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
      </Text>
    </Pressable>
  );
}

export function LibraryScreen() {
  const { width, height } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const [paused, setPaused] = useState(reduceMotion);
  const preview = useLibraryStore((state) => state.preview);
  const total = useLibraryStore((state) => state.total);
  const status = useLibraryStore((state) => state.status);
  const loadLibrary = useLibraryStore((state) => state.loadLibrary);
  const scanDevice = useLibraryStore((state) => state.scanDevice);
  const busy = status === 'loading' || status === 'scanning';
  const size = Math.min(width, height * (total ? 0.23 : 0.4), 380);

  useEffect(() => {
    void loadLibrary();
  }, [loadLibrary]);

  return (
    <View className="flex-1">
      <View className="items-center">
        <PulseOrb size={size} paused={paused} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={paused ? 'Resume visualizer' : 'Pause visualizer'}
          className="flex-row items-center gap-3 rounded-full border border-slate-800 bg-slate-900 px-5 py-3"
          onPress={() => setPaused((current) => !current)}
        >
          {paused ? (
            <View className="border-y-[7px] border-l-[11px] border-y-transparent border-l-signal" />
          ) : (
            <View className="h-3 w-2 border-x-[3px] border-signal" />
          )}
          <Text className="text-sm font-medium text-slate-300">
            {paused ? 'Resume' : 'Pause'} Orbital Pulse
          </Text>
        </Pressable>
      </View>
      <View className="flex-1 px-7">
        <FlashList
          data={preview}
          keyExtractor={(item) => item.id}
          renderItem={TrackItem}
          ListHeaderComponent={
            <View className="gap-4 pb-5 pt-7">
              <View className="flex-row flex-wrap items-center justify-between gap-3">
                <View>
                  <Text className="text-2xl font-semibold tracking-tight text-slate-50">Your library</Text>
                  <Text accessibilityLiveRegion="polite" className="mt-1 text-sm text-slate-400">
                    {status === 'loading' ? 'Loading…' : `${total} ${total === 1 ? 'song' : 'songs'} found`}
                  </Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ disabled: busy, busy }}
                  className="rounded-full bg-signal px-5 py-3 disabled:opacity-60"
                  disabled={busy}
                  onPress={scanDevice}
                >
                  <Text className="text-base font-semibold text-canvas">
                    {status === 'scanning' ? 'Scanning…' : 'Scan device'}
                  </Text>
                </Pressable>
              </View>
              {status === 'ready' && total === 0 && (
                <Text className="text-base leading-6 text-slate-400">
                  Scan for audio stored on this device. Clips shorter than 15 seconds are skipped.
                </Text>
              )}
              {(status === 'denied' || status === 'blocked') && (
                <View>
                  <Text accessibilityRole="alert" className="text-base text-slate-300">
                    Allow audio access to scan your device.
                  </Text>
                  {status === 'blocked' && (
                    <Pressable accessibilityRole="button" className="self-start py-3" onPress={() => Linking.openSettings()}>
                      <Text className="text-base font-semibold text-signal">Open app settings</Text>
                    </Pressable>
                  )}
                </View>
              )}
              {status === 'error' && (
                <Text accessibilityRole="alert" className="text-base text-slate-300">
                  Couldn’t read your library. Try scanning again.
                </Text>
              )}
            </View>
          }
        />
      </View>
      <MiniPlayer />
    </View>
  );
}
