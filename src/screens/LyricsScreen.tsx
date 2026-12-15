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
import Playback, { type SessionEntry } from '../audio/NativePlayback';
import { useLyrics } from '../audio/useLyrics';
import { LyricsAction, LyricsEditor } from '../components/player/LyricsEditor';
import { LyricsSearch } from './LyricsSearch';
import { Icon } from '../components/common/Icon';
import { AmbientBackground } from '../components/player/AmbientBackground';
import { PlayPause } from '../components/player/PlaybackControls';
import { useDspStore } from '../store/useDspStore';
import { usePlayerStore } from '../store/usePlayerStore';
import { activeLine, writeLrc, type LyricLine } from '../utils/lyricsParser';

function Line({ active, index, line, accent, onPress }: {
  active: SharedValue<number>; index: number; line: LyricLine; accent?: string; onPress: () => void;
}) {
  const style = useAnimatedStyle(() => {
    const current = active.value === index;
    return {
      opacity: withTiming(current || line.timeMs < 0 ? 1 : 0.48, { duration: 180 }),
      fontWeight: current ? '900' : '500',
      textShadowRadius: current ? 6 : 0,
      transform: [{ scale: withTiming(current ? 1.04 : 1, { duration: 180 }) }],
    };
  });
  return (
    <Pressable disabled={line.timeMs < 0} onPress={onPress} className="px-7 py-3"
      accessibilityRole={line.timeMs < 0 ? 'text' : 'button'}>
      <Animated.Text style={[{ textShadowColor: accent }, style]} className="text-left text-[28px] leading-[39px] text-white">
        {line.text}
      </Animated.Text>
    </Pressable>
  );
}

type Props = { palette?: PlayerArtwork | null; onClose: () => void };

export function LyricsScreen(props: Props) {
  const track = usePlayerStore(state => state.currentTrack);
  return track ? <TrackLyrics key={track.entryId} track={track} {...props} /> : null;
}

function TrackLyrics({ palette, onClose, track }: Props & { track: SessionEntry }) {
  const [mode, setMode] = useState<'read' | 'edit' | 'preview' | 'options' | 'search'>('read');
  const [preview, setPreview] = useState<{ lines: LyricLine[]; text: string }>();
  const lyrics = useLyrics(track, mode === 'read');
  const options = mode === 'options';
  const first = mode === 'read' && lyrics.available && lyrics.enabled === undefined;
  function back() {
    if (mode === 'read') onClose();
    else if (mode === 'preview') setMode('edit');
    else { setPreview(undefined); setMode('read'); }
  }
  function choose(value: boolean) {
    lyrics.choose(value);
    setMode('read');
  }
  return (
    <Modal onRequestClose={back} animationType="slide">
      <View className="flex-1 bg-canvas">
        <AmbientBackground palette={palette} />
        <SafeAreaView className="flex-1">
          <View className="flex-row items-center px-4 py-2">
            <Pressable onPress={back} accessibilityLabel={mode === 'read' ? 'Close lyrics' : 'Back'} className="p-3">
              <Icon name={mode === 'read' ? 'chevron-down' : 'chevron-back'} size={26} className="text-white" />
            </Pressable>
            <View className="flex-1 px-3">
              <Text numberOfLines={1} className="text-xl font-black tracking-tight text-white">{track.title}</Text>
              <Text numberOfLines={1} className="text-slate-300">{track.artist}</Text>
            </View>
            <PlayPause />
          </View>
          {mode === 'read' && <View className="flex-row flex-wrap gap-2 px-4 py-2">
            <LyricsAction label="Edit Lyrics" disabled={!lyrics.local} onPress={() => setMode('edit')} />
            {lyrics.online && !lyrics.timed && lyrics.local &&
              <LyricsAction label="Search" onPress={() => setMode('search')} />}
            <LyricsAction label="Settings" onPress={() => setMode('options')} />
          </View>}
          {!!lyrics.warning && <Text className="px-5 text-white">{lyrics.warning}</Text>}
          {(first || options) && <View className="gap-3 px-5 py-3">
            {lyrics.available && <>
              <Text className="text-lg font-bold text-white">Find synced lyrics with LRCLIB</Text>
              <Text className="text-slate-200">When Lyrics is open, lookup sends the title and artist, plus album and duration when available. Searches send your search fields. No audio, paths or library history. Results stay in memory for this visit.</Text>
              {lyrics.enabled !== true && <LyricsAction label="Automatically find lyrics" onPress={() => choose(true)} />}
              {lyrics.enabled !== false && <LyricsAction label="Local lyrics only" onPress={() => choose(false)} />}
              {lyrics.enabled && <LyricsAction label="Clear lookup data" onPress={() => { lyrics.clear(); back(); }} />}
            </>}
            {options && <>
              <LyricsAction label="Choose .lrc folder" onPress={async () => { await lyrics.folder(); back(); }} />
              {lyrics.local?.selected && <LyricsAction label="Stop using my lyrics" onPress={async () => { await lyrics.remove(); back(); }} />}
            </>}
          </View>}
          {mode === 'edit' && <LyricsEditor track={track}
            initial={preview?.text ?? lyrics.editorSource ?? writeLrc(lyrics.authored)}
            onDraft={lyrics.draft}
            onApply={source => { lyrics.apply(source); back(); }}
            onPreview={(lines, text) => { setPreview({ lines, text }); setMode('preview'); }} />}
          {mode === 'search' && lyrics.online && <LyricsSearch song={track} provider={lyrics.online}
            onSelect={match => { lyrics.select(match); back(); }} />}
          {mode === 'preview' && preview && <>
            <LyricsAction label="Back to editor" onPress={back} />
            <Karaoke track={track} lines={preview.lines} palette={palette} />
          </>}
          {mode === 'read' && <>
            {!!lyrics.label && <Text className="text-center text-slate-300">{lyrics.label}</Text>}
            {!!lyrics.status && <Text accessibilityLiveRegion="polite" className="px-4 text-center text-slate-200">{lyrics.status}</Text>}
            {lyrics.lines.length ? <Karaoke track={track} lines={lyrics.lines} palette={palette} /> : (
              <View className="flex-1 items-center justify-center gap-4 px-8">
                <Icon name="musical-notes-outline" size={42} className="text-signal" />
              <Text className="text-center text-xl font-bold tracking-tight text-white">{lyrics.local ? 'No local lyrics found' : 'Reading lyrics…'}</Text>
                {lyrics.local && <LyricsAction label="Choose .lrc folder" onPress={lyrics.folder} />}
              </View>
            )}
          </>}
        </SafeAreaView>
      </View>
    </Modal>
  );
}

function Karaoke({ track, lines, palette }: { track: SessionEntry; lines: LyricLine[]; palette?: PlayerArtwork | null }) {
  const playing = usePlayerStore((state) => state.isPlaying);
  const position = usePlayerStore((state) => state.position);
  const speed = useDspStore((state) => state.tuning.speed);
  const [height, setHeight] = useState(0);
  const [browse, setBrowse] = useState(false);
  const list = useRef<FlashListRef<LyricLine>>(null);
  const clock = useSharedValue(0);
  const reduced = useReducedMotion();
  const timings = useMemo(() => lines.map(({ timeMs }, index) => ({ timeMs, index }))
    .filter(item => item.timeMs >= 0).sort((left, right) => left.timeMs - right.timeMs), [lines]);
  const times = useMemo(() => timings.map(item => item.timeMs), [timings]);
  const active = useDerivedValue(() => timings[activeLine(times, clock.value)]?.index ?? -1);

  useEffect(() => {
    let live = true;
    const sync = (start: number) => {
      if (!live) return;
      clock.value = start;
      if (playing && start < track.duration) {
        clock.value = withTiming(track.duration, {
          duration: (track.duration - start) / speed, easing: Easing.linear,
          reduceMotion: ReduceMotion.Never,
        });
      }
    };
    Playback.lyricsPosition(track.entryId).then(sync, () => sync(position * 1000));
    return () => { live = false; cancelAnimation(clock); };
  }, [clock, playing, position, speed, track]);

  const center = useCallback((index: number) => {
    if (index >= 0 && !browse) void list.current?.scrollToIndex({ index, viewPosition: 0.5, animated: !reduced });
  }, [browse, reduced]);
  useAnimatedReaction(() => active.value, (index, before) => {
    if (index !== before) scheduleOnRN(center, index);
  }, [center]);
  useEffect(() => { if (!browse) center(active.value); }, [active, browse, center, height]);
  return (
    <View className="flex-1" onLayout={event => setHeight(event.nativeEvent.layout.height)}>
    <FlashList ref={list} data={lines} keyExtractor={(_, index) => String(index)}
      maintainVisibleContentPosition={{ disabled: true }}
      contentContainerStyle={{ paddingVertical: timings.length ? height / 2 : 20 }}
      onLoad={() => center(active.value)}
      onScrollBeginDrag={() => setBrowse(timings.length > 0)}
      renderItem={({ item, index }) => (
        <Line line={item} index={index} active={active} accent={palette?.accent}
          onPress={() => {
            setBrowse(false);
            void usePlayerStore.getState().seekTo(item.timeMs / 1000, track.entryId);
          }} />
      )} />
      {browse && <LyricsAction label="Follow lyrics" onPress={() => setBrowse(false)} />}
    </View>
  );
}
