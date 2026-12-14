import { useState } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { RepeatMode } from 'react-native-track-player';

import type { PlayerArtwork } from '../audio/NativeMediaStore';
import { Icon } from '../components/common/Icon';
import { AmbientBackground } from '../components/player/AmbientBackground';
import { Marquee } from '../components/player/Marquee';
import { OutputIndicator } from '../components/player/OutputIndicator';
import { PlayPause } from '../components/player/PlaybackControls';
import { ScrubBar } from '../components/player/ScrubBar';
import { PulseOrb } from '../components/visualizer/PulseOrb';
import { useDspStore } from '../store/useDspStore';
import { usePlayerStore } from '../store/usePlayerStore';
import { EqualizerScreen } from './EqualizerScreen';

interface PlayerProps {
  palette?: PlayerArtwork | null;
  cover?: string;
  onMinimize: () => void;
}

function Transport() {
  const shuffle = usePlayerStore((state) => state.shuffle);
  const repeat = usePlayerStore((state) => state.repeat);
  const { toggleShuffle, toggleRepeat, skipToNext, skipToPrevious } = usePlayerStore.getState();

  return (
    <View className="mt-4 flex-row items-center justify-between">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Shuffle"
        accessibilityState={{ selected: shuffle }}
        onPress={toggleShuffle}
        className="h-12 w-12 items-center justify-center active:opacity-60"
      >
        <Icon name="shuffle" size={23} className={shuffle ? 'text-signal' : 'text-slate-400'} />
        {shuffle && <View className="absolute bottom-0 h-1 w-1 rounded-full bg-signal" />}
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Previous track"
        onPress={skipToPrevious}
        className="h-12 w-12 items-center justify-center active:opacity-60"
      >
        <Icon name="play-skip-back" size={28} className="text-white" />
      </Pressable>
      <PlayPause large />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Next track"
        onPress={skipToNext}
        className="h-12 w-12 items-center justify-center active:opacity-60"
      >
        <Icon name="play-skip-forward" size={28} className="text-white" />
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={repeat === RepeatMode.Track ? 'Repeat one' : repeat === RepeatMode.Queue ? 'Repeat queue' : 'Repeat off'}
        accessibilityState={{ selected: repeat !== RepeatMode.Off }}
        onPress={toggleRepeat}
        className="h-12 w-12 items-center justify-center active:opacity-60"
      >
        <Icon name="repeat" size={23} className={repeat === RepeatMode.Off ? 'text-slate-400' : 'text-signal'} />
        {repeat === RepeatMode.Track && <Text className="absolute right-0 top-0 text-xs font-bold text-signal">1</Text>}
        {repeat !== RepeatMode.Off && <View className="absolute bottom-0 h-1 w-1 rounded-full bg-signal" />}
      </Pressable>
    </View>
  );
}

export function PlayerScreen({ palette, cover, onMinimize }: PlayerProps) {
  const track = usePlayerStore((state) => state.currentTrack);
  const error = usePlayerStore((state) => state.error);
  const playing = usePlayerStore((state) => state.isPlaying);
  const reducedMotion = useReducedMotion();
  const [size, setSize] = useState(0);
  const [visualizer, setVisualizer] = useState(false);
  const [equalizer, setEqualizer] = useState(false);
  const effectsEnabled = useDspStore((state) => state.settings.enabled && !!state.capabilities &&
    (state.capabilities.bands.length > 0 || state.capabilities.bassBoost || state.capabilities.virtualizer));
  const [paused, setPaused] = useState(reducedMotion);
  const [failedCover, setFailedCover] = useState<string>();
  const hasCover = !!cover && cover !== failedCover;
  const showOrb = visualizer || !hasCover;
  if (!track) return null;

  return (
    <View className="flex-1 bg-canvas">
      <AmbientBackground palette={palette} />
      <SafeAreaView className="flex-1 items-center">
        <View className="w-full max-w-[500px] flex-1 px-6 pb-3">
          <View className="mb-1 mt-2 h-1 w-10 self-center rounded-full bg-white/30" />
          <View className="-mx-2 flex-row items-center">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Minimize player"
              onPress={onMinimize}
              className="p-3 active:opacity-60"
            >
              <Icon name="chevron-down" size={25} className="text-white" />
            </Pressable>
            <View className="flex-1 items-center gap-0.5">
              <Text className="text-xs font-bold uppercase tracking-[2px] text-white">Now playing</Text>
              <Text numberOfLines={1} className="text-sm text-slate-300">{track.album}</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={hasCover
                ? visualizer ? 'Show album artwork' : 'Show visualizer'
                : paused ? 'Resume visualizer' : 'Pause visualizer'}
              accessibilityState={{ selected: showOrb && !paused }}
              className="p-3 active:opacity-60"
              onPress={() => {
                if (hasCover) {
                  setVisualizer(!visualizer);
                  setPaused(false);
                } else {
                  setPaused(!paused);
                }
              }}
            >
              <Icon
                name={hasCover && visualizer ? 'image-outline' : 'pulse'}
                size={25}
                className={showOrb && !paused ? 'text-signal' : 'text-white'}
              />
            </Pressable>
          </View>
          <View
            className="my-4 flex-1 items-center justify-center"
            onLayout={({ nativeEvent: { layout } }) => setSize(Math.min(layout.width, layout.height))}
          >
            {size > 0 && (showOrb ? (
              <PulseOrb size={size} paused={paused || !playing} />
            ) : (
              <View
                className="overflow-hidden rounded-2xl bg-canvas shadow-2xl"
                style={{ width: size, height: size }}
              >
                <Image
                  key={cover}
                  source={{ uri: cover }}
                  accessibilityLabel={`Album cover for ${track.album}`}
                  className="h-full w-full"
                  resizeMethod="resize"
                  resizeMode="cover"
                  onError={() => setFailedCover(cover)}
                />
                <View className="absolute inset-0 rounded-2xl border border-white/10" />
              </View>
            ))}
          </View>
          {error && <Text accessibilityRole="alert" className="pb-2 text-center text-slate-300">{error}</Text>}
          <View className="mb-2 gap-1">
            <Marquee title text={track.title} />
            <Marquee text={track.artist} />
          </View>
          <ScrubBar key={track.id} trackId={track.id} duration={track.duration} />
          <Transport />
          <View className="mt-6 flex-row items-center gap-3 border-t border-white/10 pt-2">
            <View className="flex-1">
              <OutputIndicator />
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open equalizer"
              onPress={() => setEqualizer(true)}
              className="h-12 flex-row items-center gap-1 pl-2 active:opacity-60"
            >
              <Icon name="options-outline" size={20} className={effectsEnabled ? 'text-signal' : 'text-white'} />
              <Text className={effectsEnabled ? 'font-bold text-signal' : 'font-bold text-white'}>EQ</Text>
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
      {equalizer && <EqualizerScreen palette={palette} onClose={() => setEqualizer(false)} />}
    </View>
  );
}
