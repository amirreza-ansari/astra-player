import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import Animated, {
  cancelAnimation, Easing, ReduceMotion, type SharedValue, useAnimatedReaction, useAnimatedStyle,
  useDerivedValue, useReducedMotion, useSharedValue, withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import type { PlayerArtwork } from '../audio/NativeMediaStore';
import Playback from '../audio/NativePlayback';
import { Icon } from '../components/common/Icon';
import { AmbientBackground } from '../components/player/AmbientBackground';
import { PlayPause } from '../components/player/PlaybackControls';
import { useDspStore } from '../store/useDspStore';
import { usePlayerStore } from '../store/usePlayerStore';
import { activeLine, loadLyrics, type LyricLine } from '../utils/lyricsParser';

function Line({ active, index, line, accent, onPress }: {
  active: SharedValue<number>; index: number; line: LyricLine; accent?: string; onPress: () => void;
}) {
  const style = useAnimatedStyle(() => {
    const current = active.value === index;
    return {
      opacity: withTiming(current || line.timeMs < 0 ? 1 : 0.48, { duration: 180 }),
      fontWeight: current ? '900' : '500',
      textShadowRadius: current ? 14 : 0,
      transform: [{ scale: withTiming(current ? 1.04 : 1, { duration: 180 }) }],
    };
  });
  return (
    <Pressable disabled={line.timeMs < 0} onPress={onPress} className="px-7 py-3"
      accessibilityRole={line.timeMs < 0 ? 'text' : 'button'}>
      <Animated.Text style={[{ textShadowColor: accent }, style]} className="text-center text-2xl leading-9 text-white">
        {line.text}
      </Animated.Text>
    </Pressable>
  );
}

export function LyricsScreen({ palette, onClose }: { palette?: PlayerArtwork | null; onClose: () => void }) {
  const track = usePlayerStore((state) => state.currentTrack);
  const playing = usePlayerStore((state) => state.isPlaying);
  const position = usePlayerStore((state) => state.position);
  const speed = useDspStore((state) => state.tuning.speed);
  const [lines, setLines] = useState<LyricLine[]>();
  const [revision, setRevision] = useState(0);
  const [height, setHeight] = useState(0);
  const [browse, setBrowse] = useState(false);
  const list = useRef<FlashListRef<LyricLine>>(null);
  const clock = useSharedValue(0);
  const reduced = useReducedMotion();
  const times = useMemo(() => lines && lines[0]?.timeMs >= 0 ? lines.map((line) => line.timeMs) : [], [lines]);
  const active = useDerivedValue(() => activeLine(times, clock.value));

  useEffect(() => {
    if (!track) return;
    let valid = true;
    setLines(undefined);
    setBrowse(false);
    loadLyrics(track.uri).then(
      (result) => { if (valid) setLines(result); },
      () => { if (valid) setLines([]); },
    );
    return () => { valid = false; };
  }, [track?.uri, revision]);

  useEffect(() => {
    const start = position * 1000;
    clock.value = start;
    if (playing && track && start < track.duration) {
      clock.value = withTiming(track.duration, {
        duration: (track.duration - start) / speed, easing: Easing.linear,
        reduceMotion: ReduceMotion.Never,
      });
    }
    return () => cancelAnimation(clock);
  }, [clock, playing, position, speed, track]);

  const center = useCallback((index: number) => {
    if (index >= 0 && !browse) void list.current?.scrollToIndex({ index, viewPosition: 0.5, animated: !reduced });
  }, [browse, reduced]);
  useAnimatedReaction(() => active.value, (index, before) => {
    if (index !== before) scheduleOnRN(center, index);
  }, [center]);
  useEffect(() => { if (!browse) center(active.value); }, [active, browse, center, height]);
  if (!track) return null;

  return (
    <Modal onRequestClose={onClose} animationType="slide">
      <View className="flex-1 bg-canvas">
        <AmbientBackground palette={palette} />
        <SafeAreaView className="flex-1">
          <View className="flex-row items-center px-4 py-2">
            <Pressable onPress={onClose} accessibilityLabel="Close lyrics" className="p-3">
              <Icon name="chevron-down" size={26} className="text-white" />
            </Pressable>
            <View className="flex-1 px-3">
              <Text numberOfLines={1} className="text-lg font-bold text-white">{track.title}</Text>
              <Text numberOfLines={1} className="text-slate-300">{track.artist}</Text>
            </View>
            <PlayPause />
          </View>
          <View className="flex-1" onLayout={(event) => setHeight(event.nativeEvent.layout.height)}>
            {lines?.length ? (
              <FlashList ref={list} data={lines} keyExtractor={(_, index) => String(index)}
                maintainVisibleContentPosition={{ disabled: true }}
                contentContainerStyle={{ paddingVertical: times.length ? height / 2 : 20 }}
                onLoad={() => center(active.value)}
                onScrollBeginDrag={() => setBrowse(times.length > 0)}
                renderItem={({ item, index }) => (
                  <Line line={item} index={index} active={active} accent={palette?.accent}
                    onPress={() => {
                      setBrowse(false);
                      void usePlayerStore.getState().seekTo(item.timeMs / 1000, track.entryId);
                    }} />
                )} />
            ) : (
              <View className="flex-1 items-center justify-center gap-4 px-8">
                <Text className="text-center text-lg font-semibold text-white">{lines ? 'No local lyrics found' : 'Reading lyrics…'}</Text>
                {lines && <>
                  <Text className="text-center text-slate-300">Choose the song’s folder to read a matching .lrc file.</Text>
                  <Pressable className="rounded-full bg-signal px-5 py-3" onPress={() => {
                    void Playback.chooseFolder().then((ok) => { if (ok) setRevision((current) => current + 1); }).catch(() => setLines([]));
                  }}><Text className="font-bold text-canvas">Choose folder</Text></Pressable>
                </>}
              </View>
            )}
          </View>
          {browse && <Pressable className="self-center rounded-full bg-signal px-6 py-3" onPress={() => setBrowse(false)}>
            <Text className="font-bold text-canvas">Follow lyrics</Text>
          </Pressable>}
        </SafeAreaView>
      </View>
    </Modal>
  );
}
